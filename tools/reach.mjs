// Finds the steps a learner's hand can't do from where the last step left the view. Watch mode turns the view by
// command; a learner has only what the app does by itself and what the lines of a step tell them. So this replays
// each lesson without the demo's own views and looks, before each click, at every ring of the step's picture that
// is a point of the design or a plane:
//   outside, covered   not in the free part of the window (off the edge, or under the ribbon, a panel or a bar)
//   edge-on, end-on    a sheet or face seen at less than 10 degrees, an edge seen along its length
//   hidden             something else lies in front of it
//   grid               a place given in numbers that no click lands on from so far away
//   close              two targets of one step within 12 points of each other
//
//   node tools/reach.mjs [--port N] [--json] [--left N] [--shots DIR] [lesson[/step] ...]
//     lesson   its id or its number; with a step, the lesson is replayed up to that step
//     --left   points at the window's left that the Learn panel covers (an empty profile has no such panel)
//     --shots  a folder: a picture of the window for each step with a finding, to see whether it is real
// SOLIDCRAFT_LEARN_CONTENT=<folder> reads the lessons from another copy of content/, for one from an older commit.
// Exit code: 0 nothing found, 1 findings, 2 it could not start, or something could not be replayed and nothing else
// was found.
//
// Needs a SolidCraft window with an empty profile and its control channel on, at one pixel to a point, on a screen
// of at least 1920 x 1080 (Xvfb :N -screen 0 1920x1080x24). It opens a design tab of its own for each lesson and
// closes it again. Nothing else may use that window meanwhile.
// tools/reach-run.sh starts such a window, runs this and stops it again.
import fs from "node:fs";
import path from "node:path";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { connectToApp } from "../presenter/lib/control.mjs";
import { AppSession } from "../presenter/lib/session.mjs";
import * as R from "./lib/reach.mjs";

const SIZES = [[1366, 768], [1920, 1080]];
// Tools whose window decides what can be picked, and so what the pointer finds. A sketch's tools don't.
const PICKS = /^(sketch\.create|(construct|solid|surface|sheet|plastic|frame)\.)/;

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  if (value === undefined || value.startsWith("--")) fail(`${name} needs a value`);
  return value;
};
const flag = (name) => args.includes(name) && Boolean(args.splice(args.indexOf(name), 1));
function fail(why) {
  console.error(why);
  process.exit(2);
}
const number = (name, value) => {
  if (value !== undefined && !(Number(value) >= 0)) fail(`${name} needs a number`);
  return value === undefined ? undefined : Number(value);
};
const port = number("--port", option("--port"));
const left = number("--left", option("--left")) ?? 0;
const shots = option("--shots");
const asJson = flag("--json");
if (args.some((a) => a.startsWith("--"))) fail(`unknown option ${args.find((a) => a.startsWith("--"))}`);

// An error here is not a finding: without this, node would end with 1.
let lessons;
try { lessons = loadLessons(); } catch (err) { fail(`can't read the lessons: ${err.message}`); }
const names = (lesson, word) => word === lesson.id || word === String(lesson.number);
for (const word of args) {
  const [l, s] = word.split("/");
  const lesson = lessons.find((x) => names(x, l));
  if (!lesson || (s && !lesson.steps.some((x) => x.id === s))) fail(`no lesson or step ${word}`);
}
const asked = (lesson) => args.filter((w) => names(lesson, w.split("/")[0])).map((w) => w.split("/")[1]);
const wanted = (lesson, step) => !args.length || asked(lesson).some((s) => s === undefined || s === step.id);

const c = await connectToApp({ port }).catch((err) => fail(`can't reach SolidCraft: ${err.message}`));
const s = new AppSession();
s.client = c;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The camera once it has stood still for a while. */
async function still() {
  let camera, last = "", same = 0;
  for (let i = 0; i < 60 && same < 3; i++) {
    camera = await c.call("ui.camera", {});
    const now = JSON.stringify(camera);
    same = now === last ? same + 1 : 0;
    last = now;
    await sleep(60);
  }
  return camera;
}
const setCamera = async ({ target, yaw, pitch, roll = 0, distance }) => {
  await c.call("ui.camera", { target, yaw, pitch, roll, distance });
  return still();
};
const openSketch = async () => (await c.execute("document.inspect", { measure: false, timeline: false, bodies: false })).active_sketch ?? null;

