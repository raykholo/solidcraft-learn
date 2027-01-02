// The release gate: can someone who has just installed SolidCraft install Learn and start lesson 1?
// Starts a released SolidCraft with an empty profile on a display of its own, then does what the README says,
// with a real mouse and keyboard: New design > Settings > Plugins > Install from URL > Review package > Install > OK > Start.
// Nothing goes through the command API except reading the result, because the API can install a package whose
// Install button stays gray (v0.1.2 named a folder, and no one could install it).
//   node tools/install-gate.mjs <path to bin/solidcraft> <owner/repo[@tag]> [expected version]
// Needs Xvfb and xdotool. GATE_OUT names a folder for screenshots and the app's log.
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const [app, ref, want] = process.argv.slice(2);
if (!app || !ref) {
  console.error("usage: node tools/install-gate.mjs <solidcraft binary> <owner/repo[@tag]> [expected version]");
  process.exit(2);
}
const out = path.resolve(process.env.GATE_OUT ?? fs.mkdtempSync(path.join(os.tmpdir(), "learn-gate-")));
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "learn-gate-profile-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slow = Number(process.env.GATE_PATIENCE ?? 1); // a loaded machine needs more
const children = [];
let client;

function say(line) {
  console.log(line);
}

async function until(what, seconds, probe) {
  const end = Date.now() + seconds * 1000 * slow;
  let last;
  while (Date.now() < end) {
    try {
      const got = await probe();
      if (got) return got;
    } catch (e) {
      last = e.message;
    }
    await sleep(500);
  }
  throw new Error(`waited ${Math.round(seconds * slow)} s for ${what}${last ? ` (${last})` : ""}`);
}

