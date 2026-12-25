// Tries to fool every check. For each checked step it plays the lesson up to that step in real SolidCraft
// (solidcraft-cli, headless), then does the step wrong in four ways, and the check must refuse each one:
//   size     one number the task or its hints ask for is wrong
//   missing  one thing the demo makes is left out
//   extra    one thing too many: a circle in the open sketch, or a second body
//   mistake  what a beginner plausibly does instead, from mistakes.mjs and cases/; LIST=1 prints each and who refused it
// A check that says Done to wrong work strands the learner in a later step, where nothing says what went wrong.
// And the other way round: right answers done differently, from other-ways.mjs and cases/, which the check must accept, and
// the checks of the steps built on them too.
//   node tools/break-lessons.mjs [lesson-id ...]     (SOLIDCRAFT_CLI picks the binary, JOBS how many at once)
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";
import { drawnReads, evaluate } from "../presenter/lib/checks.mjs";
import { MISTAKES as FIRST_MISTAKES } from "./mistakes.mjs";
import { OTHER_WAYS as FIRST_WAYS } from "./other-ways.mjs";
import { MISTAKES as MORE_MISTAKES, OTHER_WAYS as MORE_WAYS, merge } from "./cases/index.mjs";
import { KNOWN } from "./cases/known.mjs";
import { PLACES, SAYS_ROUGHLY } from "./roughly.mjs";

const MISTAKES = merge(FIRST_MISTAKES, MORE_MISTAKES);
const OTHER_WAYS = merge(FIRST_WAYS, MORE_WAYS);

const READS = /^(document\.inspect|sketch\.inspect|inspect\.|view\.|drawing\.(inspect|status|list|open)$|.*\.list$|assembly\.(mass_properties|bom)$|browser\.|config\.table$)/;
// Where a command acts, not how big its result is.
const PICKS = new Set(["$feature", "$part", "edges", "faces", "face", "plane", "axis", "profile", "profiles", "curve", "curves", "entities", "bodies", "body", "target", "targets", "tool", "tools", "path", "a", "b", "at", "near", "index", "sketch", "features"]);
const edits = (a) => Boolean(a.command) && !READS.test(a.command);
const clone = (x) => JSON.parse(JSON.stringify(x));

/** The numbers the learner is asked for. */
function asked(step) {
  const text = [step.task, ...(step.hints ?? [])].filter(Boolean).join(" ");
  const numbers = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  return new Set(/\bfull turn\b/i.test(text) ? [...numbers, 360] : numbers);
}

const numeric = (v) => (typeof v === "number" ? v : typeof v === "string" && /^-?\d+(\.\d+)?( ?(mm|deg))?$/.test(v) ? parseFloat(v) : null);
const like = (old, n) => (typeof old === "number" ? n : String(old).replace(/^-?\d+(\.\d+)?/, String(n)));
const isPoint = (v) => Array.isArray(v) && v.length >= 2 && v.every((n) => typeof n === "number");

/** Every way to get one asked-for number wrong in a demo: [label, demo]. */
export function wrongSizes(step) {
  const want = asked(step);
  const wanted = (v) => [v, v * 2, v / 2].some((n) => want.has(Math.abs(n)));
  const out = [];
  // "Draw it roughly from (6, 0) to (10, 1)" gives no size to get wrong; npm run replay:rough covers those.
  const loose = SAYS_ROUGHLY.test(step.task ?? "");
  (step.demo ?? []).forEach((action, i) => {
    if (!edits(action)) return;
    const drawn = loose && /^(sketch|solid\.hole)\b/.test(action.command);
    const walk = (node, trail) => {
      for (const [key, v] of Object.entries(node ?? {})) {
        if (PICKS.has(key) || (drawn && PLACES.test(key))) continue;
        const n = numeric(v);
        if (n !== null && n !== 0 && wanted(n)) {
          const demo = clone(step.demo);
          const spot = trail.reduce((o, k) => o[k], demo[i].params);
          const wrong = /count|quantity|teeth|sides/i.test(key) ? n + 1 : n * 1.5;
          spot[key] = like(v, wrong);
          out.push([`${action.command} ${[...trail, key].join(".")} ${v} → ${spot[key]}`, demo]);
        } else if (v !== null && typeof v === "object" && !isPoint(v) && !(Array.isArray(v) && v.every(isPoint))) {
          walk(v, [...trail, key]);
        }
      }
    };
    walk(action.params, []);
    // A drawn shape, given by its points: the same shape, half as big again. A dimension later in the
    // same demo sets the size whatever was drawn.
    if (!drawn && /^sketch\./.test(action.command) && !step.demo.slice(i + 1).some((a) => a.command === "sketch.dimension")) {
      const points = [];
      const scan = (v, key) => (PICKS.has(key) ? null : isPoint(v) ? points.push(v) : v !== null && typeof v === "object" && Object.entries(v).forEach(([k, y]) => scan(y, Array.isArray(v) ? key : k)));
      scan(action.params, "");
      const sides = points.flatMap((p, j) => [...p, ...(j ? p.map((n, k) => n - points[j - 1][k]) : [])]).filter((n) => n !== 0);
      if (points.length > 1 && sides.some((n) => want.has(Math.abs(n)))) {
        const demo = clone(step.demo);
        const [x0, y0] = points[0];
        const grow = (v, key) => (PICKS.has(key) ? v : isPoint(v) ? [x0 + (v[0] - x0) * 1.5, y0 + (v[1] - y0) * 1.5] : Array.isArray(v) ? v.map((y) => grow(y, key)) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, grow(y, k)])) : v);
        demo[i].params = grow(demo[i].params, "");
        out.push([`${action.command} drawn 1.5 times as big`, demo]);
      }
    }
  });
  return out;
}

