// What the lessons, their checks and the plugin use of SolidCraft, and what two versions do differently there.
// Nothing here runs SolidCraft or reads a file: tools/new-version.mjs does, and docs/new-version.md explains the use.
//
// A finding: { level: "sure" | "possible", kind, command, say, at: [place], proof }
//   place   "lesson-id/step-id", "lesson-id/setup", "plugin" (the panel itself, so every lesson), "next" (the panel in
//           our own build only, which no released SolidCraft runs) or "tools" (our own replay and live presenter, which
//           no learner sees)
//   proof   how to find out: "replay" (play the lesson), "plugin" (the plugin's test cases), "next" (the check of our own
//           build's package) or "eyes" (look at the step)
import { createRequire } from "node:module";
import { faceBodies, namesBox, placeRefs, viewRefs } from "../../presenter/lib/session.mjs";

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);
const show = (v) => (v === undefined ? "nothing" : JSON.stringify(v));
const union = (...sets) => [...new Set(sets.flat())];

// ---- 1. What we use --------------------------------------------------------------------------------------

/** Reads the plugin does whatever the step, by the commands in plugin/learn-src/src/lib.rs. `next`: in the next build only. */
export const PLUGIN_READS = [
  { command: "document.inspect", params: { measure: false, bodies: false, timeline: "summary" } },
  { command: "document.inspect", params: { measure: false, bodies: false, timeline: false } },
  { command: "sketch.inspect", params: {} },
  { command: "sketch.cancel", params: {} },
  { command: "sketch.finish", params: {} },
  { command: "view.camera", params: {}, next: true },
  { command: "plugin.undo_own", params: {}, next: true },
  { command: "plugin.own_grants", params: {}, next: true },
  { command: "sketch.delete", params: { entities: ["l1"] }, next: true },
];

/** What presenter/lib/session.mjs reads for every check, in a replay and in the live presenter. */
export const TOOL_READS = [
  { command: "document.inspect", params: { measure: true, timeline: "summary", sketch_counts: true } },
  { command: "document.inspect", params: { measure: false, timeline: false, bodies: false } },
  { command: "document.inspect", params: { measure: true, bodies: true, timeline: false } },
  { command: "sketch.inspect", params: { sketch: 1 } },
  { command: "timeline.inspect", params: { feature: 1 } },
  { command: "parameters.list", params: { filter: "user" } },
  { command: "config.table", params: {} },
  { command: "config.table", params: { reply: "short" } },
  { command: "component.list", params: {} },
  { command: "joint.list", params: {} },
  { command: "inspect.holes", params: {} },
  { command: "assembly.mass_properties", params: {} },
  { command: "drawing.list", params: {} },
  { command: "drawing.inspect", params: {} },
  { command: "drawing.view.inspect", params: { view: { $view: "Front" } } },
  { command: "explode.list", params: {} },
  { command: "sheet.rules", params: {} },
  { command: "inspect.interference", params: {} },
  { command: "file.new", params: {} },
];

/** Every single check in a check, without its `all` and `any`. */
export function parts(check) {
  if (!isObject(check)) return [];
  const inside = ["all", "any"].flatMap((k) => list(check[k]).flatMap(parts));
  return check.kind ? [check, ...inside] : inside;
}

const has = (check, ...keys) => keys.some((k) => check[k] !== undefined && check[k] !== null);

/** What the plugin reads to judge a check: `needs` in plugin/learn-src/src/checks.rs. */
export function readsOf(check) {
  const all = parts(check);
  if (!all.length) return [];
  const of = (...kinds) => all.filter((c) => kinds.includes(c.kind));
  const sketches = of("sketch", "sketch_moved").length > 0;
  const bodies = of("bodies").length > 0 || of("sketch").some((c) => c.touches_part === true);
  const reads = [{ command: "document.inspect", params: { measure: bodies, bodies, timeline: of("feature").length ? "summary" : false, sketch_counts: sketches } }];
  const read = (command, params = {}) => reads.push({ command, params });
  if (sketches) read("sketch.inspect", { sketch: 1 });
  if (of("feature").some((c) => has(c, "inputs", "from", "about"))) read("timeline.inspect", { feature: 1 });
  if (of("parameters").length) read("parameters.list", { filter: "user" });
  if (of("parameters").some((c) => has(c, "config_rows", "config_values", "active_config"))) read("config.table");
  if (of("holes").length) read("inspect.holes");
  if (of("exploded_view").length) read("explode.list");
  if (of("assembly", "exploded_view").length) {
    read("component.list");
    read("joint.list");
  }
  if (of("materials").length) read("assembly.mass_properties");
  if (of("drawing").length) {
    read("drawing.list");
    read("drawing.inspect");
  }
  if (of("drawing").some((c) => c.broken_views)) read("drawing.view.inspect", { view: { $view: "Front" } });
  if (of("interference").length) read("inspect.interference");
  if (of("sheet_rule").length) read("sheet.rules");
  if (of("camera_view", "camera_moved", "saved").length) read("view.camera");
  return reads;
}

const VIEW = { iso: "view.isometric" };
const namesCurve = (x) => (typeof x === "string" ? /^[lca]\d+(\.|$)/.test(x) : x !== null && typeof x === "object" && Object.values(x).some(namesCurve));

/** What a demo's own words need looked up before it can run: a place in History, a view by its label, and so on. */
function lookups({ command, params = {} }) {
  const reads = [];
  if (viewRefs(params).length) reads.push({ command: "drawing.inspect", params: {} });
  if (placeRefs(params, "$feature").length) reads.push({ command: "document.inspect", params: { measure: false, bodies: false, timeline: "summary" } });
  if (placeRefs(params, "$part").length) reads.push({ command: "component.list", params: {} });
  if (namesBox(params)) reads.push({ command: "document.inspect", params: { measure: true, bodies: true, timeline: false } });
  for (const body of faceBodies(params)) reads.push({ command: "model.faces", params: { body } });
  if (command.startsWith("sketch.") && namesCurve(params)) reads.push({ command: "sketch.inspect", params: {} });
  return reads;
}

const COMMAND_ID = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;

/** The commands a step's words, pictures and ticks name, without running them. A tool may be the start of several ids. */
function namedIn(step) {
  const ids = new Set();
  const add = (v) => {
    const id = typeof v === "string" ? v.replace(/^(dropdown|toolbar):/, "") : "";
    if (COMMAND_ID.test(id)) ids.add(id);
  };
  const walk = (x) => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!isObject(x)) return undefined;
    for (const key of ["button", "open", "then", "tool"]) add(x[key]);
    list(x.points_at).forEach(add);
    list(x.menu).flat(2).forEach(add); // a click, or a list of clicks: [button, across, down]
    for (const [key, v] of Object.entries(x)) if (key !== "demo" && key !== "check") walk(v);
    return undefined;
  };
  walk(step);
  return ids;
}

/** A lesson's steps, its setup first, each with its place. */
function placesIn(lesson) {
  const setup = lesson.setup?.actions?.length ? [{ at: `${lesson.id}/setup`, step: { demo: lesson.setup.actions } }] : [];
  return [...setup, ...lesson.steps.map((step) => ({ at: `${lesson.id}/${step.id}`, step }))];
}

/**
 * Everything the lessons, their checks and the plugin use, by command:
 * { commands: { id: { calls: [{ params, by: ["demo" | "check" | "lookup" | "plugin" | "tools"], at: [place] }], named?: [place], next? } } }
 * `next`: only our own build's plugin calls it.
 */
export function usedIn(lessons) {
  const commands = new Map();
  const entry = (id) => {
    if (!commands.has(id)) commands.set(id, { calls: new Map(), named: new Set() });
    return commands.get(id);
  };
  const call = (id, params, by, at) => {
    const { calls } = entry(id);
    const key = JSON.stringify(params);
    if (!calls.has(key)) calls.set(key, { params, by: new Set(), at: new Set() });
    calls.get(key).by.add(by);
    calls.get(key).at.add(at);
  };
  for (const lesson of lessons) {
    for (const { at, step } of placesIn(lesson)) {
      for (const action of step.demo ?? []) {
        if (action.view) call(VIEW[action.view] ?? `view.${action.view}`, {}, "demo", at);
        if (!action.command) continue;
        call(action.command, action.params ?? {}, "demo", at);
        for (const r of lookups(action)) call(r.command, r.params, "lookup", at);
      }
      for (const r of readsOf(step.check)) call(r.command, r.params, "check", at);
      for (const id of namedIn(step)) entry(id).named.add(at);
    }
  }
  for (const r of PLUGIN_READS) call(r.command, r.params, "plugin", r.next ? "next" : "plugin");
  for (const r of TOOL_READS) call(r.command, r.params, "tools", "tools");
  const next = new Set(PLUGIN_READS.filter((r) => r.next).map((r) => r.command));
  const out = {};
  for (const [id, { calls, named }] of [...commands].sort(([a], [b]) => (a < b ? -1 : 1))) {
    out[id] = { calls: [...calls.values()].map((c) => ({ params: c.params, by: [...c.by], at: [...c.at] })) };
    if (named.size) out[id].named = [...named];
    if (next.has(id)) out[id].next = true;
  }
  return { commands: out };
}

