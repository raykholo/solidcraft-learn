// tools/lib/command-diff.mjs and tools/new-version.mjs, with made-up lessons and made-up descriptions of two versions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  closest, compareCommands, compareOutputs, compareReplies, filled, groupOf, groupsFromDoc, hiddenBySlim, listenerReads, makeReport, proseParams,
  readDescriptions, readsOf, reportText, saidDefault, scanNotes, schemaHas, skippedBySlim, slimRemarks, termsOf, textsOf, unitChange, unlisted,
  usedFile, usedIn, valuesOf,
} from "../tools/lib/command-diff.mjs";

const lessons = [
  {
    id: "pull",
    number: 1,
    setup: { fresh_design: true, actions: [{ command: "sketch.create", params: { plane: "XY" } }] },
    steps: [
      {
        id: "raise",
        task: "On the Solid tab, click Pull. Set Height to 8.",
        points_at: ["solid.pull"],
        demo: [{ command: "solid.pull", params: { height: 8, mode: "join" } }, { view: "iso" }],
        check: { all: [{ kind: "bodies", volume_mm3: { value: 100, tolerance: 1 } }, { kind: "feature", type: "PullFeature", inputs: { Height: 8 } }] },
      },
      { id: "look", task: "Look at it.", demo: [{ view: "top" }] },
    ],
  },
  {
    id: "drill",
    number: 2,
    steps: [
      { id: "hole", task: "Click Hole.", do: [{ text: "Click Hole.", when: { tool: "solid.hole" } }], demo: [{ command: "solid.hole", params: { on: { $feature: 1 }, size: 4 } }], check: { kind: "holes", holes: [] } },
    ],
  },
];
const used = usedIn(lessons);

const object = (properties, required = [], more = {}) => ({ type: "object", additionalProperties: false, properties, required, ...more });
const pull = (properties, required = ["height"]) => ({ id: "solid.pull", label: "Pull", params: "height: expr", input: object(properties, required), output: null });
const HEIGHT = { type: ["number", "string"] };
const MODE = { type: "string", enum: ["new", "join", "cut"] };
const SIDES = { description: "Which way. Default: up.", type: "string" };
const old = [
  pull({ height: HEIGHT, mode: MODE, side: SIDES }),
  { id: "solid.hole", label: "Hole", params: "on: feature id; size: number; type?: simple|deep (default simple)", input: null, output: null },
  { id: "sketch.create", label: "Create Sketch", params: "plane: XY|XZ|YZ", input: null, output: null },
  { id: "inspect.holes", label: "Inspect Holes", params: "→ holes. Read-only", input: object({}), output: null },
];
const compared = (now, options) => compareCommands(used, readDescriptions(old), readDescriptions(now), options).findings;
const changed = (command) => compared(old.map((c) => (c.id === command.id ? command : c)));

test("used: demos, checks, look-ups and the plugin, each with its places", () => {
  assert.deepEqual(used.commands["solid.pull"], { calls: [{ params: { height: 8, mode: "join" }, by: ["demo"], at: ["pull/raise"] }], named: ["pull/raise"] });
  assert.deepEqual(used.commands["sketch.create"].calls[0].at, ["pull/setup"]);
  assert.deepEqual(used.commands["view.isometric"].calls[0].at, ["pull/raise"]);
  assert.deepEqual(used.commands["solid.hole"].named, ["drill/hole"]);
  assert.ok(used.commands["inspect.holes"].calls[0].by.includes("check"));
  // {"$feature": 1} is looked up in document.inspect.
  assert.ok(used.commands["document.inspect"].calls.some((c) => c.by.includes("lookup") && c.at.includes("drill/hole")));
  assert.equal(used.commands["view.camera"].next, true);
  assert.deepEqual(used.commands["plugin.undo_own"].calls[0].at, ["next"]);
});

test("used: a picture's menu names its button, alone or in a list of clicks", () => {
  const step = (menu) => ({ id: "a", number: 1, steps: [{ id: "s", picture: { menu } }] });
  assert.deepEqual(usedIn([step(["solid.pull", 20])]).commands["solid.pull"].named, ["a/s"]);
  assert.deepEqual(usedIn([step([["dropdown:solid.pull", 20], ["Pull up", 4]])]).commands["solid.pull"].named, ["a/s"]);
});