export function missingItems(step) {
  const all = step.demo ?? [];
  const at = all.map((a, i) => (edits(a) ? i : -1)).filter((i) => i >= 0);
  return at.map((i) => [`without ${all[i].command}${at.length > 1 ? ` (${i + 1})` : ""}`, all.filter((_, j) => j !== i), finishedAnyway(all, i)]);
}

const CIRCLE = { command: "sketch.circle.center", params: { center: [-137, -141], radius: 3.7 } };
const BOX = { command: "solid.box", params: { length: 7, width: 7, height: 7, center: [-400, -400, 3.5], body_name: "Stray" } };

function extraItem(step, snap) {
  // Opening a sketch draws nothing: what is drawn in it is counted by the next step.
  const does = step.demo.filter(edits);
  if (does.at(-1).command === "sketch.create") return null;
  const kinds = JSON.stringify(step.check);
  if (/"kind":"(drawing|camera_view|camera_moved|parameters|exploded_view)"/.test(kinds) && !/"kind":"(bodies|sketch|feature)"/.test(kinds)) return null;
  if (snap.inspect.active_sketch != null) return ["a stray circle", [...step.demo, CIRCLE]];
  const finish = step.demo.findIndex((a) => a.command === "sketch.finish");
  if (finish >= 0 && !step.demo.slice(finish + 1).some(edits)) return ["a stray circle before Finish Sketch", step.demo.toSpliced(finish, 0, CIRCLE)];
  return ["a second, stray body", [...step.demo, BOX]];
}

// Extrude, a new sketch and most other commands finish an open sketch by themselves, so leaving out a Finish
// Sketch that something follows is the same work, as long as the design looks the same too. Only for that: a
// snapshot can't see everything (a plane's height, the values in a configuration), so elsewhere two designs
// that look the same may still differ.
const looks = (snap) => JSON.stringify({ ...snap, interference: null }, (k, v) => (k === "ms" || k === "revision" ? undefined : v));
const finishedAnyway = (demo, i) => demo[i].command === "sketch.finish" && demo.slice(i + 1).some(edits);

/** The first ten lessons have to hold up for someone who has never done any of this. */
const BEGINNER = 10;

function mistakes(lesson, step) {
  const own = Object.entries(MISTAKES[lesson.id]?.[step.id] ?? {});
  if (!own.length && lesson.number <= BEGINNER && step.task) throw new Error(`lesson ${lesson.number}, step ${step.id}: mistakes.mjs has no wrong answer for it`);
  return own.map(([label, demo]) => ["mistake", label, demo.map(([command, params]) => ({ command, params }))]);
}

function otherWays(lesson, step) {
  const own = OTHER_WAYS[lesson.id]?.[step.id];
  if (!own && lesson.number <= BEGINNER && step.task) throw new Error(`lesson ${lesson.number}, step ${step.id}: other-ways.mjs has no other right answer for it`);
  return typeof own === "object" ? Object.entries(own).map(([label, demo]) => [label, demo.map(([command, params]) => ({ command, params }))]) : [];
}

/** Does a step another way, then the rest of the lesson as shown. What was refused, or null. */
async function refusedRight(lesson, index, before, base, demo) {
  const m = new HeadlessSession();
  m.history = [...before, ...demo.filter(edits)];
  const look = (step) => ({ overlaps: JSON.stringify(step.check ?? null).includes('"interference"'), drawn: drawnReads(step.check) });
  let from = base;
  // A sketch whose own axes point another way: what we would draw in it next lands elsewhere, what the learner draws doesn't.
  const turned = demo.some((a) => a.command === "sketch.create" && (a.params.flip || a.params.plane === "XZ"));
  for (const [i, step] of lesson.steps.slice(index, turned ? index + 1 : undefined).entries()) {
    try {
      if (i > 0) {
        if (!step.demo?.some(edits)) continue;
        from = step.check ? await m.snapshot(look(step)) : from;
        // Done along with an earlier step already: the panel says so, and nobody does it twice.
        if (step.check && evaluate(step.check, from, from).ok === true) continue;
        m.history.push(...step.demo.filter(edits).map(({ command, params }) => ({ command, params: params ?? {} })));
      }
      if (!step.check) continue;
      const verdict = evaluate(step.check, await m.snapshot(look(step)), from);
      if (verdict.ok === false) return `${i ? `then ${step.id}: ` : ""}${verdict.missing.join("; ")}`;
    } catch (e) {
      // The panel finds the learner's own curves for a demo that names ours (l1); this replay can't.
      if (i > 0 && /unknown (entity|curve)|no (such )?(entity|curve|point)|not found/i.test(e.message)) return null;
      return `${i ? `then ${step.id}: ` : ""}SolidCraft: ${e.message.slice(0, 220)}`;
    }
  }
  return null;
}