/** Per parameter of a command, each value it is given and where: { name: [{ value, at }] }. */
export function valuesOf(calls) {
  const names = {};
  for (const { params, at } of calls) {
    for (const [name, value] of Object.entries(params)) {
      const seen = (names[name] ??= []);
      const same = seen.find((s) => JSON.stringify(s.value) === JSON.stringify(value));
      if (same) same.at = union(same.at, at);
      else seen.push({ value, at });
    }
  }
  return names;
}

/** content/commands-used.json: one line per call, so a change in a lesson is a change in a few lines. */
export function usedFile(used) {
  const lines = ["{", `  "about": "Every SolidCraft command the lessons, their checks and the plugin use. Made by: node tools/new-version.mjs --used",`, `  "commands": {`];
  const ids = Object.keys(used.commands);
  ids.forEach((id, i) => {
    const { calls, named, next } = used.commands[id];
    const names = Object.fromEntries(Object.entries(valuesOf(calls)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, v.length]));
    lines.push(`    ${JSON.stringify(id)}: {`);
    if (next) lines.push(`      "next": true,`);
    lines.push(`      "values_per_parameter": ${JSON.stringify(names)},`);
    if (named) lines.push(`      "named": ${JSON.stringify(named)},`);
    lines.push(`      "calls": [${calls.length ? "" : "]"}`);
    calls.forEach((c, j) => lines.push(`        ${JSON.stringify(c)}${j < calls.length - 1 ? "," : ""}`));
    if (calls.length) lines.push("      ]");
    lines.push(`    }${i < ids.length - 1 ? "," : ""}`);
  });
  lines.push("  }", "}");
  return `${lines.join("\n")}\n`;
}

/** Commands a source file runs that `used` doesn't have: the tables above then lack a read. */
export function unlisted(source, used, known) {
  const named = new Set([...source.matchAll(/(?:\b(?:run|execute)\(\s*|\bcommand: )"([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)"/g)].map((m) => m[1]));
  return [...named].filter((id) => known.has(id) && !used.commands[id]).sort();
}

/** What a step says to the learner, by place. */
export function textsOf(lessons) {
  const texts = new Map();
  for (const lesson of lessons) {
    for (const step of lesson.steps) {
      const said = [];
      const walk = (x, key) => {
        if (typeof x === "string") {
          if (["title", "narration", "short", "task", "goal", "slow", "text", "hints", "say", "size_say", "same_say"].includes(key)) said.push(x);
        } else if (Array.isArray(x)) x.forEach((y) => walk(y, key));
        else if (isObject(x)) for (const [k, v] of Object.entries(x)) if (!["demo", "picture"].includes(k)) walk(v, k);
      };
      walk(step, "");
      texts.set(`${lesson.id}/${step.id}`, said.join("\n"));
    }
  }
  return texts;
}

// ---- 2. A version's command descriptions -------------------------------------------------------------------

/** The schema a `$ref` stands for. */
function deref(schema, root) {
  let s = schema;
  for (let i = 0; i < 10 && isObject(s) && typeof s.$ref === "string"; i++) {
    if (!s.$ref.startsWith("#")) return {};
    s = s.$ref.split("/").slice(1).reduce((o, k) => o?.[decodeURIComponent(k).replaceAll("~1", "/").replaceAll("~0", "~")], root);
  }
  return isObject(s) ? s : {};
}

/** A schema and every alternative and part in it, each without its $ref. */
function branches(schema, root, depth = 0) {
  if (depth > 8) return [];
  const s = deref(schema, root);
  return [s, ...["allOf", "anyOf", "oneOf"].flatMap((k) => list(s[k]).flatMap((x) => branches(x, root, depth + 1)))];
}

const typesOf = (schema, root) => union(branches(schema, root).flatMap((s) => (s.type === undefined ? [] : [s.type].flat()))).sort();
const choicesOf = (schema, root) => union(branches(schema, root).flatMap((s) => [...list(s.enum), ...("const" in s ? [s.const] : [])]));

// A number keeps its unit: 5 mm that became 5 cm is another default.
const LITERAL = String.raw`"[^"]*"|-?\d+(?:\.\d+)?(?:\s?(?:mm|cm|m|in|deg|degrees|°|%))?|true|false|[A-Za-z_]\w*`;
const DEFAULTS = [
  new RegExp(String.raw`\bdefaults?(?: to|:| is)?\s+\x60?(${LITERAL})\x60?\s*(?=[.,;:)]|$)`, "i"),
  new RegExp(String.raw`\x60?(${LITERAL})\x60?\s*\((?:the )?default\b`, "i"),
  /\((-?\d+(?:\.\d+)?|true|false)\)\.?\s*$/,
];

/** The default a description names in words: "Default: false.", "true (default)", "Segments around the profile (16)." */
export function saidDefault(text) {
  for (const pattern of DEFAULTS) {
    const m = String(text ?? "").match(pattern);
    if (!m) continue;
    if (/^(true|false)$/i.test(m[1])) return m[1].toLowerCase() === "true";
    try {
      return JSON.parse(m[1]);
    } catch {
      return m[1];
    }
  }
  return undefined;
}

/** The default as said, in whole words where it is no plain value: "every body the feature touches". */
function defaultIn(text) {
  const value = saidDefault(text);
  if (value !== undefined) return value;
  return String(text ?? "").match(/\bdefault:\s+([\s\S]+?)\s*(?:[.;](?:\s|$)|$)/i)?.[1].replace(/\s+/g, " ");
}

/** Splits at a character that isn't inside brackets or quotes. */
function splitOutside(text, at) {
  const out = [""];
  let depth = 0;
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    if (!quoted && "([{".includes(c)) depth++;
    if (!quoted && ")]}".includes(c)) depth = Math.max(0, depth - 1);
    if (!quoted && depth === 0 && at.includes(c)) out.push("");
    else out[out.length - 1] += c;
  }
  return out;
}

/**
 * The parameters a command's one-line documentation names, for a command without a schema:
 * "sketch?: id or name (default active); operation: new|join|cut → the feature". Only a guess: it is prose.
 */
export function proseParams(text) {
  const params = new Map();
  const before = String(text ?? "").split("→")[0];
  for (const group of splitOutside(before, ";\n")) {
    let waiting = []; // "length, width, height: expr" says it once for all three
    for (const piece of splitOutside(group, ",")) {
      const m = piece.match(/^\s*(?:or\s+|and\s+)?([a-z_][a-z0-9_]*)(\?)?\s*(?::([\s\S]*))?$/);
      if (!m) {
        waiting = [];
        continue;
      }
      waiting.push({ name: m[1], required: !m[2] });
      if (!m[2] && m[3] === undefined) continue;
      const said = m[3] ?? "";
      const choices = said.replace(/\([^)]*\)/g, "").split(".")[0].trim();
      for (const { name, required } of waiting) {
        params.set(name, {
          required,
          types: [],
          choices: /^"?[\w-]+"?(\s*\|\s*"?[\w-]+"?)+$/.test(choices) ? choices.split("|").map((c) => c.trim().replaceAll('"', "")) : [],
          default: saidDefault(said),
        });
      }
      waiting = [];
    }
  }
  return params;
}

/** The parameters a JSON Schema names. A key is required only when every form of the call needs it. */
function schemaParams(input) {
  const params = new Map();
  const required = new Set();
  const fixed = (schema, depth = 0) => {
    const s = deref(schema, input);
    list(s.required).forEach((k) => required.add(k));
    if (depth < 8) list(s.allOf).forEach((x) => fixed(x, depth + 1));
  };
  fixed(input);
  // A call with several forms says the same name in each, with other choices.
  const forms = new Map();
  for (const s of branches(input, input)) {
    for (const [name, p] of Object.entries(s.properties ?? {})) forms.set(name, [...(forms.get(name) ?? []), p]);
  }
  for (const [name, all] of forms) {
    const parts = all.flatMap((p) => [...(isObject(p) ? [p] : []), ...branches(p, input)]);
    const given = parts.find((x) => "default" in x)?.default;
    const said = parts.map((x) => defaultIn(x.description)).find((d) => d !== undefined);
    params.set(name, {
      required: required.has(name),
      types: union(all.flatMap((p) => typesOf(p, input))).sort(),
      choices: union(all.flatMap((p) => choicesOf(p, input))),
      default: given ?? said,
    });
  }
  return params;
}