test("used: what a check reads follows its kinds", () => {
  const commands = (check) => readsOf(check).map((r) => r.command);
  assert.deepEqual(commands(undefined), []);
  assert.deepEqual(commands({ kind: "feature", type: "X" }), ["document.inspect"]);
  assert.deepEqual(commands({ kind: "feature", type: "X", inputs: { Distance: 1 } }), ["document.inspect", "timeline.inspect"]);
  assert.deepEqual(commands({ any: [{ kind: "drawing", broken_views: { min: 1 } }] }), ["document.inspect", "drawing.list", "drawing.inspect", "drawing.view.inspect"]);
  assert.deepEqual(readsOf({ kind: "sketch", touches_part: true })[0].params, { measure: true, bodies: true, timeline: false, sketch_counts: true });
});

test("used: the file is JSON with one line per call", () => {
  const text = usedFile(used);
  const read = JSON.parse(text);
  assert.deepEqual(read.commands["solid.pull"].calls, used.commands["solid.pull"].calls);
  assert.deepEqual(read.commands["solid.pull"].values_per_parameter, { height: 1, mode: 1 });
  assert.equal(text.split("\n").filter((l) => l.includes('"mode":"join"')).length, 1);
  assert.deepEqual(valuesOf([{ params: { a: 1 }, at: ["x"] }, { params: { a: 1, b: 2 }, at: ["y"] }]), { a: [{ value: 1, at: ["x", "y"] }], b: [{ value: 2, at: ["y"] }] });
});

test("used: a command our source runs and the tables lack is told", () => {
  const known = new Map([["edit.undo", {}], ["solid.pull", {}]]);
  assert.deepEqual(unlisted('run("edit.undo", x); run("solid.pull", y); c == "edit.redo"', used, known), ["edit.undo"]);
});

test("descriptions: a schema gives types, choices, defaults and what is required", () => {
  const input = {
    $defs: { Way: { enum: ["up", "down"], default: "up" }, Size: { anyOf: [{ type: "number" }, { type: "string" }] } },
    type: "object",
    additionalProperties: false,
    properties: { way: { $ref: "#/$defs/Way" }, size: { $ref: "#/$defs/Size", description: "How big. Default: 5." }, deep: { type: "boolean", description: "True (the default) goes on." } },
    required: ["size"],
  };
  const d = readDescriptions([{ id: "a.b", label: "B", params: "", input, output: null, planned: "#1" }]).get("a.b");
  assert.deepEqual(d.params.get("way"), { required: false, types: [], choices: ["up", "down"], default: "up" });
  assert.deepEqual(d.params.get("size"), { required: true, types: ["number", "string"], choices: [], default: 5 });
  assert.equal(d.params.get("deep").default, true);
  assert.equal(d.closed, true);
  assert.equal(d.planned, "#1");
});

test("descriptions: the prose of a command without a schema", () => {
  const p = proseParams("length, width: expr; corner?: [x, y, z] (mm); mode?: new|join|cut (default new); flat?: bool → feature: id");
  assert.deepEqual([...p.keys()], ["length", "width", "corner", "mode", "flat"]);
  assert.equal(p.get("length").required, true);
  assert.equal(p.get("corner").required, false);
  assert.deepEqual(p.get("mode").choices, ["new", "join", "cut"]);
  assert.equal(p.get("mode").default, "new");
});

test("descriptions: defaults said in words", () => {
  assert.equal(saidDefault("Default: false."), false);
  assert.equal(saidDefault("Segments around the profile (16)."), 16);
  assert.equal(saidDefault('`"names"` (default) or more'), "names");
  assert.equal(saidDefault("Default: the one being edited."), undefined);
  assert.equal(saidDefault(undefined), undefined);
  assert.equal(saidDefault("Default: 5 mm."), "5 mm");
  assert.equal(saidDefault("Default: 1.5."), 1.5);
});

test("descriptions: a default in words is kept as said, and forms of one call are put together", () => {
  const input = {
    anyOf: [
      { type: "object", properties: { way: { const: "up" }, on: { type: "string", description: "What to work on. Default: every\n body it touches. Ignored for up." } } },
      { type: "object", properties: { way: { const: "down" }, on: { type: "number" } } },
    ],
  };
  const { params } = readDescriptions([{ id: "a.b", input }]).get("a.b");
  assert.deepEqual(params.get("way").choices, ["up", "down"]);
  assert.deepEqual(params.get("on").types, ["number", "string"]);
  assert.equal(params.get("on").default, "every body it touches");
});