async function resize([width, height]) {
  await c.call("ui.resize", { width, height });
  let now;
  for (let i = 0; i < 50; i++) {
    await sleep(100);
    now = (await c.call("ui.inspect", {})).viewport;
    // The design is drawn under the ribbon too, over the whole width.
    if (now && Math.abs(now[2] - width) < 2 && now[1] + now[3] <= height + 1 && now[1] + now[3] > height - 60) return;
  }
  throw new Error(`the window didn't become ${width} x ${height} (the design is drawn in ${JSON.stringify(now)})`);
}

/** The part of the window a click on the design can use. */
async function freeArea(viewport) {
  // Without parameters this only reads. `effective_usable` is what the app itself keeps free when it fits a view.
  const usable = (await c.call("ui.panel_fixture", {})).effective_usable;
  if (!usable) throw new Error("this SolidCraft doesn't say which part of the window is free");
  const rect = (r) => [r.origin.x, r.origin.y, r.size.width, r.size.height];
  const obstacles = usable.obstacles.map(rect);
  if (left) obstacles.push([0, 0, left, viewport[1] + viewport[3]]);
  // The settings box of an open tool isn't one of those: 248 points wide at the right, from its title to its OK.
  const box = new Map((await c.call("ui.handles", { prefix: "dialog:" })).map((h) => [h.name, h]));
  const title = box.get("dialog:title"), ok = box.get("dialog:OK");
  if (title && ok) {
    const right = viewport[0] + viewport[2] - 15;
    obstacles.push([right - 248, title.y - 22, 248, ok.y - title.y + 47]);
  }
  return { domain: rect(usable.domain), obstacles };
}

/** The finished and open sketches: where each lies, and what is drawn in it. */
async function readSketches() {
  const { sketches = [] } = await c.execute("document.inspect", { measure: false, timeline: false, bodies: false });
  const all = new Map();
  for (const { id } of sketches) {
    const sketch = await c.execute("sketch.inspect", { sketch: id });
    if (sketch.plane) all.set(id, sketch);
  }
  return all;
}

/** Faces the sketch that is open now, as the app does when a person opens it. `faces`: the targets on bodies just clicked. */
async function turnToSketch(id, faces) {
  const sketch = await c.execute("sketch.inspect", { sketch: id });
  if (!sketch.plane) return null;
  const picked = faces.findLast((point) => R.offPlane(sketch.plane, point) < 0.05) ?? null;
  await setCamera(R.faceSketch(await still(), sketch.plane, R.reachOf(sketch.curves), picked));
  return sketch.plane;
}

/** A line of a sketch that runs through a point, as a direction in the design. */
function lineThrough(sketch, point) {
  for (const k of sketch.curves ?? []) {
    if (k.type !== "line" || !Array.isArray(k.start_at) || !Array.isArray(k.end_at)) continue;
    const a = R.onPlane(sketch.plane, k.start_at), b = R.onPlane(sketch.plane, k.end_at);
    const along = b.map((v, i) => v - a[i]), way = point.map((v, i) => v - a[i]);
    const size = Math.hypot(...along), t = R.dot(way, along) / size ** 2;
    if (size > 1e-6 && t > -0.01 && t < 1.01 && Math.hypot(...R.cross(way, along)) / size < 0.05) return R.unit(along);
  }
  return null;
}

const facing = (sketch) => (sketch ? [R.planeNormal(sketch.plane)] : []);

