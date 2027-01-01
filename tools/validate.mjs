// Validates every lesson and the concept glossary against the published schemas,
// then checks what a schema cannot: unique ids, known prerequisites and concepts,
// every concept introduced exactly once, and no prerequisite cycles.
import { LIMIT, commandsUsed } from "./commands-used.mjs";
import { PLACES } from "./roughly.mjs";
import fs from "node:fs";
import path from "node:path";
import { withTasks } from "../presenter/lib/lessons.mjs";
import Ajv2020 from "ajv/dist/2020.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));

const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
const lessonSchema = ajv.compile(read("schema/lesson.schema.json"));
const conceptSchema = ajv.compile(read("schema/concepts.schema.json"));

const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);

const concepts = read("content/concepts.json");
if (!conceptSchema(concepts)) {
  for (const e of conceptSchema.errors) fail("content/concepts.json", `${e.instancePath} ${e.message}`);
}
const conceptIds = new Set();
for (const c of concepts.concepts ?? []) {
  if (conceptIds.has(c.id)) fail("content/concepts.json", `duplicate concept ${c.id}`);
  conceptIds.add(c.id);
}

const files = fs.readdirSync(path.join(root, "content/lessons")).filter((f) => f.endsWith(".json")).sort();
const lessons = [];
for (const f of files) {
  const where = `content/lessons/${f}`;
  const lesson = read(where);
  if (!lessonSchema(lesson)) {
    for (const e of lessonSchema.errors) fail(where, `${e.instancePath || "/"} ${e.message} ${JSON.stringify(e.params)}`);
    continue;
  }
  withTasks(lesson);
  const prefix = String(lesson.number).padStart(2, "0") + "-";
  if (!f.startsWith(prefix)) fail(where, `file name should start with ${prefix}`);
  const stepIds = new Set();
  for (const s of lesson.steps) {
    if (stepIds.has(s.id)) fail(where, `duplicate step id ${s.id}`);
    stepIds.add(s.id);
  }
  lessons.push({ where, lesson });
}

// An empty sketch has no freedom left to count, so a check on `dof` alone passes with nothing drawn
// (after Ctrl+Z, say). Such a check must also ask for something to be there.
const someOf = (v) => (v?.min ?? v?.equals ?? 0) > 0;
const passesEmpty = (c) => {
  if (c.all) return c.all.some(passesEmpty) && !c.all.some((x) => x.kind === "sketch" && !passesEmpty(x));
  if (c.any) return c.any.some(passesEmpty);
  return c.kind === "sketch" && c.dof !== undefined && !["lines", "circles", "arcs", "profiles", "dimensions"].some((k) => someOf(c[k])) && !c.constraints && !c.sizes && !c.points && !c.radii && !c.texts;
};
for (const { where, lesson } of lessons) {
  for (const s of lesson.steps) if (s.check && passesEmpty(s.check)) fail(where, `step ${s.id}: its check passes on an empty sketch; add lines, circles or profiles`);
}

// A sketch opens with about 65 by 38 mm in reach on a small laptop. A drawing that goes further needs a hint
// that says how to get there: zoom out, or type the sizes. Lesson 3 draws at any size.
const spotsIn = (v) => (!Array.isArray(v) ? [] : v.length === 2 && v.every((n) => typeof n === "number") ? [v] : v.flatMap(spotsIn));
for (const { where, lesson } of lessons) {
  for (const s of lesson.steps) {
    if (!s.task || lesson.number === 3) continue;
    const spots = (s.demo ?? []).filter((a) => a.command?.startsWith("sketch.")).flatMap((a) => Object.entries(a.params ?? {}).filter(([k]) => PLACES.test(k)).flatMap(([, v]) => spotsIn(v)));
    if (!spots.some(([x, y]) => Math.abs(x) > 65 || Math.abs(y) > 38)) continue;
    if (!/wheel|zoom|press Tab/i.test([s.task, ...(s.hints ?? [])].join(" "))) fail(where, `step ${s.id}: the drawing is larger than the first view; add a hint to zoom out or to type the sizes`);
  }
}