test("descriptions: read or edit is believed only where a version says it", () => {
  const effect = (c) => readDescriptions([{ id: "a.b", ...c }]).get("a.b").effect;
  assert.deepEqual(effect({ effect: "read" }), { value: "read", sure: true });
  assert.deepEqual(effect({ read_only: false }), { value: "edit", sure: true });
  assert.deepEqual(effect({ params: "→ all. Read-only" }), { value: "read", sure: false });
  assert.deepEqual(effect({ params: "id" }), { value: null, sure: false });
});

test("commands: the same twice is no finding", () => {
  assert.deepEqual(compared(old), []);
});

test("commands: gone, with the closest new name", () => {
  const [f, ...rest] = compared(old.map((c) => (c.id === "solid.pull" ? { ...c, id: "solid.pull_up" } : c)));
  assert.equal(rest.length, 0);
  assert.equal(f.level, "sure");
  assert.equal(f.kind, "command-gone");
  assert.match(f.say, /closest now: solid\.pull_up/);
  assert.deepEqual(f.at, ["pull/raise"]);
  assert.equal(closest("solid.pull", ["file.save"]), null);
});

test("commands: one that is only planned now counts as gone", () => {
  assert.equal(changed({ ...old[0], planned: "#5" })[0].kind, "command-gone");
});

test("commands: one in neither version is told as not compared, not passed over", () => {
  const { findings, unknown } = compareCommands(used, readDescriptions(old.slice(1)), readDescriptions(old.slice(1)));
  assert.deepEqual(findings, []);
  assert.ok(unknown.some((u) => u.startsWith("solid.pull is in neither version (pull/raise)")));
  // Its name also starts another command's, which says nothing about it.
  const near = [{ ...old[0], id: "solid.pull_up" }];
  assert.ok(compareCommands(used, readDescriptions(near), readDescriptions(near)).unknown.some((u) => u.startsWith("solid.pull is")));
});

test("commands: what only our own build calls breaks no learner's lesson", () => {
  const own = [...old, { id: "sketch.delete", label: "Delete", params: "entities: ids", input: null, output: null }];
  const [f, ...rest] = compareCommands(used, readDescriptions(own), readDescriptions(old)).findings;
  assert.equal(rest.length, 0);
  assert.deepEqual([f.level, f.kind, f.at, f.proof], ["possible", "command-gone", ["next"], "next"]);
  const report = makeReport({ lessons, findings: [f], sides: { before: "1.0.0", after: "1.1.0" } });
  assert.deepEqual([report.exit, report.at_risk], [0, []]);
  assert.match(report.replay.join(), /check-next\.mjs/);
  assert.match(reportText(report), /our own build only/);
});

test("commands: a gone one in our manifest refuses the whole package", () => {
  const findings = compared(old.filter((c) => c.id !== "solid.hole"), { manifest: ["solid.hole"] });
  assert.deepEqual(findings.map((f) => f.kind).sort(), ["command-gone", "package-refused"]);
  assert.deepEqual(findings.find((f) => f.kind === "package-refused").at, ["plugin"]);
});

test("parameters: renamed is one finding, also when the new name is required", () => {
  const findings = changed(pull({ height_mm: HEIGHT, mode: MODE, side: SIDES }, ["height_mm"]));
  assert.deepEqual(findings.map((f) => [f.level, f.kind, f.param]), [["sure", "parameter-gone", "height"]]);
  assert.match(findings[0].say, /closest now: "height_mm"/);
});

test("parameters: a new required one", () => {
  const findings = changed(pull({ height: HEIGHT, mode: MODE, side: SIDES, body: { type: "string" } }, ["height", "body"]));
  assert.deepEqual(findings.map((f) => [f.level, f.kind, f.param]), [["sure", "parameter-required", "body"]]);
});

test("parameters: a choice we use is gone, and one we don't use is no finding", () => {
  const [f] = changed(pull({ height: HEIGHT, mode: { type: "string", enum: ["new", "joined", "cut"] }, side: SIDES }));
  assert.equal(f.level, "sure");
  assert.equal(f.kind, "choice-gone");
  assert.match(f.say, /"join" of "mode" is gone; closest now: "joined"/);
  assert.deepEqual(changed(pull({ height: HEIGHT, mode: { type: "string", enum: ["new", "join"] }, side: SIDES })), []);
});

test("parameters: another type", () => {
  const [f] = changed(pull({ height: { type: "string" }, mode: MODE, side: SIDES }));
  assert.equal(f.kind, "type-changed");
  assert.match(f.say, /now takes string, not number or string; we give 8/);
});

