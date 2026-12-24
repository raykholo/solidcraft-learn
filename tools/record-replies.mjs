// Records what the released SolidCraft answers when the panel's re-check reads the design, before each lesson's first
// step and after each step's demo. plugin/fuel measures the re-check on these.
//   node tools/record-replies.mjs [lesson-id or number ...]     (SOLIDCRAFT_CLI picks the binary)
// Without names it records the lessons below: long sketches, sketches on a face, text, and large parts. `all` records all.
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";

export const RECORDED = [5, 8, 11, 27, 28, 58, 80];
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../test/replies");

/** A command with its parameters in the order of their names, as plugin/fuel looks it up. */
export function keyOf({ command, params }) {
  const sorted = (v) => {
    if (Array.isArray(v)) return v.map(sorted);
    return v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
  };
  return `${command} ${JSON.stringify(sorted(params))}`;
}

const flags = [false, true];
/** Every form of document.inspect the panel asks for, in this version and the ones before. */
export const DESIGN_READS = flags.flatMap((bodies) =>
  [false, "summary"].flatMap((timeline) => flags.map((sketch_counts) => ({ command: "document.inspect", params: { measure: bodies, bodies, timeline, sketch_counts } }))));

const LISTS = [
  { command: "parameters.list", params: { filter: "user" } },
  { command: "component.list", params: {} },
  { command: "joint.list", params: {} },
  { command: "inspect.holes", params: {} },
];

/** Everything the re-check may read of the design as it is now, by command. */
export function repliesOf(session) {
  const first = [...DESIGN_READS, ...LISTS];
  const replies = session.readAll(first);
  // The last form has everything in it.
  const design = replies[DESIGN_READS.length - 1];
  const second = [
    ...(design.sketches ?? []).map((s) => ({ command: "sketch.inspect", params: { sketch: s.id } })),
    ...(design.timeline ?? []).filter((f) => f.type !== "Sketch").map((f) => ({ command: "timeline.inspect", params: { feature: f.id } })),
  ];
  const more = session.readAll(second);
  return Object.fromEntries([...first.map((r, i) => [keyOf(r), replies[i]]), ...second.map((r, i) => [keyOf(r), more[i]])]);
}

export function record(lesson, session = new HeadlessSession()) {
  session.queue(lesson.setup?.actions ?? []);
  const start = repliesOf(session);
  const steps = lesson.steps.map((step) => {
    session.queue(step.demo ?? []);
    return { id: step.id, replies: repliesOf(session) };
  });
  return { lesson: lesson.id, start, steps };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2);
  const wanted = names.length ? names : RECORDED.map(String);
  const lessons = loadLessons().filter((l) => wanted.includes("all") || wanted.includes(l.id) || wanted.includes(String(l.number)));
  if (!lessons.length) {
    console.error(`✗ no lesson called ${wanted.join(", ")}`);
    process.exit(1);
  }
  fs.mkdirSync(OUT, { recursive: true });
  let failed = 0;
  for (const lesson of lessons) {
    try {
      const packed = gzipSync(JSON.stringify(record(lesson)), { level: 9 });
      fs.writeFileSync(path.join(OUT, `${lesson.id}.json.gz`), packed);
      console.log(`✓ lesson ${lesson.number} ${lesson.id}: ${lesson.steps.length} steps, ${Math.ceil(packed.length / 1024)} KB`);
    } catch (err) {
      failed++;
      console.log(`✗ lesson ${lesson.number} ${lesson.id}: ${err.message.slice(0, 300)}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