/** Looks at the targets from the view as it is. `tool`: the command whose window is open for the click. */
async function look(targets, { step, sketches, open, tool }) {
  const camera = await still();
  const { viewport, sheet_page: page } = await c.call("ui.inspect", {});
  if (page) return { page: true };
  const area = await freeArea(viewport);
  const marks = [];
  for (const { ring, line } of targets) {
    const text = step.do?.[line - 1]?.text ?? step.task ?? "";
    const mark = { ring, wants: R.wantsEdge(step.do ? text : "", tool) ? "edge" : "face", normals: [] };
    marks.push(mark);
    if (ring.plane) {
      const p = await c.call("ui.at", { plane: ring.plane }).catch(() => null);
      if (!p) { mark.unjudged = "the plane isn't shown"; continue; }
      mark.at = Array.isArray(p) ? p : [p.x, p.y];
      mark.normals = [R.ORIGIN_NORMALS[ring.plane]].filter(Boolean);
      mark.dir = R.sightAt(camera, viewport, mark.at).dir;
    } else {
      const plane = sketches.get(open)?.plane;
      if (ring.sketch && !plane) { mark.unjudged = "no sketch is open"; continue; }
      mark.world = ring.world ?? R.onPlane(plane, ring.sketch);
      mark.at = (await c.call("ui.worldToScreen", { points: [mark.world] }))[0];
    }
    const sight = mark.world ? R.sight(camera, mark.world) : null;
    if (sight) {
      mark.dir = sight.dir;
      // A sketch that is open is drawn through the part: only where it lies and how flat it is seen counts.
      // A 3D sketch has no plane of its own.
      if (open !== null) mark.normals = facing(sketches.get(open));
      else {
        const { hits } = await c.call("ui.pick", { rays: R.feelers(mark.world), edges: false });
        mark.normals = R.normalsAt(mark.world, hits);
        mark.edge = R.edgeAlong(mark.normals);
        // On a body, its faces decide: a sketch whose plane happens to pass there may be well in sight when they aren't.
        mark.onBody = mark.normals.length > 0;
        for (const sketch of sketches.values()) {
          if (R.offPlane(sketch.plane, mark.world) > 0.05) continue;
          if (!mark.onBody) mark.normals.push(R.planeNormal(sketch.plane));
          if (/\b(line|side|path|axis)\b/i.test(text)) {
            const along = lineThrough(sketch, mark.world);
            if (along) { mark.edge = along; mark.wants = "edge"; }
          }
        }
      }
    }
    if (open !== null || R.spot(mark.at, area) !== "free") continue;
    if (sight) {
      const { hits } = await c.call("ui.pick", { rays: [{ origin: sight.origin, dir: sight.dir }], edges: false });
      if (hits[0]?.point && R.hides(R.hoverDepth({ point: hits[0].point }, sight, new Map()), sight.depth, camera)) {
        mark.front = `the body ${hits[0].body}`;
        continue;
      }
    }
    // The pointer finds what a ray doesn't: sheets, and what is drawn in other sketches.
    await c.call("ui.move", { x: mark.at[0], y: mark.at[1] });
    await sleep(200);
    const { hover } = await c.call("ui.inspect", {});
    if (!hover) continue;
    if (ring.plane) {
      if (!(hover.type === "plane" && hover.name === ring.plane)) mark.front = R.nameHover(hover);
    } else {
      const planes = new Map([...sketches].map(([id, sketch]) => [id, sketch.plane]));
      if (R.hides(R.hoverDepth(hover, sight, planes), sight.depth, camera)) mark.front = R.nameHover(hover);
    }
  }
  return { camera, viewport, area, marks };
}

/** Everything wrong with the targets: [{ i, kind, ... }]. */
const wrongs = ({ marks, area }) => [
  ...marks.flatMap((mark, i) => (mark.unjudged ? [] : R.judge(mark, area).slice(0, 1).map((w) => ({ i, ...w })))),
  ...R.closePairs(marks).map(([i, j, points]) => ({ i, j, kind: "close", points })),
];

/** Rolls the wheel, or slides the view, until the targets of the events `from` are in sight. Closer goes by twice, or `ratio`. */
async function shift(way, from, sketches, open, ratio) {
  const camera = await still();
  const { viewport } = await c.call("ui.inspect", {});
  const area = await freeArea(viewport);
  const plane = sketches.get(open)?.plane;
  const points = from.flatMap((e) => (e.look ?? []).map((t) => t.ring)).map((r) => r.world ?? (r.sketch && plane ? R.onPlane(plane, r.sketch) : null)).filter(Boolean);
  if (way === "slide") return setCamera(R.slide(camera, viewport, area, points));
  if (way === "out") return setCamera(R.wheel(camera, ratio ?? R.zoomOut(camera, viewport, area, points) ?? 2));
  // The point under the pointer stays where it is.
  return setCamera(R.wheel(camera, 1 / (ratio ?? 2), points[0]));
}