// Lessons 1 to 10 are for someone who has never seen CAD: a title of at most four words, at most two short sentences,
// and a picture. The first and the last step show the finished lesson's picture instead.
const words = (t) => t.split(/\s+/).length;
const sentences = (t) => t.split(/[.?!](?:\s|$)/).filter(Boolean).length;
for (const { where, lesson } of lessons.filter((l) => l.lesson.number <= 10)) {
  for (const [i, s] of lesson.steps.entries()) {
    // A step with several things to do lists them, one on a line; every page it can be told on follows the same rules.
    for (const told of [s, s.touchpad, s.on_axes, s.on_cube].filter((t) => t?.do)) {
      for (const line of told.do) if (words(line.text) > 14) fail(where, `step ${s.id}: a line has more than 14 words: ${line.text}`);
    }
    if (s.goal && words(s.goal) > 20) fail(where, `step ${s.id}: the goal has more than 20 words`);
    for (const text of [s, s.touchpad, s.on_axes, s.on_cube].filter((t) => t && !t.do && t.task).map((t) => t.task)) {
      if (words(text) > 25 || sentences(text) > 2) fail(where, `step ${s.id}: at most 2 sentences and 25 words: ${text}`);
    }
    const text = s.task ?? s.short;
    if (!text) { fail(where, `step ${s.id}: needs a task or a short text`); continue; }
    if (words(s.title) > 4) fail(where, `step ${s.id}: the title has more than 4 words`);
    if (!s.do && (words(text) > 25 || sentences(text) > 2)) fail(where, `step ${s.id}: at most 2 sentences and 25 words (it has ${words(text)} words)`);
    if (!s.picture && i !== 0 && i !== lesson.steps.length - 1) fail(where, `step ${s.id}: needs a picture`);
    if (s.picture && !fs.existsSync(path.join(root, "plugin/learn/pictures/steps", lesson.id, `${s.id}.png`))) fail(where, `step ${s.id}: no picture yet; run tools/step-pictures.mjs ${lesson.id}/${s.id}`);
    else if (s.picture?.file && !fs.readFileSync(path.join(root, s.picture.file)).equals(fs.readFileSync(path.join(root, "plugin/learn/pictures/steps", lesson.id, `${s.id}.png`)))) fail(where, `step ${s.id}: its picture isn't ${s.picture.file}; run tools/step-pictures.mjs ${lesson.id}/${s.id}`);
  }
}

// The plugin may run only the commands its manifest lists, and a host takes a limited number of them.
const allowed = JSON.parse(fs.readFileSync(path.join(root, "plugin", "learn", "plugin.json"), "utf8")).runtime.commands;
const unlisted = [...commandsUsed(lessons.map((l) => l.lesson))].filter((c) => !allowed.includes(c));
if (unlisted.length) fail("plugin/learn/plugin.json", `runtime.commands must list ${unlisted.join(", ")}`);
if (allowed.length > LIMIT) fail("plugin/learn/plugin.json", `runtime.commands has ${allowed.length} items; a host takes at most ${LIMIT}`);

// A demo may lean only on what the learner's own work has too. A step's id changes after Undo and its name may be
// anything, so a demo names an earlier step by its place in History, {"$feature": 4}: see session.mjs.
const byIdOrName = (x, key = "") => {
  if (Array.isArray(x)) return x.flatMap((y) => byIdOrName(y, key));
  if (x !== null && typeof x === "object") return Object.entries(x).flatMap(([k, y]) => [...(/^suppress:\d/.test(k) ? [k] : []), ...byIdOrName(y, k)]);
  const step = /^((path_)?sketch|features?)$/.test(key) || (key === "plane" && !/^(XY|XZ|YZ)$/.test(x));
  return step && ["number", "string"].includes(typeof x) ? [`${key} ${JSON.stringify(x)}`] : [];
};
for (const { where, lesson } of lessons) {
  for (const s of lesson.steps ?? []) {
    for (const bad of (s.demo ?? []).flatMap((a) => byIdOrName(a.params ?? {}))) fail(where, `step ${s.id}: the demo names a History step by id or name (${bad}); use {"$feature": place}`);
  }
}

// The number of a face differs between versions of SolidCraft, so a demo gives the point and "index": "$face".
const numbered = (x) => (x !== null && typeof x === "object" ? [...(x.face && typeof x.index === "number" ? [x.index] : []), ...Object.values(x).flatMap(numbered)] : []);
for (const { where, lesson } of lessons) {
  const actions = [...(lesson.setup?.actions ?? []).map((a) => ["setup", a]), ...(lesson.steps ?? []).flatMap((s) => (s.demo ?? []).map((a) => [`step ${s.id}`, a]))];
  for (const [at, a] of actions) for (const n of numbered(a.params)) fail(where, `${at}: the demo names a face by its number (${n}); use "index": "$face"`);
}

const byId = new Map();
const numbers = new Set();
for (const { where, lesson } of lessons) {
  if (byId.has(lesson.id)) fail(where, `duplicate lesson id ${lesson.id}`);
  if (numbers.has(lesson.number)) fail(where, `duplicate lesson number ${lesson.number}`);
  byId.set(lesson.id, lesson);
  numbers.add(lesson.number);
}

const introducedAt = new Map();
for (const { where, lesson } of lessons) {
  for (const p of lesson.prerequisites) {
    const pre = byId.get(p);
    if (!pre) fail(where, `unknown prerequisite ${p}`);
    else if (pre.number >= lesson.number) fail(where, `prerequisite ${p} comes later in the curriculum`);
  }
  for (const s of lesson.steps) {
    for (const c of s.introduces ?? []) {
      if (!conceptIds.has(c)) fail(where, `step ${s.id} introduces unknown concept ${c}`);
      if (introducedAt.has(c)) fail(where, `concept ${c} already introduced in ${introducedAt.get(c)}`);
      else introducedAt.set(c, `${lesson.id}/${s.id}`);
    }
  }
}
for (const c of conceptIds) {
  if (!introducedAt.has(c)) fail("content/concepts.json", `concept ${c} is never introduced by any step`);
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`✓ ${lessons.length} lessons, ${conceptIds.size} concepts valid`);