/** SolidCraft names neither read or edit nor a permission group in its command list. A version that does is believed. */
function effectOf(c) {
  if (["read", "edit"].includes(c.effect)) return { value: c.effect, sure: true };
  if (typeof c.read_only === "boolean") return { value: c.read_only ? "read" : "edit", sure: true };
  return { value: /\bread[- ]only\b/i.test(c.params ?? "") ? "read" : null, sure: false };
}

/**
 * The commands of one version by id, from `solidcraft-cli commands --schemas`: an array of
 * { id, label, ribbon?, planned?, params (prose), input, output }. input and output are JSON Schemas, or null.
 */
export function readDescriptions(commands, groups = null) {
  const out = new Map();
  for (const c of commands) {
    const typed = isObject(c.input);
    out.set(c.id, {
      id: c.id,
      label: c.label ?? "",
      ribbon: Array.isArray(c.ribbon) ? c.ribbon : null,
      planned: c.planned ?? null,
      typed,
      params: typed ? schemaParams(c.input) : proseParams(c.params),
      // Only a schema that says so refuses a name it doesn't list. For prose we never know.
      closed: typed && branches(c.input, c.input).some((s) => s.additionalProperties === false || s.unevaluatedProperties === false),
      prose: c.params ?? "",
      input: typed ? c.input : null,
      output: isObject(c.output) ? c.output : null,
      effect: effectOf(c),
      group: c.command_group ?? c.permission_group ?? (groups ? groupOf(c.id, groups) : undefined),
    });
  }
  return out;
}

/**
 * The permission groups, from the table in SolidCraft's docs/plugin-runtime.md:
 * | `file` | `file.*`, `sketch.insert_*` when given a file `path`, and `canvas.insert` |
 */
export function groupsFromDoc(markdown) {
  const groups = [];
  let inTable = false;
  for (const line of String(markdown).split("\n")) {
    const cells = line.trim().startsWith("|") ? line.trim().slice(1, -1).split("|").map((c) => c.trim()) : null;
    if (!cells) {
      inTable = false;
      continue;
    }
    if (cells[0] === "Group" && cells[1] === "Commands") inTable = true;
    const name = cells[0].match(/^`([a-z_]+)`$/)?.[1];
    if (!inTable || !name) continue;
    const ids = [...cells[1].matchAll(/`([a-z][a-z0-9_.]*\*?)`/g)].map((m) => m[1]).filter((id) => id.includes("."));
    groups.push({ name, ids });
  }
  return groups.length ? groups : null;
}

export function groupOf(id, groups) {
  return groups.find((g) => g.ids.some((p) => (p.endsWith("*") ? id.startsWith(p.slice(0, -1)) : id === p)))?.name ?? null;
}

// ---- 3. Two versions' commands -----------------------------------------------------------------------------

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const words = (name) => name.split(/[._\s-]+/).filter(Boolean);

/** How alike two names are, 0 to 1: by their letters, or by the words they share. */
export function alike(a, b) {
  const letters = 1 - editDistance(a, b) / Math.max(a.length, b.length, 1);
  const [wa, wb] = [words(a), words(b)];
  const shared = wa.filter((w) => wb.includes(w)).length / Math.max(wa.length, wb.length, 1);
  return Math.max(letters, shared);
}

/** The most alike of the candidates, or null when none is close. `bonus(candidate)` adds what else speaks for one. */
export function closest(name, candidates, bonus = () => 0) {
  let best = null;
  for (const c of candidates) {
    const score = alike(name, c) + bonus(c);
    if (score >= 0.5 && (!best || score > best.score)) best = { name: c, score };
  }
  return best?.name ?? null;
}

/** A demo's parameters as they are sent: a number for a place in History, an id for a view's label. */
export function filled(x) {
  if (Array.isArray(x)) return x.map(filled);
  if (!isObject(x)) return x;
  const keys = Object.keys(x);
  if (keys.length === 1 && (keys[0] === "$feature" || keys[0] === "$part")) return typeof x[keys[0]] === "string" ? "1" : 1;
  if (keys.length === 1 && keys[0] === "$view") return "aaaaaaaaaaaaa";
  if (typeof x.$box === "string") return 1;
  return Object.fromEntries(keys.map((k) => [k.replace(/:\$(feature|part):/, ":"), k === "index" && x[k] === "$face" ? 1 : filled(x[k])]));
}

const validators = new WeakMap();
// Loaded when first needed, so writing commands-used.json works without npm ci.
let Ajv2020 = null;

/** What a schema refuses in a call: [] when it takes it, null when that can't be told. */
export function refusals(described, params) {
  if (!described?.input) return null;
  if (!validators.has(described)) {
    Ajv2020 ??= createRequire(import.meta.url)("ajv/dist/2020.js").default;
    let validate = null;
    // The name of a draft Ajv2020 doesn't know would refuse the whole schema.
    const { $schema, ...input } = described.input;
    try {
      validate = new Ajv2020({ strict: false, allErrors: true, validateFormats: false, logger: false }).compile(input);
    } catch {
      described.unreadable = true; // it says nothing about our calls, and the report tells
    }
    validators.set(described, validate);
  }
  const validate = validators.get(described);
  if (!validate) return null;
  if (validate(filled(params))) return [];
  return (validate.errors ?? []).map((e) => ({ param: e.instancePath.split("/")[1] ?? null, path: e.instancePath, keyword: e.keyword, message: e.message ?? "" }));
}

/** Puts findings that say the same into one, with all their places. */
class Findings {
  constructor() {
    this.byKey = new Map();
  }

  add({ at, ...finding }) {
    const key = `${finding.level}|${finding.command}|${finding.say}`;
    const known = this.byKey.get(key);
    if (known) known.at = union(known.at, at);
    else this.byKey.set(key, { ...finding, at: union(at) });
  }

  get list() {
    return [...this.byKey.values()];
  }
}

/** Whether only our own build's plugin calls it: no demo does, and the released panel never asks. */
const onlyNext = (use) => use.next === true && !use.calls.some((c) => c.by.some((b) => ["demo", "lookup", "tools"].includes(b)));

const placesOf = (use) => union(...use.calls.map((c) => c.at), use.named ?? []);

/** The one value two versions differ by, worded for a report. */
function refusalText(name, value, before, after) {
  const gone = [value].flat().filter((v) => before.choices.includes(v) && !after.choices.includes(v));
  if (gone.length && after.choices.length) {
    const near = closest(String(gone[0]), after.choices.filter((c) => !before.choices.includes(c)).map(String));
    return { kind: "choice-gone", say: `the choice ${show(gone[0])} of "${name}" is gone${near ? `; closest now: "${near}"` : ""}` };
  }
  const [was, is] = [before.types.join(" or "), after.types.join(" or ")];
  if (was && is && was !== is) return { kind: "type-changed", say: `"${name}" now takes ${is}, not ${was}; we give ${show(value)}` };
  return { kind: "value-refused", say: `"${name}" no longer takes ${show(value)}` };
}

/** Our own build isn't replayed either: its package has a check of its own. */
const proofOf = (at) => (at.every((p) => p === "next") ? "next" : at.every((p) => p === "plugin" || p === "next") ? "plugin" : "replay");