test("parameters: a default matters only where we leave the parameter out", () => {
  const down = { ...SIDES, description: "Which way. Default: down." };
  const [f] = changed(pull({ height: HEIGHT, mode: MODE, side: down }));
  assert.deepEqual([f.level, f.kind, f.param], ["possible", "default-changed", "side"]);
  assert.deepEqual(changed(pull({ height: HEIGHT, mode: { ...MODE, default: "cut" }, side: SIDES })), []);
});

test("parameters: another default in words, or with another unit, is told", () => {
  const says = (description) => pull({ height: HEIGHT, mode: MODE, side: SIDES, on: { type: "string", description } });
  const between = (a, b) => compareCommands(used, readDescriptions([says(a)]), readDescriptions([says(b)])).findings.map((f) => [f.level, f.kind, f.param]);
  assert.deepEqual(between("Default: every body it touches.", "Default: the newest body."), [["possible", "default-changed", "on"]]);
  assert.deepEqual(between("Default: 5 mm.", "Default: 5 cm."), [["possible", "default-changed", "on"]]);
  assert.deepEqual(between("Default: 5 mm.", "How far."), [["possible", "default-changed", "on"]]);
  assert.deepEqual(between("Default: 5 mm.", "How far. Default: 5 mm."), []);
});

test("parameters: a value refused under a name the old schema left open", () => {
  const open = { ...pull({ height: HEIGHT }), input: { type: "object", properties: { height: HEIGHT }, required: ["height"] } };
  const [f, ...rest] = compareCommands(used, readDescriptions([open]), readDescriptions([pull({ height: HEIGHT, mode: { type: "number" } })])).findings;
  assert.equal(rest.length, 0);
  assert.deepEqual([f.level, f.kind, f.param], ["sure", "value-refused", "mode"]);
  assert.match(f.say, /"mode" no longer takes "join"/);
});

test("parameters: what the old version refused already is no change, but it is remembered", () => {
  const strict = pull({ height: { type: "string" }, mode: MODE });
  const [before, after] = [readDescriptions([strict]), readDescriptions([strict])];
  assert.deepEqual(compareCommands(used, before, after).findings, []);
  assert.match(before.get("solid.pull").refuses, /^\/height must be string/);
  // A second fault, new in this version, still counts.
  const worse = pull({ height: { type: "string" }, mode: { type: "string", enum: ["new", "cut"] } });
  assert.deepEqual(compareCommands(used, readDescriptions([strict]), readDescriptions([worse])).findings.map((f) => [f.level, f.param]), [["sure", "mode"]]);
});

test("parameters: a command that only now has a schema is held against it", () => {
  const typed = (size) => ({ ...old[1], input: object({ on: { type: "integer" }, size, type: { type: "string" } }, ["on", "size"]) });
  assert.deepEqual(changed(typed({ type: "number" })), []);
  assert.deepEqual(changed(typed({ type: "string" })).map((f) => [f.level, f.kind, f.param]), [["possible", "value-refused", "size"]]);
});

test("parameters: a schema with another draft's name is still read", () => {
  const drafted = old.map((c) => (c.input ? { ...c, input: { $schema: "http://json-schema.org/draft-07/schema#", ...c.input } } : c));
  const before = readDescriptions(drafted);
  compareCommands(used, before, readDescriptions(drafted));
  assert.equal(before.get("solid.pull").unreadable, undefined);
});

test("parameters: prose is never sure", () => {
  const [f] = changed({ ...old[1], params: "on: feature id; diameter: number" });
  assert.deepEqual([f.level, f.kind, f.param], ["possible", "parameter-gone", "size"]);
  // Said in other words, it is still there.
  assert.deepEqual(changed({ ...old[1], params: "on: feature id; diameter or size, a number" }), []);
});

test("placeholders are sent as what they stand for", () => {
  assert.deepEqual(filled({ a: { $feature: 3 }, b: { $feature: "3" }, c: [{ $box: "max.x", plus: 2 }], "suppress:$feature:3": true }), { a: 1, b: "1", c: [1], "suppress:3": true });
});

