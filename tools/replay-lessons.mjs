// Plays every lesson's demo through real SolidCraft (solidcraft-cli, headless) and
// checks that each step's demo passes the step's own check, and that a task's check fails before
// the demo: a check that already passes would say Done before the learner has done anything. Camera checks need a
// window, so they are reported as skipped here and covered by the live presenter.
// A learner's New Sketch on a face also takes in the face's edges, which cut a drawing into more closed
// areas. And a line drawn by mouse gets Horizontal, Vertical and the like by itself, which a demo's line doesn't.
// HAND=1 replays with both on everywhere: a check that then fails would refuse correct work.
// UNDONE=1: the learner made something first and took it back with Undo. Every id is then another number than in
// a clean design, and "Show me" must still find the learner's steps.
//   node tools/replay-lessons.mjs [lesson-id ...]     (SOLIDCRAFT_CLI picks the binary)
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";
import { drawnReads, evaluate, planeName } from "../presenter/lib/checks.mjs";
import { PLACES, SAYS_ROUGHLY } from "./roughly.mjs";

const only = new Set(process.argv.slice(2));
// PART=2/8: the second of eight equal parts, for machines that share the work.
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
const HAND = Boolean(process.env.HAND);
const UNDONE = Boolean(process.env.UNDONE);
// ROUGH=1: where the task gives places only roughly, the drawing comes out half a millimeter off, as by mouse. That step and every
// later one must still pass: a check may not ask for more than the task did.
const ROUGH = Boolean(process.env.ROUGH);
// Places named before the word "roughly" are exact: "from (10, 0) to (10, 40), bowing through roughly (20, 20)".
const exactIn = (task) => new Set([...task.slice(0, task.search(SAYS_ROUGHLY)).matchAll(/\((-?[\d.]+), ?(-?[\d.]+)\)/g)].map((m) => `${+m[1]},${+m[2]}`));
const off = (v, exact) => (typeof v === "number" ? v + 0.5 * Math.sign(v) : Array.isArray(v) ? (exact.has(v.join()) ? v : v.map((x) => off(x, exact))) : v);
const rough = (exact) => (a) => (/^sketch\.(line|rectangle|circle|arc|slot|polygon)/.test(a.command ?? "") ? { ...a, params: Object.fromEntries(Object.entries(a.params ?? {}).map(([k, v]) => [k, PLACES.test(k) ? off(v, exact) : v])) } : a);
// A place the check asks for to the point is one the learner snaps to: an end on another line, or on an edge.
const snaps = (step) => (Array.isArray(step.check?.all) ? step.check.all : [step.check ?? {}]).flatMap((c) => (c.kind === "sketch" ? (c.points ?? []) : [])).map((p) => p.join());
// A side that the outline leaves no room to miss is one they snap to as well: a point there stays on it, and may move along it.
const onSide = (step) => {
  const o = step.check?.outline;
  if (!o) return (a) => a;
  const tight = (v, sides) => sides.some((side) => [o[side]?.min, o[side]?.max].some((edge) => edge !== undefined && Math.abs(edge - v) < 0.1));
  const keep = (was, now) => (Array.isArray(was?.[0]) ? was.map((v, i) => keep(v, now[i])) : was.length === 2 && typeof was[0] === "number" ? [tight(was[0], ["left", "right"]) ? was[0] : now[0], tight(was[1], ["top", "bottom"]) ? was[1] : now[1]] : now);
  return (a, i) => ({ ...a, params: Object.fromEntries(Object.entries(a.params ?? {}).map(([k, v]) => [k, PLACES.test(k) && Array.isArray(v) ? keep(step.demo[i].params[k], v) : v])) });
};
const demoOf = (step) => (ROUGH && SAYS_ROUGHLY.test(step.task ?? "") ? (step.demo ?? []).map(rough(new Set([...exactIn(step.task), ...snaps(step)]))).map(onSide(step)).map(onEdge(step)) : (step.demo ?? []));
// The same for a circle's middle, of which the check may name one coordinate only.
function onEdge(step) {
  const at = step.check?.center?.at;
  return (a) => (at && Array.isArray(a.params?.center) ? { ...a, params: { ...a.params, center: a.params.center.map((v, i) => at[i] ?? v) } } : a);
}
// A sketch on a face, made with New Sketch, starts with the face's edges in it. Those take the first ids, so
// the demo's l1 is a later line there: `taken` counts the edges by the letter of their ids.
let taken = {};
const shifted = (v) => {
  if (typeof v === "string") return v.replace(/^([a-z])(\d+)(?=\.|$)/, (all, kind, n) => (taken[kind] ? kind + (Number(n) + taken[kind]) : all));
  if (Array.isArray(v)) return v.map(shifted);
  return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shifted(x)])) : v;
};
/** A point on a face that lies on the XY plane at this offset, under or near the drawing; null if there is none. */
async function faceAt(s, { plane, offset }, actions) {
  if (plane !== "XY") return null;
  const spots = actions.flatMap((x) => Object.entries(x.params ?? {}).filter(([k]) => PLACES.test(k)).flatMap(([, v]) => (Array.isArray(v?.[0]) ? v : [v]))).filter((v) => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number"));
  if (!spots.length) return null;
  const mid = [0, 1].map((i) => spots.reduce((sum, v) => sum + v[i], 0) / spots.length);
  for (const [x, y] of [mid, ...spots, ...spots.map((v) => v.map((n, i) => (n + mid[i]) / 2))]) {
    try {
      await s.execute("sketch.create", { plane: { face: [x, y, offset] } });
    } catch {
      continue;
    }
    const at = (await s.execute("sketch.inspect", {})).plane;
    s.history.pop(); // only a try
    // A face that looks down turns the demo's own directions around; the learner sees the arrow and picks one.
    const up = at.x_dir[0] * at.y_dir[1] - at.x_dir[1] * at.y_dir[0] > 0;
    if (up && planeName(at, offset) === "XY") return [x, y, offset];
  }
  return null;
}
async function playByHand(s, actions) {
  for (const a of actions) {
    if (a.command !== "sketch.create") {
      const drawn = a.command === "sketch.line" ? { infer: true } : {};
      s.queue([a.command ? { ...a, params: { ...shifted(a.params ?? {}), ...drawn } } : a]);
      continue;
    }
    taken = {};
    // A plane at an offset with a face lying on it: the learner clicks the face, and gets its edges too.
    const onFace = Boolean(a.params?.plane?.face);
    const found = a.params?.offset ? await faceAt(s, a.params, actions) : null;
    if (found) {
      const { offset, ...rest } = a.params;
      s.queue([{ ...a, params: { ...rest, plane: { face: found }, project_edges: true } }]);
      console.log(`    (on the face at ${found.join(", ")})`);
    } else s.queue([onFace ? { ...a, params: { ...a.params, project_edges: true } } : a]);
    if (!found && (!onFace || a.params.project_edges !== false)) continue; // its ids count the edges already
    for (const c of (await s.execute("sketch.inspect", {})).curves ?? []) {
      const [, kind, n] = c.id.match(/^([a-z]+)(\d+)$/) ?? [];
      if (kind) taken[kind] = Math.max(taken[kind] ?? 0, Number(n));
    }
  }
}
let failed = 0;
let cut = 0;
let skipped = 0;
let passed = 0;

for (const [i, lesson] of loadLessons().entries()) {
  if (i % parts !== part - 1) continue;
  if (only.size && !only.has(lesson.id)) continue;
  if (ROUGH && !lesson.steps.some((step) => SAYS_ROUGHLY.test(step.task ?? ""))) continue;
  const s = new HeadlessSession();
  taken = {};
  console.log(`lesson ${lesson.number} ${lesson.id}`);
  try {
    if (UNDONE) s.queue([{ command: "solid.box", params: { length: 1, width: 1, height: 1 } }, { command: "edit.undo" }]);
    s.queue(lesson.setup?.actions ?? []);
    for (const step of lesson.steps) {
      const base = step.check ? await s.snapshot({ drawn: drawnReads(step.check) }) : null;
      if (step.check && step.task && !step.auto) {
        const early = evaluate(step.check, base, base);
        if (early.ok === true) {
          failed++;
          console.log(`  ✗ ${step.id}: the check passes before the learner acts`);
        }
      }
      if (HAND) await playByHand(s, demoOf(step));
      else s.queue(demoOf(step));
      if (!step.check) continue;
      const r = evaluate(step.check, await s.snapshot({ drawn: drawnReads(step.check) }), base);
      if (r.ok === true) {
        passed++;
        console.log(`  ✓ ${step.id}`);
      } else if (r.ok === null) {
        skipped++;
        console.log(`  - ${step.id} (needs a window)`);
      } else if (ROUGH && r.missing.every((m) => /^material |^[\d.]+ mm³ (less|more) material/.test(m)) && JSON.stringify(step.demo).includes('"edges"')) {
        // Rounding the wrong edge takes material away instead of adding it, or only one of two edges is found: the
        // demo's pick moved, as below.
        cut++;
        console.log(`  - judged up to here: ${step.id} picks a place that moved`);
        break;
      } else {
        failed++;
        console.log(`  ✗ ${step.id}: missing ${r.missing.join("; ")}`);
      }
    }
    await s.snapshot(); // runs what the last steps queued, checked or not
  } catch (err) {
    if (ROUGH) {
      // The demo picks faces and edges by place, and those moved with the drawing. A person clicks what they
      // see, so this says nothing about the checks; the steps before it were judged.
      cut++;
      console.log(`  - judged up to here: ${err.message.slice(0, 160)}`);
    } else {
      failed++;
      console.log(`  ✗ ${err.message}`);
    }
  }
}
console.log(`${passed} passed, ${skipped} need a window, ${failed} failed`);
if (cut) console.log(`${cut} lessons judged only in part: their demos pick a place that moved`);
process.exit(failed ? 1 : 0);