function compareCall(id, call, before, after, found) {
  const { params, at } = call;
  const level = before.typed && after.typed ? "sure" : "possible";
  const guess = level === "sure" ? "" : ", by its description";
  const proof = proofOf(at);
  const told = new Set();
  const gone = Object.keys(params).filter((n) => before.params.has(n) && !after.params.has(n));
  const added = [...after.params.keys()].filter((n) => !before.params.has(n));
  const replacements = new Set();
  for (const name of gone) {
    told.add(name);
    // Prose may just say it in other words. A word that is still there isn't gone.
    if (level !== "sure" && new RegExp(`\\b${name}\\b`).test(after.prose)) continue;
    const near = closest(name, added);
    if (near) replacements.add(near);
    found.add({ level: after.closed || !after.typed ? level : "possible", kind: "parameter-gone", command: id, param: name, at, proof, say: `the parameter "${name}" is gone${guess}${near ? `; closest now: "${near}"` : ""}` });
  }
  for (const [name, p] of after.params) {
    if (p.required && !(name in params) && !before.params.get(name)?.required) {
      told.add(name);
      if (!replacements.has(name)) found.add({ level, kind: "parameter-required", command: id, param: name, at, proof, say: `"${name}" is now required${guess}, and we don't give it` });
    }
    const was = before.params.get(name);
    if (level === "sure" && was && !(name in params) && was.default !== undefined && p.default === undefined) {
      found.add({ level: "possible", kind: "default-changed", command: id, param: name, at, proof, say: `the default of "${name}" was ${show(was.default)}; now none is said, and we don't name it` });
    } else if (was && !(name in params) && was.default !== undefined && p.default !== undefined && JSON.stringify(was.default) !== JSON.stringify(p.default)) {
      found.add({ level: "possible", kind: "default-changed", command: id, param: name, at, proof, say: `the default of "${name}" is now ${show(p.default)}, not ${show(was.default)}, and we don't name it` });
    }
  }
  for (const [name, value] of Object.entries(params)) {
    if (told.has(name) || level === "sure") continue;
    const [was, is] = [before.params.get(name), after.params.get(name)];
    if (typeof value === "string" && was?.choices.includes(value) && is?.choices.length && !is.choices.includes(value)) {
      told.add(name);
      found.add({ level, kind: "choice-gone", command: id, param: name, at, proof, say: `${refusalText(name, value, was, is).say}${guess}` });
    }
  }
  if (!after.typed) return;
  // Last, the whole call against the schemas. Only what the new one refuses and the old one didn't is a change.
  const known = before.typed ? refusals(before, params) : [];
  if (known === null) return; // unreadable, which the report tells
  if (known.length) before.refuses = `${known[0].path || "the call"} ${known[0].message}`;
  const same = (r) => known.some((k) => k.path === r.path && k.keyword === r.keyword);
  const refused = (refusals(after, params) ?? []).filter((r) => !same(r));
  const names = union(refused.map((r) => r.param).filter((n) => n !== null));
  for (const name of names.filter((n) => !told.has(n))) {
    const [was, is] = [before.params.get(name), after.params.get(name)];
    const text = was && is ? refusalText(name, params[name], was, is) : { kind: "value-refused", say: `"${name}" no longer takes ${show(params[name])}` };
    found.add({ level, command: id, param: name, at, proof, ...text, say: `${text.say}${guess}` });
  }
  // Refused as a whole, by a rule about which parameters go together, and nothing above explains it.
  if (refused.length && !names.length && !told.size) found.add({ level, kind: "call-refused", command: id, at, proof, say: `the parameters ${Object.keys(params).map((n) => `"${n}"`).join(", ") || "we give (none)"} no longer go together${guess}: ${refused[0].message}` });
}

// Also in the plural: "chamfers".
const mentions = (text, name) => new RegExp(`(^|[^\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(e?s)?($|[^\\w])`).test(text);

/** Where the button is, and what it says: a lesson that sends someone there is wrong without any command failing. */
function compareRibbon(id, use, before, after, texts, found) {
  if (!before.ribbon?.length || !after.ribbon) return; // the report tells when a version names no buttons at all
  const steps = union(use.named ?? [], ...use.calls.filter((c) => c.by.includes("demo")).map((c) => c.at));
  const saying = (word) => steps.filter((at) => mentions(texts.get(at) ?? "", word));
  if (!after.ribbon.length) {
    const at = union(use.named ?? [], before.ribbon.flatMap((p) => saying(p.label)));
    if (at.length) found.add({ level: "sure", kind: "button-gone", command: id, at, proof: "eyes", say: `its button "${before.ribbon[0].label}" is no longer in the ribbon` });
    return;
  }
  const labels = new Set(after.ribbon.map((p) => p.label));
  for (const label of union(before.ribbon.map((p) => p.label)).filter((l) => !labels.has(l))) {
    const at = saying(label);
    if (at.length) found.add({ level: "sure", kind: "button-renamed", command: id, at, proof: "eyes", say: `its button now says "${after.ribbon[0].label}", and the text still says "${label}"` });
  }
  // "Sketch" in "New Sketch" isn't the Sketch group: the text has to speak of the place.
  const sending = (place) => {
    const name = place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const said = new RegExp(`(^|[^\\w])(${name} (tab|group|menu)|([Oo]pen|[Uu]nder|[Ii]n) (the )?${name})($|[^\\w])`);
    return steps.filter((at) => said.test(texts.get(at) ?? ""));
  };
  for (const key of ["tab", "group"]) {
    const now = new Set(after.ribbon.map((p) => p[key]));
    for (const place of union(before.ribbon.map((p) => p[key])).filter((p) => p && !now.has(p))) {
      const at = sending(place);
      const other = (use.named ?? []).filter((p) => !at.includes(p));
      const say = `its button moved from the ${place} ${key} to ${[...now].join(", ")}`;
      if (at.length) found.add({ level: "sure", kind: "button-moved", command: id, at, proof: "eyes", say: `${say}, and the text names ${place}` });
      if (other.length) found.add({ level: "possible", kind: "button-moved", command: id, at: other, proof: "eyes", say });
    }
  }
  if (before.ribbon.some((p) => !p.in_menu) && after.ribbon.every((p) => p.in_menu) && use.named?.length) {
    found.add({ level: "possible", kind: "button-moved", command: id, at: use.named, proof: "eyes", say: `its button is now in the menu of the ${after.ribbon[0].group} group` });
  }
}

/** The commands a read entry of the plugin may run, from `const READS` in plugin/learn-src/src/lib.rs. */
export function listenerReads(rust) {
  const m = String(rust).match(/const READS: \[&str; \d+\] =\s*\[([^\]]*)\]/);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : null;
}

/**
 * What changed for the commands we use.
 * before, after: from readDescriptions. listener: listenerReads. granted: the permission groups our manifest asks for.
 * manifest: the commands it lists. SolidCraft refuses the whole package when it lacks one of them.
 * Returns { findings, remarks, unknown }; a remark is worth knowing and breaks nothing, and unknown is what neither
 * version has a description of, so nothing was compared.
 */
export function compareCommands(used, before, after, { texts = new Map(), listener = [], granted = [], manifest = [] } = {}) {
  const found = new Findings();
  const remarks = [];
  const unknown = [];
  const added = [...after.keys()].filter((id) => !before.has(id));
  const refusedPackage = (id) => found.add({ level: "sure", kind: "package-refused", command: id, at: ["plugin"], proof: "plugin", say: "our manifest lists it, so this version refuses the whole package until runtime.commands is changed" });
  for (const id of manifest) if (!used.commands[id] && before.has(id) && !after.has(id)) refusedPackage(id);
  for (const [id, use] of Object.entries(used.commands)) {
    const was = before.get(id);
    const is = after.get(id);
    if (!was) {
      // A command that runs, or else the start of several ids (sketch.rectangle), or a button that is no command.
      const begins = (side) => [...side.keys()].some((k) => k.startsWith(id));
      if (use.calls.length || !begins(before)) {
        const lessons = placesOf(use).filter((at) => at.includes("/"));
        if (is) remarks.push(`${id} is new in this version`);
        else if (onlyNext(use)) remarks.push(`${id} is in neither version; only our own build's plugin calls it`);
        else unknown.push(`${id} is in neither version${use.calls.length ? "" : " and only named"}${lessons.length ? ` (${some(lessons, 3)})` : ""}`);
      } else if (!begins(after)) {
        found.add({ level: "sure", kind: "command-gone", command: id, at: placesOf(use), proof: "eyes", say: "no command starts with this name any more, so its steps are never ticked" });
      }
      continue;
    }
    if (!is || (is.planned && !was.planned)) {
      const sameParams = (c) => {
        const names = [...was.params.keys()];
        return names.length ? (0.3 * names.filter((n) => after.get(c).params.has(n)).length) / names.length : 0;
      };
      const near = closest(id, added, sameParams);
      const proof = use.calls.length ? proofOf(union(...use.calls.map((c) => c.at))) : "eyes";
      if (!is && manifest.includes(id)) refusedPackage(id);
      found.add({ level: "sure", kind: "command-gone", command: id, at: placesOf(use), proof, say: `${is ? "the command is listed but not built any more" : "the command is gone"}${near ? `; closest now: ${near}` : ""}` });
      continue;
    }
    for (const call of use.calls) compareCall(id, call, was, is, found);
    compareRibbon(id, use, was, is, texts, found);

    const reading = union(...use.calls.filter((c) => c.by.includes("check") || c.by.includes("plugin")).map((c) => c.at)).filter((at) => at !== "tools");
    // The panel's list says the command is a read today, so a version that calls it an edit is enough.
    const wasEdit = was.effect.sure && was.effect.value === "edit";
    if (reading.length && listener.includes(id) && !wasEdit && is.effect.value !== "read" && (is.effect.sure || was.effect.value === "read")) {
      const sure = is.effect.sure;
      found.add({ level: sure ? "sure" : "possible", kind: "read-became-edit", command: id, at: reading, proof: "plugin", say: sure ? "it now counts as an edit, and the panel's own check after a change may only run reads" : "its description no longer says it only reads; if it counts as an edit now, the panel's own check after a change can't run it" });
    }
    if (was.effect.sure && was.effect.value === "edit" && is.effect.value === "read" && reading.length && !listener.includes(id)) {
      remarks.push(`${id} now counts as a read: the panel could check these steps by itself (READS in lib.rs)`);
    }
    // Our own replay needs no permission, and our own build has its own manifest.
    const asked = use.calls.some((c) => c.by.some((b) => b !== "tools")) && !use.next;
    if (was.group !== undefined && is.group !== undefined && was.group !== is.group) {
      if (asked && is.group && !granted.includes(is.group)) {
        found.add({ level: "sure", kind: "group-changed", command: id, at: ["plugin"], proof: "plugin", say: `it now needs the permission group "${is.group}", which our manifest doesn't ask for, so the package is refused` });
      } else remarks.push(`${id} moved from the permission group ${show(was.group)} to ${show(is.group)}`);
    }
  }
  // The released panel never calls those, so no lesson of a learner breaks.
  const findings = found.list.map((f) => (used.commands[f.command] && onlyNext(used.commands[f.command]) ? { ...f, level: "possible", say: `${f.say} (only our own build calls it)` } : f));
  return { findings, remarks, unknown };
}