test("a read that became an edit stops the panel's own check", () => {
  const says = (effect) => old.map((c) => (c.id === "inspect.holes" ? { ...c, effect } : c));
  const compare = (a, b) => compareCommands(used, readDescriptions(a), readDescriptions(b), { listener: ["inspect.holes"] }).findings;
  assert.deepEqual(compare(says("read"), says("edit")).map((f) => [f.level, f.kind, f.at]), [["sure", "read-became-edit", ["drill/hole"]]]);
  const silent = old.map((c) => (c.id === "inspect.holes" ? { ...c, params: "→ holes" } : c));
  assert.equal(compare(old, silent)[0].level, "possible");
  assert.deepEqual(compare(says("read"), says("read")), []);
  // The old version didn't say; that the panel runs it as a read is enough.
  assert.equal(compare(silent, says("edit"))[0].level, "sure");
  assert.deepEqual(compare(says("edit"), says("edit")), []);
});

test("permission groups come from the table in SolidCraft's docs", () => {
  const doc = (more) => `| Group | Commands |\n|---|---|\n| \`file\` | \`file.*\`, and \`sketch.insert_*\` when given a \`path\`${more} |\n| \`app\` | \`ui.*\` |\n\n| \`other\` | \`x.y\` |\n`;
  const [before, after] = [groupsFromDoc(doc("")), groupsFromDoc(doc(", `solid.hole`"))];
  assert.deepEqual(before, [{ name: "file", ids: ["file.*", "sketch.insert_*"] }, { name: "app", ids: ["ui.*"] }]);
  assert.equal(groupOf("sketch.insert_dxf", before), "file");
  assert.equal(groupOf("solid.hole", before), null);
  assert.equal(groupsFromDoc("no table"), null);
  const compare = (granted) => compareCommands(used, readDescriptions(old, before), readDescriptions(old, after), { granted });
  assert.deepEqual(compare([]).findings.map((f) => [f.level, f.kind, f.at]), [["sure", "group-changed", ["plugin"]]]);
  assert.deepEqual(compare(["file"]).findings, []);
  assert.equal(compare(["file"]).remarks.length > 0, true);
  // Our own replay calls file.new; the plugin doesn't, so its package isn't refused.
  const mine = [{ id: "file.new", label: "New", params: "", input: null, output: null }];
  assert.deepEqual(compareCommands(used, readDescriptions(mine, [{ name: "app", ids: ["ui.*"] }]), readDescriptions(mine, before)).findings, []);
});

test("buttons: renamed or moved under a text that still says the old name", () => {
  const texts = textsOf(lessons);
  const at = (tab, label, in_menu = false) => old.map((c) => (c.id === "solid.pull" ? { ...c, ribbon: [{ tab, group: "Make", label, in_menu }] } : c));
  const compare = (b) => compareCommands(used, readDescriptions(at("Solid", "Pull")), readDescriptions(b), { texts }).findings.map((f) => [f.level, f.kind, f.at]);
  assert.deepEqual(compare(at("Solid", "Pull")), []);
  assert.deepEqual(compare(at("Solid", "Raise")), [["sure", "button-renamed", ["pull/raise"]]]);
  assert.deepEqual(compare(at("Model", "Pull")), [["sure", "button-moved", ["pull/raise"]]]);
  assert.deepEqual(compare(at("Solid", "Pull", true)), [["possible", "button-moved", ["pull/raise"]]]);
  assert.deepEqual(compare(old.map((c) => ({ ...c, ribbon: [] }))), [["sure", "button-gone", ["pull/raise"]]]);
});

test("the plugin's own lists are read from its source", () => {
  assert.deepEqual(listenerReads('const READS: [&str; 2] =\n    ["a.b", "c.d"];'), ["a.b", "c.d"]);
  assert.equal(listenerReads("nothing"), null);
  assert.deepEqual(skippedBySlim('const UNUSED: [&str; 1] = [\n    "points",\n];\nconst UNREAD: [&str; 2] = [\n    "params", "units",\n];'), { design: ["params", "units"], sketch: ["points"] });
});

const plate = { inspect: { bodies: [{ name: "Body1", volume_mm3: 25400, bbox: { min: [0, 0, 0], max: [40, 20, 6] } }], timeline: [{ id: 1, name: "Pull1", type: "PullFeature" }] } };
const replies = (inspect) => compareReplies(lessons, { plate }, { plate: { inspect } });
const bodies = (body) => ({ ...plate.inspect, bodies: [{ ...plate.inspect.bodies[0], ...body }] });

test("replies: the same twice is no finding, and what no design shows is told", () => {
  const r = replies(plate.inspect);
  assert.deepEqual(r.findings, []);
  assert.ok(r.unseen.includes("holes.holes[].diameter"));
  assert.ok(!r.unseen.includes("inspect.bodies[].volume_mm3"));
});