async function lessonRun(lesson) {
  const lines = [];
  let bad = 0;
  let tried = 0;
  let others = 0;
  const s = new HeadlessSession();
  s.queue(lesson.setup?.actions ?? []);
  for (const [index, step] of lesson.steps.entries()) {
    const before = [...s.history];
    const checked = step.check && !step.auto && step.demo?.some(edits) && !/^camera/.test(step.check.kind ?? "");
    const look = { overlaps: JSON.stringify(step.check ?? null).includes('"interference"'), drawn: drawnReads(step.check) };
    const base = checked ? await s.snapshot(look) : null;
    s.queue(step.demo ?? []);
    if (!checked) continue;
    const right = await s.snapshot(look);
    const extra = extraItem(step, right);
    const tries = [...wrongSizes(step).map((m) => ["size", ...m]), ...missingItems(step).map((m) => ["missing", ...m]), ...(extra ? [["extra", ...extra]] : []), ...mistakes(lesson, step)];
    for (const [label, demo] of otherWays(lesson, step)) {
      others++;
      const why = await refusedRight(lesson, index, before, base, demo);
      if (why) {
        bad++;
        lines.push(`  ✗ ${step.id}: right, but refused: ${label}: ${why}`);
      }
    }
    const allowed = step.check_allows ?? {};
    for (const [kind, label, demo, same] of tries) {
      if (typeof allowed[kind] === "string" || Object.keys(allowed[kind] ?? {}).some((spot) => label.split(" ").includes(spot))) continue;
      tried++;
      const m = new HeadlessSession();
      m.history = [...before];
      let ok = false;
      let why = null;
      let said = [];
      try {
        // All at once: one replay instead of one per command.
        m.history.push(...demo.filter(edits).map(({ command, params }) => ({ command, params: params ?? {} })));
        const got = await m.snapshot(look);
        const verdict = evaluate(step.check, got, base);
        said = verdict.missing;
        ok = verdict.ok === true && !(same && looks(got) === looks(right));
      } catch (e) {
        // SolidCraft itself refuses the wrong work, so the learner can't get here with it. A stray
        // item is always possible, though: if that fails, this tool is at fault.
        why = e.message;
      }
      if (process.env.LIST && kind === "mistake") lines.push(`  · ${step.id}: ${label}: ${ok ? "ACCEPTED" : why ? `SolidCraft: ${why.slice(0, 160)}` : said.join("; ")}`);
      if (why && kind === "extra") {
        bad++;
        lines.push(`  ? ${step.id}: could not add ${label}: ${why.slice(0, 200)}`);
      }
      const known = kind === "mistake" && KNOWN[`${lesson.id}/${step.id}: ${label}`];
      if (ok && known) {
        lines.push(`  ~ ${step.id}: accepts ${label}, as we know: ${known}`);
      } else if (ok) {
        bad++;
        lines.push(`  ✗ ${step.id}: ${kind}: accepts ${label}`);
      } else if (known) {
        bad++;
        lines.push(`  ? ${step.id}: ${label} is refused now: take it out of cases/known.mjs`);
      }
    }
  }
  console.log(`lesson ${lesson.number} ${lesson.id}: ${tried} wrong and ${others} other right answers tried, ${bad} judged wrongly${lines.length ? "\n" + lines.join("\n") : ""}`);
  return bad;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2);
  // PART=2/8: the second of eight equal parts, for machines that share the work.
  const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
  const lessons = loadLessons().filter((l, i) => i % parts === part - 1 && (!only.length || only.includes(l.id)));
  if (lessons.length === 1) {
    process.exit((await lessonRun(lessons[0])) ? 1 : 0);
  } else {
    const queue = [...lessons];
    let bad = 0;
    const worker = async () => {
      for (let l; (l = queue.shift()); ) {
        const out = await new Promise((done) => {
          const p = spawn(process.execPath, [fileURLToPath(import.meta.url), l.id], { stdio: ["ignore", "pipe", "pipe"] });
          let text = "";
          p.stdout.on("data", (d) => (text += d));
          p.stderr.on("data", (d) => (text += d));
          p.on("close", (code) => done({ code, text }));
        });
        process.stdout.write(out.text);
        if (out.code) bad++;
      }
    };
    await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, worker));
    console.log(bad ? `${bad} of ${lessons.length} lessons have a check that judges wrongly` : `all ${lessons.length} lessons refuse wrong work`);
    process.exit(bad ? 1 : 0);
  }
}