// ---- 4. Two versions' replies ------------------------------------------------------------------------------

const field = (path, kinds, more = {}) => ({ path, kinds, ...more });
const SKETCH = ["sketch"];
const VIEWS = "drawing.sheets[].views[]";

/**
 * Every place in a reply that presenter/lib/checks.mjs or the plugin's checks look at. The path starts with the name of
 * the reply in a snapshot (session.mjs); [] means each item of a list.
 *   kinds: the checks that read it    keys: only a check that has one of these fields (always: kinds that need none)
 *   ref: a demo that says this looks it up there, too
 *   word: its text is compared, so another text is a change    id: any value will do
 *   rare: only there in some designs, so ours may not show it
 *   described: in no replay, so only the reply's description can tell
 *   plugin: the panel itself reads it, to tell what Undo took back; without it a lesson still works, only less well
 */
export const FIELDS = [
  field("inspect.undo", [], { plugin: true }),
  field("inspect.timeline[].name", [], { plugin: true, id: true }),
  field("inspect.active_sketch", ["sketch", "sketch_open", "sketch_moved"], { id: true, rare: true }),
  field("inspect.path", ["saved"], { id: true, rare: true }),
  field("inspect.marker", ["feature", "bodies"]),
  field("inspect.bodies[].volume_mm3", ["bodies"]),
  field("inspect.bodies[].bbox.min[]", ["bodies", "sketch"], { keys: ["boxes", "thick", "touches_part"], ref: "$box" }),
  field("inspect.bodies[].bbox.max[]", ["bodies", "sketch"], { keys: ["boxes", "thick", "touches_part"], ref: "$box" }),
  field("inspect.bodies[].center_of_mass[]", ["bodies"], { keys: ["center_of_mass"] }),
  field("inspect.sketches[].id", SKETCH, { id: true }),
  field("inspect.timeline[].id", ["feature"], { id: true, ref: "$feature" }),
  field("inspect.timeline[].type", ["feature"], { word: true }),
  field("inspect.timeline[].error", ["feature"], { keys: ["healthy"], id: true, rare: true }),
  field("inspect.timeline[].rolled_back", ["feature"], { keys: ["rolled_back"], rare: true }),
  field("inspect.timeline[].suppressed", ["feature"], { keys: ["suppressed"], rare: true }),
  field("sketches[].id", SKETCH, { id: true }),
  field("sketches[].plane.origin[]", SKETCH),
  field("sketches[].plane.x_dir[]", SKETCH),
  field("sketches[].plane.y_dir[]", SKETCH),
  field("sketches[].dof", SKETCH, { keys: ["dof"] }),
  field("sketches[].fully_constrained", SKETCH, { keys: ["fully_constrained"] }),
  field("sketches[].curves[].id", SKETCH, { word: true }),
  field("sketches[].curves[].type", SKETCH, { word: true }),
  field("sketches[].curves[].construction", SKETCH),
  field("sketches[].curves[].link", SKETCH, { id: true, rare: true }),
  field("sketches[].curves[].start_at[]", ["sketch", "sketch_moved"], { keys: ["points", "center", "outline", "touches_part"], always: ["sketch_moved"] }),
  field("sketches[].curves[].end_at[]", ["sketch", "sketch_moved"], { keys: ["points", "center", "outline", "touches_part"], always: ["sketch_moved"] }),
  field("sketches[].curves[].center_at[]", ["sketch", "sketch_moved"], { keys: ["points", "center"], always: ["sketch_moved"] }),
  field("sketches[].curves[].radius", SKETCH, { keys: ["radii"] }),
  field("sketches[].constraints[].type", SKETCH, { keys: ["constraints", "angles", "sizes"], word: true }),
  field("sketches[].constraints[].value", SKETCH, { keys: ["sizes", "angles", "dimensions"] }),
  field("sketches[].constraints[].param", SKETCH, { keys: ["sizes", "dimensions"], word: true }),
  field("sketches[].constraints[].expression", SKETCH, { keys: ["sizes", "expressions"], word: true }),
  field("sketches[].links[].id", SKETCH, { id: true }),
  field("sketches[].links[].kind", SKETCH, { word: true }),
  field("sketches[].links[].source.text", SKETCH, { keys: ["texts"], word: true }),
  field("sketches[].links[].source.height", SKETCH, { keys: ["texts"] }),
  field("sketches[].profiles[].curves[]", SKETCH, { keys: ["profiles", "circle"], word: true }),
  field("sketches[].profiles[].holes[]", SKETCH, { keys: ["circle"], id: true }),
  field("definitions[].id", ["feature"], { keys: ["inputs", "from", "about"], id: true }),
  field("definitions[].inputs[].label", ["feature"], { keys: ["inputs"], word: true }),
  field("definitions[].inputs[].expression", ["feature"], { keys: ["inputs"], word: true }),
  field("definitions[].definition.plane.base.name", ["feature"], { keys: ["from"], word: true }),
  field("definitions[].definition.plane.axis_dir[]", ["feature"], { keys: ["about"] }),
  field("sheet_rules.rules[].rule.name", ["sheet_rule"], { word: true }),
  field("sheet_rules.rules[].values.thickness", ["sheet_rule"]),
  field("sheet_rules.rules[].values.bend_radius", ["sheet_rule"]),
  field("sheet_rules.rules[].values.k_factor", ["sheet_rule"]),
  field("explode.shown", ["exploded_view"], { keys: ["shown"], id: true, rare: true }),
  field("explode.views[].id", ["exploded_view"], { id: true }),
  field("explode.views[].name", ["exploded_view"], { word: true }),
  field("explode.views[].moves[][]", ["exploded_view"], { keys: ["moves", "translations"], id: true }),
  field("components.components[].id", ["assembly", "exploded_view"], { id: true }),
  field("components.components[].name", ["assembly", "exploded_view"], { word: true }),
  field("components.components[].children[].id", ["assembly"], { id: true, ref: "$part" }),
  field("components.components[].children[].component", ["assembly"], { id: true }),
  field("components.components[].children[].grounded", ["assembly"]),
  field("components.components[].occurrences[].id", ["exploded_view"], { keys: ["moves"], id: true }),
  field("joints.joints[].name", ["assembly"], { keys: ["joints"], word: true }),
  field("joints.joints[].type", ["assembly"], { keys: ["joints"], word: true }),
  field("joints.joints[].suppressed", ["assembly"], { keys: ["joints"], rare: true }),
  field("joints.joints[].values[].name", ["assembly"], { keys: ["joints"], word: true }),
  field("joints.joints[].values[].value", ["assembly"], { keys: ["joints"] }),
  field("mass.occurrences[].bodies[].name", ["materials"], { word: true }),
  field("mass.occurrences[].bodies[].material", ["materials"], { word: true }),
  field("mass.occurrences[].bodies[].mass_kg", ["materials"]),
  field("holes.holes[].center[]", ["holes"]),
  field("holes.holes[].axis[]", ["holes"]),
  field("holes.holes[].depth", ["holes"]),
  field("holes.holes[].through", ["holes"]),
  field("holes.holes[].diameter", ["holes"]),
  field("holes.holes[].countersink.diameter", ["holes"]),
  field("holes.holes[].countersink.angle_deg", ["holes"]),
  field("holes.holes[].counterbore.diameter", ["holes"]),
  field("holes.holes[].counterbore.depth", ["holes"]),
  field("holes.holes[].thread.designation", ["holes"], { word: true }),
  field("parameters.parameters[].name", ["parameters"], { word: true }),
  field("parameters.parameters[].value", ["parameters"]),
  field("config.active", ["parameters"], { keys: ["active_config"], word: true }),
  field("config.rows[].name", ["parameters"], { keys: ["config_rows", "config_values"], word: true }),
  field("config.rows[].values.param:width", ["parameters"], { keys: ["config_values"], word: true }),
  field("drawings.drawings[].open", ["drawing"], { described: true }),
  field(`${VIEWS}.id`, ["drawing"], { id: true, ref: "$view" }),
  field(`${VIEWS}.label`, ["drawing"], { word: true, ref: "$view" }),
  field(`${VIEWS}.kind`, ["drawing"], { word: true }),
  field(`${VIEWS}.dimensions[]`, ["drawing"], { keys: ["dimensions"], id: true }),
  field(`${VIEWS}.balloons[]`, ["drawing"], { keys: ["balloons"], id: true, rare: true }),
  field(`${VIEWS}.breaks.breaks[]`, ["drawing"], { keys: ["broken_views"], id: true }),
  field("drawing.sheets[].title_block_cells[].name", ["drawing"], { keys: ["title_block"], word: true }),
  field("drawing.sheets[].title_block_cells[].text", ["drawing"], { keys: ["title_block"], id: true }),
  field("drawing.parts_lists[].ballooned[]", ["drawing"], { keys: ["parts_list_rows"], id: true, rare: true }),
  field("interference.interferences[].a", ["interference"], { word: true }),
  field("interference.interferences[].b", ["interference"], { word: true }),
  field("interference.unchecked", ["interference"], { id: true }),
  field("interference.truncated", ["interference"], { rare: true }),
  field("interference.budget_exceeded", ["interference"], { rare: true }),
  field("view.camera.yaw", ["camera_view", "camera_moved"], { described: true }),
  field("view.camera.pitch", ["camera_view", "camera_moved"], { described: true }),
  field("view.camera.distance", ["camera_moved"], { keys: ["zoom_ratio", "pan"], described: true }),
  field("view.camera.target[]", ["camera_moved"], { keys: ["pan"], described: true }),
  field("view.window.saved", ["saved"], { described: true }),
];

