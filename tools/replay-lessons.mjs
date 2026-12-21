// Plays every lesson's demo through real SolidCraft (solidcraft-cli, headless) and
// checks that each step's demo passes the step's own check, and that a task's check fails before
// the demo: a check that already passes would say Done before the learner has done anything. Camera checks need a
// window, so they are reported as skipped here and covered by the live presenter.
//   node tools/replay-lessons.mjs [lesson-id ...]     (SOLIDCRAFT_CLI picks the binary)
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";

const only = new Set(process.argv.slice(2));
let failed = 0;
let skipped = 0;
let passed = 0;

for (const lesson of loadLessons()) {
  if (only.size && !only.has(lesson.id)) continue;
  const s = new HeadlessSession();
  console.log(`lesson ${lesson.number} ${lesson.id}`);
  try {
    for (const a of lesson.setup?.actions ?? []) await s.run(a);
    for (const step of lesson.steps) {
      const base = step.check ? await s.snapshot() : null;
      if (step.check && step.task && !step.auto) {
        const early = evaluate(step.check, base, base);
        if (early.ok === true) {
          failed++;
          console.log(`  ✗ ${step.id}: the check passes before the learner acts`);
        }
      }
      for (const a of step.demo ?? []) await s.run(a);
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
  } catch (err) {
    failed++;
    console.log(`  ✗ ${err.message}`);
  }
}
console.log(`${passed} passed, ${skipped} need a window, ${failed} failed`);
process.exit(failed ? 1 : 0);