test("replies: a field gone or renamed, with the steps whose check reads it", () => {
  const { volume_mm3, ...rest } = plate.inspect.bodies[0];
  const [f] = replies({ ...plate.inspect, bodies: [{ ...rest, volume: volume_mm3 }] }).findings;
  assert.deepEqual([f.level, f.kind, f.command, f.at], ["sure", "field-renamed", "document.inspect", ["pull/raise"]]);
  assert.match(f.say, /inspect\.bodies\[\]\.volume_mm3 is gone from the reply; closest now: volume$/);
  assert.equal(replies({ ...plate.inspect, bodies: [rest] }).findings[0].kind, "field-gone");
});

test("replies: a renamed list is one finding, not one for each field in it", () => {
  const { bodies: list, ...rest } = plate.inspect;
  const { findings } = replies({ ...rest, solid_bodies: list });
  assert.deepEqual(findings.map((f) => f.say), ["inspect.bodies is gone from the reply; closest now: solid_bodies"]);
});

test("replies: another unit, type, word or value", () => {
  const one = (inspect) => replies(inspect).findings.map((f) => [f.level, f.kind]);
  assert.deepEqual(one(bodies({ volume_mm3: 25.4 })), [["sure", "field-unit"]]);
  assert.deepEqual(one(bodies({ volume_mm3: "25400" })), [["sure", "field-type"]]);
  assert.deepEqual(one(bodies({ volume_mm3: 25399 })), [["possible", "field-values"]]);
  assert.deepEqual(one({ ...plate.inspect, timeline: [{ id: 9, name: "Pull1", type: "Pull" }] }), [["sure", "field-words"]]);
  assert.deepEqual(one({ ...plate.inspect, timeline: { count: 1 } }), [["sure", "field-type"]]);
});

test("replies: yes or no, a count, and an error that is new", () => {
  const one = (before, after) => {
    const sketch = [{ id: "a", number: 1, steps: [{ id: "s", check: { all: [{ kind: "sketch", fully_constrained: true }, { kind: "feature", type: "PullFeature", healthy: true }] } }] }];
    return compareReplies(sketch, { d: before }, { d: after }).findings.map((f) => [f.level, f.kind, f.field, f.at]);
  };
  const line = { id: "l1", type: "line", construction: false };
  const drawn = (more) => ({ sketches: [{ id: 1, fully_constrained: true, curves: [line], ...more }] });
  assert.deepEqual(one(drawn(), drawn()), []);
  assert.deepEqual(one(drawn(), drawn({ fully_constrained: false })), [["possible", "field-values", "sketches[].fully_constrained", ["a/s"]]]);
  assert.ok(one(drawn(), drawn({ curves: [line, { ...line, id: "l2" }] })).some(([level, kind, field]) => level === "possible" && kind === "field-values" && field === "sketches[].curves[].type"));
  const made = (error) => ({ inspect: { timeline: [{ id: 1, name: "Pull1", type: "PullFeature", error }] } });
  assert.deepEqual(one(made(null), made("no body")), [["possible", "field-values", "inspect.timeline[].error", ["a/s"]]]);
  assert.deepEqual(one(made(null), made(null)), []);
  // A "no" that is left out still reads as no; a "yes" that is gone doesn't.
  const says = (fully_constrained) => one(drawn({ fully_constrained }), { sketches: [{ id: 1, curves: [line] }] }).map(([level, kind]) => [level, kind]);
  assert.deepEqual(says(false), [["possible", "field-gone"]]);
  assert.deepEqual(says(true), [["sure", "field-gone"]]);
});

test("replies: a field no check asks for is possible, and never a lesson's fault", () => {
  const cut = (inspect) => compareReplies(lessons, { d: { inspect: { ...plate.inspect, undo: 2 } } }, { d: { inspect } }).findings;
  assert.deepEqual(cut(plate.inspect).map((f) => [f.level, f.field, f.at]), [["possible", "inspect.undo", ["plugin"]]]);
  const joints = (type) => ({ joints: { joints: [{ name: "Pivot", type }] } });
  assert.deepEqual(compareReplies(lessons, { d: joints("revolute") }, { d: joints("hinge") }).findings.map((f) => [f.level, f.at]), [["possible", ["tools"]]]);
});

test("replies: units by one factor for every number", () => {
  assert.match(unitChange([0, 25.4, 50.8], [0, 1, 2]), /inches/);
  assert.match(unitChange([Math.PI], [180]), /radians/);
  assert.equal(unitChange([10, 20], [1, 3]), null);
  assert.equal(unitChange([5], [5]), null);
  assert.equal(unitChange([5], [5, 5]), null);
});