/** Which command each part of a snapshot comes from. */
export const REPLY_OF = {
  inspect: "document.inspect", sketches: "sketch.inspect", definitions: "timeline.inspect", sheet_rules: "sheet.rules", explode: "explode.list",
  components: "component.list", joints: "joint.list", mass: "assembly.mass_properties", holes: "inspect.holes", parameters: "parameters.list",
  config: "config.table", drawing: "drawing.inspect", drawings: "drawing.list", interference: "inspect.interference", view: "view.camera",
};

const steps = (path) => path.replaceAll("[]", ".[]").split(".").filter(Boolean);

/** Every value at a path. */
export function valuesAt(root, path) {
  let here = [root];
  for (const key of Array.isArray(path) ? path : steps(path)) {
    here = here.flatMap((x) => (key === "[]" ? list(x) : isObject(x) && x[key] !== undefined ? [x[key]] : []));
  }
  return here;
}

const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
const types = (values) => union(values.map(typeOf)).filter((t) => t !== "null").sort();

const UNIT_FACTORS = [
  [10, "mm to cm or back"], [1000, "a thousandfold, like kg to g or m to mm"], [25.4, "mm to inches or back"], [180 / Math.PI, "degrees to radians or back"],
  [100, "mm² to cm² or back"], [25.4 ** 2, "mm² to square inches or back"], [25.4 ** 3, "mm³ to cubic inches or back"], [1e9, "mm³ to m³ or back"], [2.2046226218, "kg to pounds or back"],
];

/** The unit change that turns every old number into its new one, or null. */
export function unitChange(before, after) {
  if (before.length !== after.length) return null;
  const ratios = before.map((v, i) => [v, after[i]]).filter(([a, b]) => Math.abs(a) > 1e-9 || Math.abs(b) > 1e-9).map(([a, b]) => b / a);
  if (!ratios.length || !ratios.every((r) => Number.isFinite(r) && Math.abs(r / ratios[0] - 1) < 1e-4)) return null;
  const by = Math.max(ratios[0], 1 / ratios[0]);
  return UNIT_FACTORS.find(([f]) => Math.abs(by / f - 1) < 1e-4)?.[1] ?? null;
}

/** For a field, the panel if it reads it for itself, and the steps whose check reads it or whose demo looks something up in it. */
function readersOf(lessons) {
  const all = lessons.flatMap(placesIn).map(({ at, step }) => ({ at, checks: parts(step.check), demo: JSON.stringify(step.demo ?? []) }));
  const reads = (f, c) => f.kinds.includes(c.kind) && (!f.keys || has(c, ...f.keys) || f.always?.includes(c.kind));
  return (f) => [...(f.plugin ? ["plugin"] : []), ...all.filter(({ checks, demo }) => checks.some((c) => reads(f, c)) || (f.ref && demo.includes(f.ref))).map(({ at }) => at)];
}

/** A field no check asks for today breaks no lesson: only our own tools would meet it. */
const unread = (f) => (f.at.length ? f : { ...f, level: "possible", at: ["tools"] });

/** A new name for a key that is gone: one holding the same value, else one with a name like it. */
function newName(key, oldParents, newParents) {
  const known = new Set(oldParents.flatMap(Object.keys));
  const fresh = union(newParents.flatMap(Object.keys)).filter((k) => !known.has(k));
  const old = oldParents.map((p) => p[key]).find((v) => v !== undefined);
  const same = fresh.filter((k) => newParents.some((p) => JSON.stringify(p[k]) === JSON.stringify(old)));
  return closest(key, same) ?? closest(key, fresh) ?? (same.length === 1 ? same[0] : null);
}

function compareField(f, before, after, add) {
  const keys = steps(f.path);
  const was = valuesAt(before, keys);
  const is = valuesAt(after, keys);
  if (!was.length || was.every((v) => v === null)) {
    // Nothing to compare, unless the same design now says something here: an error on a step, say.
    const fresh = is.find(Boolean);
    if (fresh === undefined) return false;
    add("possible", "field-values", `${f.path} is now ${show(fresh)}, and said nothing before, for the same small design`);
    return true;
  }
  if (!is.length) {
    // The highest part that is missing, so one renamed list isn't ten findings. An emptied list isn't a missing one.
    const at = keys.findIndex((k, i) => valuesAt(before, keys.slice(0, i + 1)).length && !valuesAt(after, keys.slice(0, i + 1)).length);
    const path = keys.slice(0, at + 1).join(".").replaceAll(".[]", "[]");
    const [oldParents, newParents] = [before, after].map((r) => valuesAt(r, keys.slice(0, at)));
    if (keys[at] === "[]") {
      const now = types(newParents);
      if (now.length && !now.includes("array")) add("sure", "field-type", `${path.slice(0, -2)} is now ${now.join(" or ")}, not a list`);
      else add("possible", "field-values", `${path.slice(0, -2)} is empty for the same small design`);
      return true;
    }
    const now = newName(keys[at], oldParents.filter(isObject), newParents.filter(isObject));
    // A "no" that is left out still reads as no.
    add(was.some((v) => v !== false && v !== null) ? "sure" : "possible", now ? "field-renamed" : "field-gone", `${path} is gone from the reply${now ? `; closest now: ${now}` : ""}`);
    return true;
  }
  const [a, b] = [types(was), types(is)];
  if (a.join() !== b.join() && b.length) {
    add(b.some((t) => a.includes(t)) ? "possible" : "sure", "field-type", `${f.path} is now ${b.join(" or ")}, not ${a.join(" or ")}`);
    return true;
  }
  if (!b.length) add("possible", "field-type", `${f.path} is now null for the same small design`);
  else if (f.word) {
    const now = new Set(is);
    const gone = union(was).filter((w) => typeof w === "string" && !now.has(w));
    const fresh = union(is).filter((w) => typeof w === "string" && !was.includes(w));
    if (!gone.length && was.length !== is.length) add("possible", "field-values", `${f.path} is there ${is.length} times, not ${was.length}, for the same small design${fresh.length ? `; new: ${fresh.slice(0, 3).map(show).join(", ")}` : ""}`);
    if (gone.length) add("sure", "field-words", `${f.path} no longer says ${gone.slice(0, 3).map(show).join(", ")}${fresh.length ? `, but ${fresh.slice(0, 3).map(show).join(", ")}` : ""}`);
  } else if (!f.id && a.join() === "number") {
    const [x, y] = [was, is].map((l) => l.filter((v) => typeof v === "number"));
    const unit = unitChange(x, y);
    if (unit) add("sure", "field-unit", `${f.path} is in another unit (${unit})`);
    else if (x.length !== y.length) add("possible", "field-values", `${f.path} is there ${y.length} times, not ${x.length}, for the same small design`);
    else {
      const i = x.findIndex((v, k) => Math.abs(v - y[k]) > 1e-6 * Math.max(1, Math.abs(v)));
      if (i >= 0) add("possible", "field-values", `${f.path} is ${y[i]}, not ${x[i]}, for the same small design`);
    }
  } else if (was.length !== is.length) add("possible", "field-values", `${f.path} is there ${is.length} times, not ${was.length}, for the same small design`);
  else if (!f.id) {
    // Yes or no, or a mix of types.
    const i = was.findIndex((v, k) => JSON.stringify(v) !== JSON.stringify(is[k]));
    if (i >= 0) add("possible", "field-values", `${f.path} is ${show(is[i])}, not ${show(was[i])}, for the same small design`);
  }
  return true;
}

