// Renders one picture per lesson: the design its demo builds, from every step, as the learner
// sees it at the end. The next build shows it at the top of the Lesson tab.
//   node tools/lesson-pictures.mjs [lesson-id ...]     (SOLIDCRAFT_CLI picks the binary)
// Writes plugin/learn/pictures/lessons/<id>.png (480 x 360) and reduces each to 64 colors with
// Python's PIL, which keeps a picture near 20-40 KB. A lesson whose demo makes nothing to see
// (no body, no sketch) gets no picture, and the panel shows none.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";

const cli = process.env.SOLIDCRAFT_CLI ?? "solidcraft-cli";
const out = new URL("../plugin/learn/pictures/lessons/", import.meta.url).pathname;
const only = new Set(process.argv.slice(2));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "learn-pictures-"));
let made = 0, none = 0, failed = 0;

for (const lesson of loadLessons()) {
  if (only.size && !only.has(lesson.id)) continue;
  const s = new HeadlessSession({ cli });
  const png = path.join(out, `${lesson.id}.png`);
  try {
    for (const a of lesson.setup?.actions ?? []) await s.run(a);
    for (const step of lesson.steps) for (const a of step.demo ?? []) await s.run(a);
    const doc = await s.execute("document.inspect", {});
    if (!(doc.bodies?.length || doc.sketches?.length)) {
      fs.rmSync(png, { force: true });
      none++;
      console.log(`- ${lesson.number} ${lesson.id}: nothing to see`);
      continue;
    }
    const sc = path.join(tmp, `${lesson.id}.sc`);
    s.saveTo(sc);
    const r = spawnSync(cli, ["snapshot", "--in", sc, "--out", png, "--width", "480", "--height", "360", "--no-axes", "--no-grid"], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr.trim().slice(0, 300));
    const q = spawnSync("python3", ["-c", "import sys\nfrom PIL import Image\nf=sys.argv[1]\nImage.open(f).convert('RGB').quantize(64, method=Image.Quantize.MEDIANCUT).save(f, optimize=True)", png]);
    if (q.status !== 0) throw new Error(`quantize: ${q.stderr}`);
    // The page is dark or light: a part without a background fits both.
    const c = spawnSync("python3", [new URL("clear-background.py", import.meta.url).pathname, png], { encoding: "utf8" });
    if (c.status !== 0) throw new Error(`background: ${c.stderr}`);
    made++;
    console.log(`✓ ${lesson.number} ${lesson.id} ${(fs.statSync(png).size / 1024).toFixed(0)} KB`);
  } catch (err) {
    failed++;
    console.log(`✗ ${lesson.number} ${lesson.id}: ${err.message}`);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${made} pictures, ${none} with nothing to see, ${failed} failed`);
process.exit(failed ? 1 : 0);