test("replies: a schema tells a gone field without a design", () => {
  const reply = (key) => ({ type: "object", $defs: { Body: { type: "object", properties: { [key]: { type: "number" } } } }, properties: { bodies: { anyOf: [{ type: "null" }, { type: "array", items: { $ref: "#/$defs/Body" } }] } } });
  assert.equal(schemaHas(reply("volume_mm3"), "bodies[].volume_mm3"), true);
  assert.equal(schemaHas(reply("volume"), "bodies[].volume_mm3"), false);
  assert.equal(schemaHas({ type: "object", properties: { bodies: {} } }, "bodies[].volume_mm3"), null);
  assert.equal(schemaHas(null, "x"), null);
  const d = (key) => readDescriptions([{ id: "document.inspect", input: null, output: reply(key) }]);
  assert.deepEqual(compareOutputs(lessons, d("volume_mm3"), d("volume")).map((f) => [f.level, f.field, f.at]), [["possible", "inspect.bodies[].volume_mm3", ["pull/raise"]]]);
});

test("replies: a new field that slim.rs would read whole", () => {
  const remarks = slimRemarks({ plate }, { plate: { inspect: { ...plate.inspect, history: "x".repeat(20), units: "mm" } } }, { design: ["units"], sketch: [] });
  assert.equal(remarks.length, 1);
  assert.match(remarks[0], /new field "history" \(22 characters here\)/);
});

test("replies: a new field inside a list counts all of it, once", () => {
  const curves = (more) => ({ d: { inspect: {}, sketches: [{ id: 1, curves: [{ id: "l1", ...more }, { id: "l2", ...more }] }] } });
  const remarks = slimRemarks(curves({}), curves({ shape: { knots: [1, 2] }, start: "p1" }), { design: [], sketch: ["start"] });
  assert.equal(remarks.length, 1);
  assert.match(remarks[0], /sketch\.inspect has a new field "curves\[\]\.shape" \(30 characters here\)/);
  // A design only the new version builds has nothing to compare with.
  assert.deepEqual(slimRemarks({}, curves({ shape: 1 }), { design: [], sketch: [] }), []);
});

test("replies: a name slim.rs passes over that a check reads", () => {
  assert.deepEqual(hiddenBySlim({ design: ["units"], sketch: ["points"] }), []);
  assert.deepEqual(hiddenBySlim({ design: ["marker"], sketch: ["dof"] }), ["inspect.marker", "sketches[].dof"]);
});

test("replies: whether a drawing is open is told by the description of the list", () => {
  const drawings = [{ id: "sheet", number: 1, steps: [{ id: "s", check: { kind: "drawing", views: { base: { min: 1 } } } }] }];
  const d = (key) => readDescriptions([{ id: "drawing.list", input: null, output: { type: "object", properties: { drawings: { type: "array", items: { type: "object", properties: { [key]: { type: "boolean" } } } } } } }]);
  assert.deepEqual(compareOutputs(drawings, d("open"), d("active")).map((f) => [f.command, f.field, f.at]), [["drawing.list", "drawings.drawings[].open", ["sheet/s"]]]);
  // The camera is read by our own build's panel, and no replay has one.
  const turned = [{ id: "look", number: 1, steps: [{ id: "s", check: { kind: "camera_moved", min_deg: 20 } }] }];
  const camera = (...keys) => readDescriptions([{ id: "view.camera", input: null, output: { type: "object", properties: { camera: { type: "object", properties: Object.fromEntries(keys.map((k) => [k, { type: "number" }])) } } } }]);
  assert.deepEqual(compareOutputs(turned, camera("yaw", "pitch"), camera("yaw", "tilt")).map((f) => [f.level, f.command, f.field, f.at]), [["possible", "view.camera", "view.camera.pitch", ["look/s"]]]);
});

const NOTES = `**Highlights**
- New tools:
  - Surface Pull takes two faces ([#1](https://example.com/1)).
  - Hole: the depth is remembered ([#2](https://example.com/2), thanks @someone).
- Changed behaviour:
  - \`solid.pull\` no longer joins by itself ([#3](https://example.com/3)).
  - Printing is faster.
Thanks to Hole and Pull
`;