/**
 * The same small designs, read in both versions: { design: snapshot }, a snapshot as session.mjs gives it.
 * Returns { findings, unseen: [path] }; unseen fields are in no design of the old version, so nothing was compared.
 */
export function compareReplies(lessons, before, after) {
  const found = new Findings();
  const readers = readersOf(lessons);
  const unseen = [];
  for (const f of FIELDS) {
    const command = f.path.endsWith("breaks.breaks[]") ? "drawing.view.inspect" : REPLY_OF[steps(f.path)[0]];
    const at = readers(f);
    let seen = false;
    for (const design of Object.keys(before).filter((d) => after[d])) {
      const told = compareField(f, before[design], after[design], (level, kind, say) => found.add({ level: f.plugin ? "possible" : level, kind, command, field: f.path, at, proof: "replay", say }));
      seen ||= told;
    }
    if (!seen) unseen.push(f.path);
  }
  // Where a check misses the same thing, that is the finding, and the panel's own milder use adds nothing.
  const sure = new Set(found.list.filter((f) => f.level === "sure").map((f) => f.say));
  const findings = found.list.filter((f) => f.level === "sure" || f.at.join() !== "plugin" || !sure.has(f.say));
  return { findings: findings.map(unread), unseen };
}

/** Whether a reply's schema has a field: true, false, or null when it doesn't say. */
export function schemaHas(output, path) {
  if (!output) return null;
  const walk = (schema, keys) => {
    if (!keys.length) return true;
    const [key, ...rest] = keys;
    const answers = [];
    for (const s of branches(schema, output)) {
      if (key === "[]") {
        if (s.items) answers.push(walk(s.items, rest));
        else if (list(s.prefixItems).length) answers.push(s.prefixItems.some((x) => walk(x, rest) !== false) ? true : false);
      } else if (s.properties) {
        if (s.properties[key] !== undefined) answers.push(walk(s.properties[key], rest));
        else answers.push(isObject(s.additionalProperties) || s.additionalProperties === true ? null : false);
      } else if (isObject(s.additionalProperties)) answers.push(walk(s.additionalProperties, rest));
    }
    return answers.includes(true) ? true : answers.includes(null) || !answers.length ? null : false;
  };
  return walk(output, steps(path));
}

/** The same question without running a design: a field the old reply's schema has and the new one's doesn't. */
export function compareOutputs(lessons, before, after, paths = FIELDS.map((f) => f.path)) {
  const found = new Findings();
  const readers = readersOf(lessons);
  for (const f of FIELDS.filter((x) => paths.includes(x.path))) {
    const [root, ...rest] = steps(f.path);
    if (f.path.endsWith("breaks.breaks[]")) continue; // put there by session.mjs, from another reply
    // sketches[] and definitions[] are lists of replies, not a list in one.
    const path = (rest[0] === "[]" && ["sketches", "definitions"].includes(root) ? rest.slice(1) : rest).join(".");
    const command = REPLY_OF[root];
    if (schemaHas(before.get(command)?.output, path) === true && schemaHas(after.get(command)?.output, path) === false) {
      found.add({ level: "possible", kind: "field-gone", command, field: f.path, at: readers(f), proof: "replay", say: `${path.replaceAll(".[]", "[]")} is no longer in the reply's description` });
    }
  }
  return found.list.map(unread);
}

