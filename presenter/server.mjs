#!/usr/bin/env node
// The side window: a small local web page next to SolidCraft. It connects to the
// running app over its control channel, plays lessons from content/, and streams
// what happens to the page as server-sent events.
//
//   node presenter/server.mjs [--port 7979] [--sc-port N] [--lesson ID] [--mode watch|try] [--autoplay]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLessons, loadConcepts } from "./lib/lessons.mjs";
import { AppSession } from "./lib/session.mjs";
import { Player } from "./lib/player.mjs";

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const flag = (name) => args.includes(`--${name}`);

const PORT = Number(opt("port", 7979));
const SC_PORT = opt("sc-port") ? Number(opt("sc-port")) : undefined;
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), "web");

const lessons = loadLessons();
const concepts = loadConcepts();
const clients = new Set();
let session = null;
let player = null;
let lastEvents = []; // replayed to a page that connects mid-lesson

function broadcast(ev) {
  if (ev.type === "step" || ev.type === "preparing" || ev.type === "lesson") lastEvents = [];
  if (ev.type === "restarted") lastEvents = lastEvents.filter((e) => e.type !== "needs_new_design");
  if (ev.type === "checked") lastEvents = lastEvents.filter((e) => e.type !== "checked"); // only the latest matters
  lastEvents.push(ev);
  const line = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of clients) res.write(line);
}

async function ensureSession() {
  if (session) return session;
  session = await AppSession.open({ port: SC_PORT });
  session.client.sock.on("close", () => {
    session = null;
    player?.stop();
    broadcast({ type: "disconnected" });
  });
  return session;
}

async function startLesson({ lesson: id, mode = "watch", step = 0, discard = false }) {
  const lesson = lessons.find((l) => l.id === id);
  if (!lesson) return { status: 404, body: { error: `no lesson ${id}` } };
  const s = await ensureSession();
  if (lesson.setup?.fresh_design && !discard && !(await s.isEmpty())) {
    return { status: 409, body: { needs_confirm: "discard_design" } };
  }
  player?.stop();
  player = new Player(s, lesson, { mode });
  player.on("event", broadcast);
  broadcast({ type: "lesson", lesson: lesson.id, mode });
  player.start(step).catch((err) => broadcast({ type: "error", message: err.message }));
  return { status: 200, body: { ok: true } };
}

const CONTROLS = {
  pause: (p) => p.pause(),
  resume: (p) => p.resume(),
  next: (p) => p.next(),
  prev: (p) => p.prev(),
  restart: (p) => p.restart(),
  hint: (p) => p.hint(),
  show: (p) => p.showMe(),
  again: (p) => p.startOver(),
  again_new: (p) => {
    p.startInNewDesign().catch((err) => broadcast({ type: "error", message: err.message }));
  },
  continue: (p) => p.continue(),
  watch: (p) => p.setMode("watch"),
  try: (p) => p.setMode("try"),
  stop: (p) => p.stop(),
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 65536) reject(new Error("request too large"));
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (req.method === "GET" && url.pathname === "/api/curriculum") {
      return send(res, 200, { lessons: lessons.map(({ file, ...l }) => l), concepts });
    }
    if (req.method === "GET" && url.pathname === "/api/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      res.write(`data: ${JSON.stringify({ type: "hello", connected: !!session, state: player?.state() ?? null })}\n\n`);
      for (const ev of lastEvents) res.write(`data: ${JSON.stringify(ev)}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/start") {
      const r = await startLesson(await readBody(req));
      return send(res, r.status, r.body);
    }
    if (req.method === "POST" && url.pathname === "/api/control") {
      const { action } = await readBody(req);
      if (!player) return send(res, 409, { error: "no lesson playing" });
      if (!CONTROLS[action]) return send(res, 400, { error: `unknown action ${action}` });
      CONTROLS[action](player);
      return send(res, 200, { ok: true, state: player.state() });
    }
    if (req.method === "GET") {
      const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      const file = path.resolve(WEB, rel);
      if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file)) return send(res, 404, { error: "not found" });
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
      return fs.createReadStream(file).pipe(res);
    }
    send(res, 405, { error: "method not allowed" });
  } catch (err) {
    send(res, 502, { error: err.message });
  }
});

server.listen(PORT, "127.0.0.1", async () => {
  console.log(`SolidCraft Learn: http://127.0.0.1:${PORT}/`);
  const lesson = opt("lesson");
  if (lesson) {
    const r = await startLesson({ lesson, mode: opt("mode", "watch"), discard: flag("autoplay") });
    if (r.status !== 200) console.error(JSON.stringify(r.body));
  }
});