test("release notes: lines that name what the lessons use, changes first", () => {
  const terms = termsOf(lessons, used, readDescriptions(old));
  assert.deepEqual(terms.get("Height"), ["pull/raise"]);
  assert.deepEqual(terms.get("Hole"), ["drill/hole"]);
  const hits = scanNotes(NOTES, terms, ["Surface Pull"]);
  assert.deepEqual(hits.map((h) => [h.line, h.terms.map((t) => t.term)]), [[6, ["solid.pull"]], [4, ["Hole"]]]);
  assert.equal(hits[0].heading, "Changed behaviour");
  assert.equal(hits[1].text, "Hole: the depth is remembered.");
});

test("the report: sure first, then what to play, and the exit code", () => {
  const sides = { before: "1.0.0", after: "1.1.0" };
  const findings = [
    { level: "possible", kind: "default-changed", command: "solid.hole", at: ["drill/hole"], proof: "replay", say: "a default" },
    { level: "sure", kind: "parameter-gone", command: "solid.pull", at: ["pull/raise"], proof: "replay", say: "a parameter" },
  ];
  const r = makeReport({ lessons, findings, sides, cli: "/opt/new/solidcraft-cli" });
  assert.equal(r.exit, 1);
  assert.deepEqual(r.at_risk.map((l) => [l.id, l.level]), [["pull", "sure"], ["drill", "possible"]]);
  assert.deepEqual(r.replay, ["SOLIDCRAFT_CLI=/opt/new/solidcraft-cli node tools/replay-lessons.mjs"]); // every lesson, so none is named
  const text = reportText(r);
  assert.ok(text.indexOf("solid.pull") < text.indexOf("solid.hole"));
  assert.match(text, /lesson 1 pull: raise/);
  const one = makeReport({ lessons, findings: findings.slice(0, 1), sides });
  assert.equal(one.exit, 0);
  assert.match(one.replay[0], /replay-lessons\.mjs drill$/);
  assert.match(reportText(makeReport({ lessons, findings: [], sides })), /\nNothing we use changed\.\n/);
});

test("the tool: exit code 0, 1 and 2, with the real lessons and two described versions", () => {
  const dir = mkdtempSync(join(tmpdir(), "learn-new-version-test-"));
  try {
    const save = (version, ids) => {
      const file = join(dir, `${version}.json`);
      writeFileSync(file, JSON.stringify({ version, commands: ids.map((id) => ({ id, label: id, params: "", input: null, output: null })), replies: {}, failed: {}, designs: false, groups: null }));
      return file;
    };
    const built = (version, volume, designs) => {
      const file = join(dir, `${version}-built.json`);
      const replies = { plate: { inspect: { bodies: [{ volume_mm3: volume }] } } };
      const commands = ["solid.extrude"].map((id) => ({ id, label: id, params: "", input: null, output: null }));
      writeFileSync(file, JSON.stringify({ version, commands, replies, failed: {}, designs, groups: null }));
      return file;
    };
    const run = (...args) => spawnSync(process.execPath, [resolve("tools/new-version.mjs"), ...args], { encoding: "utf8" });
    const [a, b, c] = [save("1.0.0", ["solid.extrude", "solid.hole"]), save("1.1.0", ["solid.extrude", "solid.hole"]), save("2.0.0", ["solid.hole"])];
    const same = run(a, b);
    assert.equal(same.status, 0, same.stderr);
    assert.match(same.stdout, /Nothing we use changed/);
    const gone = run(a, c, "--json");
    assert.equal(gone.status, 1, gone.stderr);
    const report = JSON.parse(gone.stdout);
    assert.ok(report.findings.some((f) => f.command === "solid.extrude" && f.kind === "command-gone" && f.lessons.length > 1));
    assert.equal(run(a).status, 2);
    // Every design is the same made-up one on both sides, then another on one side.
    const plan = (n) => ({ plate: [{ command: "solid.extrude", params: { distance: n } }] });
    const unit = run(built("1.0.0", 4800, plan(6)), built("1.1.0", 4.8, plan(6)), "--json");
    assert.equal(unit.status, 1, unit.stderr);
    assert.ok(JSON.parse(unit.stdout).findings.some((f) => f.kind === "field-unit"));
    const other = run(built("1.0.0", 4800, plan(6)), built("1.1.0", 4.8, plan(9)), "--json");
    assert.equal(other.status, 0, other.stderr);
    assert.ok(JSON.parse(other.stdout).unchecked.some((u) => u.startsWith("the small designs plate: they changed")));
    assert.equal(run(a, join(dir, "missing.json")).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