/** The names slim.rs passes over: { design: [..], sketch: [..] }. */
export function skippedBySlim(rust) {
  const names = (constant) => [...(String(rust).match(new RegExp(`const ${constant}: \\[&str; \\d+\\] = \\[([^\\]]*)\\]`))?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  return { design: names("UNREAD"), sketch: names("UNUSED") };
}

/** How much text each field of a reply holds, by its path, without the parts slim.rs passes over. */
function sizesIn(reply, skip) {
  const sizes = new Map();
  const walk = (x, path) => {
    if (Array.isArray(x)) x.forEach((y) => walk(y, `${path}[]`));
    else if (isObject(x)) {
      for (const [k, v] of Object.entries(x)) {
        if (skip.includes(k)) continue;
        const at = path ? `${path}.${k}` : k;
        sizes.set(at, (sizes.get(at) ?? 0) + show(v).length);
        walk(v, at);
      }
    }
  };
  walk(reply, "");
  return sizes;
}

/**
 * What slim.rs would make of the new replies. A field it doesn't skip is read whole, and the re-check after a change
 * can read only little.
 */
export function slimRemarks(before, after, skipped) {
  const remarks = [];
  const both = Object.keys(before).filter((d) => after[d]);
  for (const [name, get, skip] of [["document.inspect", (s) => [s.inspect], skipped.design], ["sketch.inspect", (s) => list(s.sketches), skipped.sketch]]) {
    const read = (side) => both.flatMap((d) => get(side[d])).map((reply) => sizesIn(reply, skip));
    const known = new Set(read(before).flatMap((sizes) => [...sizes.keys()]));
    const fresh = new Map();
    for (const sizes of read(after)) {
      for (const [path, size] of sizes) if (!known.has(path)) fresh.set(path, Math.max(fresh.get(path) ?? 0, size));
    }
    const inside = (path) => [...fresh.keys()].some((p) => path.startsWith(`${p}.`) || path.startsWith(`${p}[]`));
    for (const [path, size] of fresh) {
      if (!inside(path)) remarks.push(`${name} has a new field "${path}" (${size} characters here) that slim.rs reads whole; add it there if no check needs it`);
    }
  }
  return remarks;
}

/** Fields a check reads although slim.rs passes over a name in them: the panel would never see those. */
export function hiddenBySlim(skipped) {
  const skips = { inspect: skipped.design, sketches: skipped.sketch };
  return FIELDS.map((f) => f.path).filter((path) => {
    const [root, ...rest] = steps(path);
    return rest.some((k) => skips[root]?.includes(k));
  });
}

// ---- 6. Release notes ----------------------------------------------------------------------------------------

const VERB = /\b(?:[Cc]lick|[Ss]et|[Oo]pen|[Cc]hoose|[Tt]ick|[Uu]ntick|[Cc]lear|[Cc]hange|[Uu]nder|[Ii]n|[Uu]se)\s+(?:the\s+)?((?:[A-Z][\w-]+)(?:\s+(?:of\s+|from\s+)?[A-Z][\w-]+)*)/g;
const EVERYDAY = new Set(["Enter", "Shift", "Ctrl", "Escape", "Type", "Check", "Next", "Back", "Start", "Hint", "Show", "This", "That", "Then", "The", "Your", "Body", "Model", "True", "False", "SolidCraft", "Click", "Press", "Learn"]);

/** The tools, buttons and dialog fields the lessons name: { term → places }. */
export function termsOf(lessons, used, descriptions) {
  const texts = textsOf(lessons);
  const terms = new Map();
  const add = (term, at) => {
    if (term.length > 2 && !EVERYDAY.has(term) && at.length) terms.set(term, union(terms.get(term) ?? [], at));
  };
  for (const [id, use] of Object.entries(used.commands)) {
    const at = placesOf(use);
    add(id, at);
    const d = descriptions.get(id);
    for (const label of union([d?.label ?? ""], list(d?.ribbon).map((p) => p.label ?? ""))) {
      const saying = at.filter((p) => mentions(texts.get(p) ?? "", label));
      // A label no step says is still the name the notes use for the command.
      const where = saying.length ? saying : at.filter((p) => p.includes("/"));
      if (label) add(label, where);
      // Notes write "a fillet on ..." too. Shorter words, and those of sketches, are in every other line.
      if (/^(solid|surface|sheet|frame)\./.test(id) && /^[A-Z][a-z]{4,}$/.test(label)) add(label.toLowerCase(), where);
    }
  }
  for (const [at, text] of texts) for (const m of text.matchAll(VERB)) add(m[1], [at]);
  for (const lesson of lessons) {
    for (const step of lesson.steps) for (const c of parts(step.check)) for (const label of Object.keys(c.inputs ?? {})) add(label, [`${lesson.id}/${step.id}`]);
  }
  return terms;
}

const CHANGED = /\b(renamed|moved|removed|replaced|no longer|now|instead|default|refused|changed|new name|used to)\b/i;

/**
 * The lines of release notes that name something the lessons use: [{ line, heading, text, terms: [{ term, at }], changed }],
 * lines that speak of a change first. `others`: names of tools we don't use, so "Surface Loft" isn't taken for Loft.
 */
export function scanNotes(markdown, terms, others = []) {
  const names = union([...terms.keys()], others.filter((n) => n.includes(" "))).sort((a, b) => b.length - a.length);
  const hits = [];
  let heading = "";
  for (const [i, raw] of String(markdown).split("\n").entries()) {
    const text = raw.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\s*\(\[#[^()]*(?:\([^()]*\)[^()]*)*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`_]{2,}|`/g, "").replace(/^[\s>-]+/, "").trim();
    if (!text || /^Thanks to /.test(text)) continue;
    if (/^#+\s/.test(raw) || /^\*\*[^*]+\*\*:?\s*$/.test(raw.trim()) || /^\s*-\s[^:]+:\s*$/.test(raw)) heading = text.replace(/^#+\s*/, "").replace(/:$/, "");
    let left = text;
    const found = [];
    for (const name of names) {
      if (!mentions(left, name)) continue;
      left = left.replaceAll(name, "\u0000");
      if (terms.has(name)) found.push({ term: name, at: terms.get(name) });
    }
    if (found.length) hits.push({ line: i + 1, heading, text, terms: found, changed: CHANGED.test(text) || /known problem|break/i.test(heading) });
  }
  return [...hits.filter((h) => h.changed), ...hits.filter((h) => !h.changed)];
}

// ---- 5. The report -------------------------------------------------------------------------------------------

/** The steps of a list of places, by lesson in the order of the course: [{ number, id, steps }]. */
function byLesson(at, lessons) {
  return lessons
    .map((l) => ({ number: l.number, id: l.id, steps: at.filter((p) => p.startsWith(`${l.id}/`)).map((p) => p.slice(l.id.length + 1)) }))
    .filter((l) => l.steps.length)
    .sort((a, b) => a.number - b.number);
}

/**
 * Everything put together. `sides`: { before, after } version names; `cli`: how to call the new solidcraft-cli in the
 * replay line; `unchecked`: parts that couldn't be compared, in words.
 */
export function makeReport({ lessons, findings, remarks = [], notes = [], unchecked = [], sides, cli = "<new solidcraft-cli>" }) {
  const order = (f) => [f.level === "sure" ? 0 : 1, f.at.includes("plugin") ? 0 : 1, -f.at.length];
  const sorted = [...findings].sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || (a.command < b.command ? -1 : 1);
  });
  const risk = new Map();
  for (const f of sorted) {
    const named = byLesson(f.at, lessons);
    const at = f.at.includes("plugin") ? lessons.map((l) => named.find((n) => n.id === l.id) ?? { number: l.number, id: l.id, steps: [] }) : named;
    for (const l of at) {
      const known = risk.get(l.id) ?? { number: l.number, id: l.id, level: f.level, steps: [] };
      known.steps = union(known.steps, l.steps);
      risk.set(l.id, known); // sure findings come first, so the level is the worst one
    }
  }
  const atRisk = [...risk.values()].sort((a, b) => (a.level === b.level ? a.number - b.number : a.level === "sure" ? -1 : 1));

  const replay = [];
  const env = `SOLIDCRAFT_CLI=${/^[\w@%+=:,./-]+$/.test(cli) ? cli : `'${cli.replaceAll("'", `'\\''`)}'`}`;
  const toPlay = sorted.filter((f) => f.proof === "replay");
  const ids = union(toPlay.flatMap((f) => byLesson(f.at, lessons).map((l) => l.id)));
  if (toPlay.some((f) => f.at.includes("tools")) || (ids.length && ids.length === lessons.length)) replay.push(`${env} node tools/replay-lessons.mjs`);
  else if (ids.length) replay.push(`${env} node tools/replay-lessons.mjs ${atRisk.filter((l) => ids.includes(l.id)).map((l) => l.id).join(" ")}`);
  // The module isn't kept in the repository, so each package is built first.
  if (sorted.some((f) => f.proof === "plugin" || f.at.includes("plugin") || f.kind.startsWith("field-"))) replay.push(`npm run plugin:build && ${env} npm run plugin:test`);
  if (sorted.some((f) => f.proof === "next")) replay.push(`npm run plugin:build:next && ${env} node tools/check-next.mjs`);
  const look = union(sorted.filter((f) => f.proof === "eyes").flatMap((f) => f.at.filter((p) => p.includes("/") && !p.endsWith("/setup"))));

  const sure = sorted.filter((f) => f.level === "sure").length;
  return {
    before: sides.before, after: sides.after, lessons: lessons.length, sure, possible: sorted.length - sure,
    at_risk: atRisk, findings: sorted.map((f) => ({ ...f, lessons: byLesson(f.at, lessons) })), replay, look, release_notes: notes, remarks, unchecked,
    exit: sure ? 1 : 0,
  };
}

const MOST = 12;
const some = (items, most = MOST) => `${items.slice(0, most).join(", ")}${items.length > most ? ` and ${items.length - most} more` : ""}`;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function wherever(f, total) {
  const lines = f.at.includes("plugin") ? ["    the panel itself, so every lesson"] : [];
  if (f.lessons.length === total) lines.push(`    all ${total} lessons`);
  else lines.push(...f.lessons.slice(0, MOST).map((l) => `    lesson ${l.number} ${l.id}: ${some(l.steps, 6)}`));
  if (f.lessons.length < total && f.lessons.length > MOST) lines.push(`    and ${f.lessons.length - MOST} more lessons (--json lists them)`);
  if (f.at.includes("next")) lines.push("    the panel in our own build only");
  if (f.at.includes("tools")) lines.push("    our own replay and live presenter");
  return lines;
}

export function reportText(r) {
  const out = [`SolidCraft ${r.before} → ${r.after}`, ""];
  if (!r.findings.length) out.push(r.unchecked.length ? "Nothing we use changed, as far as it could be compared (see the end)." : "Nothing we use changed.");
  else {
    out.push(`${r.sure} sure to break, ${r.possible} possible. ${r.at_risk.length} of ${count(r.lessons, "lesson")} at risk.`);
    for (const [level, title] of [["sure", "Sure to break"], ["possible", "Possible"]]) {
      const these = r.findings.filter((f) => f.level === level);
      if (!these.length) continue;
      out.push("", title);
      for (const f of these) out.push(`${level === "sure" ? "✗" : "?"} ${f.command}: ${f.say}`, ...wherever(f, r.lessons));
    }
  }
  if (r.replay.length) out.push("", "Play these", ...r.replay.map((l) => `  ${l}`));
  if (r.look.length) out.push("", "Look at these steps in the app; a replay can't show it", `  ${some(r.look, 20)}`);
  if (r.release_notes.length) {
    out.push("", `Release notes: ${count(r.release_notes.length, "line")} ${r.release_notes.length === 1 ? "names" : "name"} something the lessons use`);
    for (const h of r.release_notes.slice(0, 20)) {
      const at = union(h.terms.flatMap((t) => t.at)).filter((p) => p.includes("/")).map((p) => p.split("/")[0]);
      out.push(`${h.changed ? "!" : "-"} line ${h.line}${h.heading ? ` (${h.heading.slice(0, 40)})` : ""}: ${h.text.length > 200 ? `${h.text.slice(0, 200)}…` : h.text}`, `    ${some(h.terms.map((t) => t.term), 5)}: ${some(union(at), 6)}`);
    }
    if (r.release_notes.length > 20) out.push(`  and ${r.release_notes.length - 20} more lines (--json lists them)`);
  }
  if (r.remarks.length) out.push("", "Good to know", ...r.remarks.map((x) => `- ${x}`));
  if (r.unchecked.length) out.push("", "Not compared", ...r.unchecked.map((x) => `- ${x}`));
  return `${out.join("\n")}\n`;
}