/** A picture taken in case the sketch would show a finding, and it didn't. */
const dropShot = (seen) => { if (seen?.shot && !seen.kept) fs.rmSync(seen.shot, { force: true }); };

const findings = [], unjudged = [];
let judged = 0;

async function play(lesson, size) {
  const name = size.join("x");
  const missed = (step, target, why) => unjudged.push({ lesson: lesson.id, step: step?.id, target, why, size: name });
  await c.call("ui.documents", { action: "new" });
  await s.agentCursor(false);
  let turned = false;
  let step;
  try {
    for (const a of lesson.setup?.actions ?? []) await s.run(a, { animate: false });
    let open = await openSketch();
    // The last steps nobody asked for needn't be played.
    const last = lesson.steps.findLastIndex((x) => wanted(lesson, x));
    for (step of lesson.steps.slice(0, last + 1)) {
      const events = R.walk(step);
      // Targets on a sheet or face that only the sketch made on it can say the direction of.
      let waiting = null;
      let byHand = false;
      let faces = [];

      const report = ({ camera, viewport, area, marks, shot }, home, found) => {
        for (const w of found) {
          const points = marks.map((m) => m.world).filter(Boolean);
          const pair = w.j === undefined ? null : [marks[w.i].world, marks[w.j].world];
          const fine = home?.marks && !home.marks[w.i].unjudged && !wrongs(home).some((h) => [h.i, h.j].some((k) => k !== undefined && (k === w.i || k === w.j)));
          findings.push({
            number: lesson.number, lesson: lesson.id, step: step.id, target: marks[w.i].ring, kind: w.kind, size: name,
            ...(w.by && { by: w.by }), ...(w.angle !== undefined && { angle: w.angle }),
            ...(w.j !== undefined && { other: marks[w.j].ring, points: w.points }), ...(turned && { turned }), ...(shot && { shot }),
            cure: R.cure(w.kind, {
              out: marks[w.i].world ? R.zoomOut(camera, viewport, area, points) : null,
              closer: pair?.every(Boolean) ? R.comeCloser(camera, viewport, area, pair) : null,
              home: Boolean(fine),
            }),
          });
        }
      };

      for (const [n, event] of events.entries()) {
        if (event.view) { await c.call("ui.view", { view: event.view }); await still(); turned = byHand = false; }
        else if (event.demo || event.move) {
          const from = event.move?.camera?.zoom;
          // The step says what to point at while coming closer; the next step's targets are the nearest we know to that.
          const ahead = from > 1 ? R.walk(lesson.steps[lesson.steps.indexOf(step) + 1] ?? {}).filter((e) => e.look).slice(0, 1) : [];
          if (from) await shift(from < 1 ? "out" : "in", ahead, open === null ? new Map() : await readSketches(), open, from < 1 ? 1 / from : from);
          else await s.run(event.demo ?? event.move, { animate: false });
          if (event.move?.camera?.orbit_deg || event.move?.camera?.tilt_deg) turned = true;
          if (event.move?.view || event.demo?.view) turned = false;
          await still();
          open = await openSketch();
        } else if (event.turn) byHand = turned = true;
        else if (event.zoom || event.slide) await shift(event.zoom ?? "slide", events.slice(n + 1), open === null ? new Map() : await readSketches(), open);
        else if (event.act) {
          await s.run(event.act, { animate: false });
          const now = await openSketch();
          if (now !== null && now !== open) {
            const plane = await turnToSketch(now, faces);
            if (waiting && plane) {
              // The last target on that sheet was the click that chose it.
              const lies = (m) => m.world && !m.normals.length && R.offPlane(plane, m.world) < 0.5;
              for (const seen of [waiting.seen, waiting.home]) {
                const mark = seen?.marks?.findLast(lies);
                if (mark) mark.normals = [R.planeNormal(plane)];
              }
              const late = wrongs(waiting.seen).filter((w) => w.kind === "edge-on" && !waiting.said.has(w.i));
              report(waiting.seen, waiting.home, late);
              if (late.length) waiting.seen.kept = true;
            }
          }
          open = now;
          dropShot(waiting?.seen);
          waiting = null;
          faces = [];
        } else if (event.look && wanted(lesson, step)) {
          if (byHand) { for (const t of event.look) missed(step, t.ring, "the learner turns the view by hand first"); continue; }
          const sketches = await readSketches();
          const next = events.slice(n + 1).find((e) => e.act)?.act.command;
          const tool = step.picture.open ?? next;
          const starts = open === null && tool && PICKS.test(tool);
          const begin = async () => { if (starts) { await c.execute("select.clear", {}); await c.call("ui.start", { command: tool }).catch((err) => missed(step, null, `looked without the tool's window: ${err.message}`)); await sleep(500); } };
          const end = async () => {
            if (!starts) return;
            for (let i = 0; i < 2; i++) { await c.call("ui.key", { key: "Escape" }); await sleep(150); }
            // New Sketch with something picked would open one at once.
            if ((await openSketch()) !== null) {
              await c.execute("sketch.cancel", {});
              missed(step, null, "New Sketch opened one by itself; it was canceled, and later numbers in History may be one off");
            }
          };
          const camera = await still();
          await begin();
          const seen = await look(event.look, { step, sketches, open, tool: next });
          if (seen.page) { await end(); for (const t of event.look) missed(step, t.ring, "the window shows a drawing"); continue; }
          for (const m of seen.marks) m.unjudged ? missed(step, m.ring, m.unjudged) : judged++;
          const found = wrongs(seen);
          event.look.forEach((t, i) => { if (R.offGrid(camera, t.ring.sketch, step.do?.[t.line - 1]?.text)) found.push({ i, kind: "grid" }); });
          const unsure = next === "sketch.create" && seen.marks.some((m) => m.world && !m.normals.length);
          if (next === "sketch.create") faces = seen.marks.filter((m) => m.onBody).map((m) => m.world);
          if ((found.length || unsure) && shots) {
            fs.mkdirSync(shots, { recursive: true });
            seen.shot = path.resolve(shots, `${lesson.number}-${step.id}-${n + 1}-${name}.png`);
            seen.kept = found.length > 0;
            await c.call("ui.screenshot", { path: seen.shot });
          }
          let home = null;
          if (found.length || unsure) {
            // Would the small house help? Look from there, and come back.
            await c.call("ui.view", { view: "home" });
            home = await look(event.look, { step, sketches, open, tool: next });
          }
          await end();
          await setCamera(camera);
          await c.call("ui.move", { x: size[0] / 2, y: size[1] - 128 });
          report(seen, home, found);
          if (unsure) waiting = { seen, home, said: new Set(found.map((w) => w.i)) };
        }
      }
    }
  } catch (err) {
    unjudged.push({ lesson: lesson.id, step: step?.id, why: `stopped here: ${err.message}`, size: name, stopped: true });
    if (c.closed) throw err;
  } finally {
    if (!c.closed) await c.call("ui.documents", { action: "close", force: true }).catch(() => {});
  }
}

try {
  for (const size of SIZES) {
    await resize(size);
    for (const lesson of lessons.filter((l) => l.steps.some((x) => wanted(l, x)))) {
      const before = findings.length;
      await play(lesson, size);
      if (!asJson) console.error(`${size.join("x")} ${lesson.number} ${lesson.id}: ${findings.length - before}`);
    }
  }
} catch (err) {
  unjudged.push({ why: `the run stopped: ${err.message}`, stopped: true });
}
c.close();

const all = R.merge(findings).sort((a, b) => a.number - b.number);
const stopped = unjudged.filter((u) => u.stopped);
if (asJson) console.log(JSON.stringify({ sizes: SIZES, judged, findings: all, unjudged }, null, 2));
else {
  for (const f of all) console.log(R.sentence(f));
  for (const u of stopped) console.log(`! ${[u.lesson, u.step].filter(Boolean).join("/")} ${u.why}${u.size ? ` (${u.size})` : ""}`);
  console.log(`${all.length} findings; ${judged} looks at a target, ${unjudged.length - stopped.length} not judged, ${stopped.length} replays stopped`);
}
process.exitCode = all.length ? 1 : stopped.length ? 2 : 0;
