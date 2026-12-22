// Plays every lesson's demo through real SolidCraft (solidcraft-cli, headless) and
// checks that each step's demo passes the step's own check, and that a task's check fails before
// the demo: a check that already passes would say Done before the learner has done anything. Camera checks need a
// window, so they are reported as skipped here and covered by the live presenter.
// A learner's New Sketch on a face also takes in the face's edges, which cut a drawing into more closed
// areas. And a line drawn by mouse gets Horizontal, Vertical and the like by itself, which a demo's line doesn't.
// HAND=1 replays with both on everywhere: a check that then fails would refuse correct work.
//   node tools/replay-lessons.mjs [lesson-id ...]     (SOLIDCRAFT_CLI picks the binary)
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";
import { PLACES, SAYS_ROUGHLY } from "./roughly.mjs";

const only = new Set(process.argv.slice(2));
// PART=2/8: the second of eight equal parts, for machines that share the work.
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
const HAND = Boolean(process.env.HAND);
// ROUGH=1: where the task gives places only roughly, the drawing comes out half a millimeter off, as by mouse. That step and every
// later one must still pass: a check may not ask for more than the task did.
const ROUGH = Boolean(process.env.ROUGH);
// Places named before the word "roughly" are exact: "from (10, 0) to (10, 40), bowing through roughly (20, 20)".
const exactIn = (task) => new Set([...task.slice(0, task.search(SAYS_ROUGHLY)).matchAll(/\((-?[\d.]+), ?(-?[\d.]+)\)/g)].map((m) => `${+m[1]},${+m[2]}`));
const off = (v, exact) => (typeof v === "number" ? v + 0.5 * Math.sign(v) : Array.isArray(v) ? (exact.has(v.join()) ? v : v.map((x) => off(x, exact))) : v);
const rough = (exact) => (a) => (/^sketch\.(line|rectangle|circle|arc|slot|polygon)/.test(a.command ?? "") ? { ...a, params: Object.fromEntries(Object.entries(a.params ?? {}).map(([k, v]) => [k, PLACES.test(k) ? off(v, exact) : v])) } : a);
const demoOf = (step) => (ROUGH && SAYS_ROUGHLY.test(step.task ?? "") ? (step.demo ?? []).map(rough(exactIn(step.task))) : (step.demo ?? []));
// A sketch on a face, made with New Sketch, starts with the face's edges in it. Those take the first ids, so
// the demo's l1 is a later line there: `taken` counts the edges by the letter of their ids.
let taken = {};
const shifted = (v) => {
  if (typeof v === "string") return v.replace(/^([a-z])(\d+)(?=\.|$)/, (all, kind, n) => (taken[kind] ? kind + (Number(n) + taken[kind]) : all));
  if (Array.isArray(v)) return v.map(shifted);
  return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shifted(x)])) : v;
};
async function playByHand(s, actions) {
  for (const a of actions) {
    if (a.command !== "sketch.create") {
      const drawn = a.command === "sketch.line" ? { infer: true } : {};
      s.queue([a.command ? { ...a, params: { ...shifted(a.params ?? {}), ...drawn } } : a]);
      continue;
    }
    taken = {};
    const onFace = Boolean(a.params?.plane?.face);
    s.queue([onFace ? { ...a, params: { ...a.params, project_edges: true } } : a]);
    if (!onFace || a.params.project_edges !== false) continue; // its ids count the edges already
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
    s.queue(lesson.setup?.actions ?? []);
    for (const step of lesson.steps) {
      const base = step.check ? await s.snapshot() : null;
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
      const r = evaluate(step.check, await s.snapshot(), base);
      if (r.ok === true) {
        passed++;
        console.log(`  ✓ ${step.id}`);
      } else if (r.ok === null) {
        skipped++;
        console.log(`  - ${step.id} (needs a window)`);
      } else if (ROUGH && r.missing.every((m) => m.startsWith("material ")) && JSON.stringify(step.demo).includes('"edges"')) {
        // Rounding the wrong edge takes material away instead of adding it: the demo's pick moved, as below.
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