const freePort = () =>
  new Promise((ok, no) => {
    const s = net.createServer();
    s.once("error", no);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

async function run() {
  // Its own display; Xvfb picks a free number and writes it down.
  const xvfb = spawn("Xvfb", ["-displayfd", "3", "-screen", "0", "1600x1000x24", "-nolisten", "tcp"], { stdio: ["ignore", "ignore", "ignore", "pipe"] });
  children.push(xvfb);
  let number = "";
  xvfb.stdio[3].on("data", (d) => (number += d));
  await until("a display", 20, () => /\n/.test(number));
  const display = `:${number.trim()}`;

  const port = await freePort();
  const control = path.join(profile, "control");
  const dirs = Object.fromEntries(["DATA", "CONFIG", "CACHE", "STATE"].map((k) => [`XDG_${k}_HOME`, path.join(profile, k.toLowerCase())]));
  for (const d of [control, ...Object.values(dirs)]) fs.mkdirSync(d, { recursive: true });
  const log = fs.openSync(path.join(out, "solidcraft.log"), "w");
  const env = { ...process.env, ...dirs, HOME: profile, DISPLAY: display, SOLIDCRAFT_CONTROL_DIR: control, SOLIDCRAFT_CONTROL_TOKEN: crypto.randomBytes(32).toString("hex") };
  delete env.WAYLAND_DISPLAY;
  const sc = spawn(app, ["--control", String(port), "--new-instance"], { env, stdio: ["ignore", log, log] });
  children.push(sc);
  let died = null;
  sc.on("exit", (code, signal) => (died = `SolidCraft exited (${code ?? signal})`));

  process.env.SOLIDCRAFT_CONTROL_DIR = control;
  const { connectToApp } = await import("../presenter/lib/control.mjs");
  client = await until("SolidCraft to start", 120, () => {
    if (died) throw new Error(died);
    return connectToApp({ port });
  });

  const x = (...a) => execFileSync("xdotool", a.map(String), { encoding: "utf8", env }).trim();
  const handles = async () => {
    const h = await client.call("ui.handles", {});
    return Array.isArray(h) ? h : h.handles;
  };
  // A dialog on top lists its handles first, so the first match is the one in front.
  const find = async (name) => (await handles()).find((h) => h.name === name && h.x > 1 && h.y > 1);
  let shots = 0;
  const shot = async (name) => {
    const file = path.join(out, `${String(++shots).padStart(2, "0")}-${name}.png`);
    await until(`the ${name} picture`, 30, async () => (await client.call("ui.screenshot", { path: file }), true)).catch((e) => say(`  (no picture: ${e.message})`));
  };
  // Clicks a named control, again if the first click fell before the window was ready, until `done` holds.
  const click = async (label, name, done, goes = 3) => {
    for (let go = 1; ; go++) {
      const at = await until(`the ${label} button`, 30, () => find(name));
      x("mousemove", Math.round(at.x), Math.round(at.y));
      await sleep(600 * slow);
      x("click", 1);
      try {
        await until(`${label} to do something`, go === goes ? 60 : 15, done);
        return say(`✓ ${label}`);
      } catch (e) {
        if (go === goes) throw new Error(`clicking ${label} does nothing: ${e.message}`);
      }
    }
  };
  const learn = async () => {
    const r = await client.execute("plugin.list", {});
    return (Array.isArray(r) ? r : r.plugins ?? []).map((p) => p.manifest ?? p).find((p) => p.id === "learn");
  };
  run.shot = shot;

  const w = await until("the window", 60, () => x("search", "--onlyvisible", "--name", ".*").split("\n").find((id) => /SolidCraft/.test(x("getwindowname", id))));
  x("windowfocus", w);
  await until("the toolbar", 60, () => find("titlebar:preferences"));
  if (await learn()) throw new Error("this profile isn't fresh: Learn is already installed");

  // A person's SolidCraft opens on its Home page, where no plugin panel shows; one with a control client skips
  // that page. So put it back, and leave it the way the start page says.
  await client.call("ui.home", { open: true });
  await until("the Home page", 30, () => find("home:new_mm"));
  await shot("home");
  await click("New design", "home:new_mm", async () => !(await find("home:new_mm")) && (await find("titlebar:preferences")));

  await click("Settings", "titlebar:preferences", () => find("prefs:page:Plugins"));
  await click("Plugins", "prefs:page:Plugins", () => find("prefs:plugins:install_url"));
  await shot("plugins");
  await click("Install from URL…", "prefs:plugins:install_url", () => find("prefs:plugins:url"));
  // Clicking and typing go together: a click that falls too early leaves the field empty and Review package gray.
  for (let go = 1; ; go++) {
    const box = await until("the address field", 30, () => find("prefs:plugins:url"));
    x("mousemove", Math.round(box.x), Math.round(box.y));
    await sleep(600 * slow);
    x("click", 1);
    await sleep(1000 * slow);
    // This display has no window manager to give the keyboard back once something else had it.
    x("windowfocus", w);
    await sleep(300 * slow);
    x("key", "ctrl+a");
    x("type", "--delay", 60, ref);
    await sleep(1000 * slow);
    await shot("address");
    // A refusal shows for a few seconds only, so take its picture while it is there.
    let looks = 0;
    try {
      await click("Review package", "dialog:Review package", async () => {
        if (await find("dialog:Install")) return true;
        if (++looks === 3) await shot("after-review");
        return false;
      }, 1);
      break;
    } catch (e) {
      if (go === 3) throw e;
      say(`  typing the address again: ${e.message}`);
    }
  }
  await shot("review");
  await click("Install", "dialog:Install", learn);
  const got = await learn();
  await shot("installed");
  if (want && got.version !== want) throw new Error(`installed Learn ${got.version}, expected ${want}`);
  say(`✓ Learn ${got.version ?? ""} is installed`);
  await click("OK", "prefs:ok", async () => !(await find("prefs:ok")));

  // Watch plays each step, so a lesson that really runs turns the view.
  const camera = async () => JSON.stringify(await client.call("ui.camera", {}));
  const before = await camera();
  await click("Start", "dialog:button::Start / Next", () => find("dialog::Lesson"));
  await sleep(4000 * slow);
  await shot("started");
  await click("Learners", "dialog::Learners", () => find("dialog:button::Watch"));
  await click("Watch", "dialog:button::Watch", async () => (await sleep(3000 * slow), true));
  await click("Lesson", "dialog::Lesson", () => find("dialog:button::Start / Next"));
  for (let i = 0; i < 4 && (await camera()) === before; i++) await click("Next", "dialog:button::Start / Next", async () => (await sleep(4000 * slow), true));
  await shot("lesson-1");
  if ((await camera()) === before) throw new Error("lesson 1 doesn't play: Next never turned the view");
  say("✓ lesson 1 plays");
}

let code = 0;
try {
  await run();
  say(`PASS: ${ref} installs on a fresh profile and starts lesson 1`);
} catch (e) {
  code = 1;
  await run.shot?.("failed").catch(() => {});
  console.error(`FAIL: ${e.message}\nPictures and log: ${out}`);
} finally {
  try {
    client?.close();
  } catch {}
  for (const c of children.reverse()) c.kill("SIGTERM");
  await sleep(1500);
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill("SIGKILL");
  fs.rmSync(profile, { recursive: true, force: true });
}
process.exit(code);
