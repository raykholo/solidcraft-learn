// Plays every lesson's demo through real SolidCraft (solidcraft-cli, headless) and
// checks that each step's demo passes the step's own check, and that a task's check fails before
// the demo: a check that already passes would say Done before the learner has done anything. Camera checks need a
// window, so they are reported as skipped here and covered by the live presenter.
// A learner's New Sketch on a face also takes in the face's edges, which cut a drawing into more closed
// areas. HAND=1 replays with that on everywhere: a check that then fails would refuse correct work.
//   node tools/replay-lessons.mjs [lesson-id ...]     (SOLIDCRAFT_CLI picks the binary)
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";

const only = new Set(process.argv.slice(2));
// PART=2/8: the second of eight equal parts, for machines that share the work.
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
const byHand = (a) => (process.env.HAND && a.command === "sketch.create" && a.params?.plane?.face ? { ...a, params: { ...a.params, project_edges: true } } : a);
let failed = 0;
let skipped = 0;
let passed = 0;

for (const [i, lesson] of loadLessons().entries()) {
  if (i % parts !== part - 1) continue;
  if (only.size && !only.has(lesson.id)) continue;
  const s = new HeadlessSession();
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
      s.queue((step.demo ?? []).map(byHand));
      if (!step.check) continue;
      const r = evaluate(step.check, await s.snapshot(), base);
      if (r.ok === true) {
        passed++;
        console.log(`  ✓ ${step.id}`);
      } else if (r.ok === null) {
        skipped++;
        console.log(`  - ${step.id} (needs a window)`);
      } else {
        failed++;
        console.log(`  ✗ ${step.id}: missing ${r.missing.join("; ")}`);
      }
    }
    await s.snapshot(); // runs what the last steps queued, checked or not
  } catch (err) {
    failed++;
    console.log(`  ✗ ${err.message}`);
  }
}
console.log(`${passed} passed, ${skipped} need a window, ${failed} failed`);
process.exit(failed ? 1 : 0);
