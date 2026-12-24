// The checker for names, with small made-up lessons and a small made-up app; at the end the real names.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Names, acts, checkAll, checkLesson, closest, line, reference, same } from "../tools/lib/app-names.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));

const APP = {
  app: "9.9.9",
  source: { repository: "example", tag: "v9.9.9" },
  tabs: [
    { key: "MODEL", name: "Model", shown: "always", groups: [
      { key: "CREATE", name: "Create", buttons: ["solid.tube", "solid.push"], menu: ["solid.tube", "solid.push", "solid.knob"] },
      { key: "MODIFY", name: "Modify", buttons: ["solid.shift"], menu: ["solid.shift"] },
    ] },
    { key: "TOOLS", name: "Tools", shown: "always", groups: [
      { key: "LOOK", name: "Look", buttons: ["tools.gauge"], menu: ["tools.gauge"] },
    ] },
  ],
  commands: {
    "solid.tube": { name: "Tube" },
    "solid.push": { name: "Push Out", button: "Push" },
    "solid.knob": { name: "Knob" },
    "solid.shift": { name: "Shift Part" },
    "tools.gauge": { name: "Gauge" },
  },
  dialogs: {
    "solid.tube": { dialog: "TUBE", close: "OK", cancel: "Cancel", from: ["tube.rs"], fields: [
      { label: "Width", kind: "number", default: "10" },
      { label: "Height", kind: "number" },
      { label: "Operation", kind: "choice", choices: ["New Body", "Join", "Cut"], default: "New Body" },
      { label: "Targets", kind: "pick", when: { Operation: ["Join", "Cut"] } },
    ] },
    "solid.push": { dialog: "PUSH OUT", close: "Done", close_when_editing: "OK", repeat: "Apply", cancel: "Cancel", folded: ["Advanced"], from: ["push.rs"], fields: [
      { label: "Distance", kind: "number" },
      { label: "Taper", kind: "number", section: "Advanced" },
    ] },
  },
  windows: {},
  elsewhere: [{ from: "browser.rs", labels: ["Bodies"] }],
  same_as: {},
};
const names = new Names(APP);

/** A lesson with one step; `lines` are its do lines. */
const lesson = (command, lines, more = {}) => ({
  id: "made-up", number: 7, title: "a part", steps: [{ id: "one", title: "one", do: lines.map((text) => ({ text })), demo: [{ command, params: {} }], ...more }],
});
const found = (...args) => checkLesson(names, lesson(...args));
const words = (list) => list.map((f) => f.words);

test("a step that uses only what the app has gives no finding", () => {
  assert.deepEqual(found("solid.tube", ["Click Tube.", "Set Width to 20 and Height to 5.", "Click OK."]), []);
});

test("a field the dialog lacks is found, with what the dialog has instead", () => {
  const [f, ...rest] = found("solid.tube", ["Click Tube.", "Set Direction to Y, and Height to 5.", "Click OK."]);
  assert.equal(rest.length, 0);
  assert.equal(f.level, "sure");
  assert.equal(f.words, "Direction");
  assert.equal(f.where, "line 2");
  assert.match(f.has, /TUBE box has no such field/);
  assert.match(line(f), /^7 one, line 2: Direction → /);
});

test("a close name is offered", () => {
  assert.equal(closest("Widht", ["Height", "Width"]), "Width");
  assert.equal(closest("Zebra", ["Height", "Width"]), undefined);
  const [f] = found("solid.tube", ["Click Tube.", "Set Widths to 20."]);
  assert.match(f.has, /closest: "Width"/);
});

test("a choice the field doesn't offer is found", () => {
  const [f] = found("solid.tube", ["Click Tube.", "Set Operation to Merge."]);
  assert.equal(f.words, "Operation: Merge");
  assert.match(f.has, /New Body, Join or Cut/);
});

test("a field that shows only after a choice is found when the choice is missing", () => {
  const [f] = found("solid.tube", ["Click Tube.", "Click the Targets box."]);
  assert.equal(f.level, "likely");
  assert.match(f.has, /only when Operation is Join or Cut/);
  assert.deepEqual(found("solid.tube", ["Click Tube.", "Set Operation to Cut.", "Click the Targets box."]), []);
});

test("a field in a part that starts closed needs that part opened", () => {
  assert.match(found("solid.push", ["Click Push.", "Set Taper to 3."])[0].has, /under "Advanced"/);
  assert.deepEqual(found("solid.push", ["Click Push.", "Open Advanced.", "Set Taper to 3.", "Click Done."]), []);
});

test("the button that finishes: Done for a new feature, OK for an old one", () => {
  const [f] = found("solid.push", ["Click Push.", "Set Distance to 3.", "Click OK."]);
  assert.equal(f.level, "sure");
  assert.match(f.has, /closes with "Done"/);
  const edit = { demo: [{ command: "timeline.redefine", params: { command: "solid.push" } }] };
  assert.deepEqual(found("solid.push", ["Set Distance to 3.", "Click OK."], edit), []);
  assert.deepEqual(words(found("solid.push", ["Set Distance to 3.", "Click Done."], edit)), ["Done"]);
});

test("a button on another tab, and one that is only in a menu", () => {
  assert.match(found("tools.gauge", ["Click Gauge."])[0].has, /on the Tools tab, but "Model" is open/);
  assert.deepEqual(found("tools.gauge", ["Click the Tools tab.", "Click Gauge."]), []);
  assert.match(found("solid.knob", ["Click Knob."])[0].has, /in the menu under "Create"/);
  assert.deepEqual(found("solid.knob", ["Click the word Create, then Knob."]), []);
});

test("a tab that doesn't exist, and a claim about the wrong tab", () => {
  assert.deepEqual(words(found("tools.gauge", ["Click the Tooling tab."])), ["Tooling tab"]);
  const [f] = found("tools.gauge", ["Click the Tools tab.", "Click Gauge."], { hints: ["Gauge is on the Model tab."] });
  assert.equal(f.where, "hint 1");
  assert.match(f.has, /the Tools tab/);
});

test("a name nobody knows is only worth a look; a lesson's own names are not", () => {
  const [f] = found("solid.tube", ["Click Tube.", "Now the Sprocket is there."]);
  assert.deepEqual([f.level, f.words], ["look", "Sprocket"]);
  assert.deepEqual(found("solid.tube", ["Click Tube.", "Type Sprocket.", "Now the Sprocket is there."]), []);
});

test("a picture's button, field, box rows and numbers", () => {
  const does = ["Click Tube.", "Set Width to 20.", "Set Height to 5."];
  const picture = (p) => found("solid.tube", does, { picture: p }).filter((f) => f.where === "picture");
  assert.deepEqual(picture({ button: "solid.tube", box: ["Width", "Height"], numbers: [2, 3] }), []);
  assert.deepEqual(words(picture({ button: "solid.hose" })), ["button solid.hose"]);
  assert.deepEqual(words(picture({ field: "Girth" })), ['field "Girth"']);
  assert.deepEqual(words(picture({ box: ["Girth"], numbers: [2] })), ['box "Girth"']);
  const [f] = picture({ box: ["Height"], numbers: [2] });
  assert.equal(f.has, "line 3 names it");
});

test("a sentence is read as settings, in order", () => {
  const set = acts(names, "Set Width to 20 and Height to 5.").filter((a) => a.kind === "set");
  assert.deepEqual(set.map((a) => [a.name, a.value]), [["Width", "20"], ["Height", "5"]]);
});

test("spelling that doesn't matter", () => {
  assert.ok(same("Move / Copy", "Move/Copy"));
  assert.ok(same("−Y", "-Y"));
  assert.ok(same("Targets (optional)", "Targets"));
  assert.ok(!same("Width", "Height"));
});

test("the surest findings come first", () => {
  const all = checkAll(names, [lesson("solid.knob", ["Click Knob."]), lesson("solid.tube", ["Click Tube.", "Set Girth to 2."])]);
  assert.deepEqual(all.map((f) => f.level), ["sure", "likely"]);
});

test("the reference names tabs, fields and the last button", () => {
  const text = reference(APP);
  assert.match(text, /# SolidCraft names \(9\.9\.9\)/);
  assert.match(text, /\*\*Create\*\*: Tube, Push\. Menu: Tube, Push Out, Knob\./);
  assert.match(text, /\*\*Targets\*\* \(pick; when Operation is Join or Cut\)/);
  assert.match(text, /Ends with \*\*Done\*\* \(\*\*OK\*\* when an old feature is edited\)/);
});

const data = read("content/app-names.json");
const lessons = fs.readdirSync(path.join(root, "content/lessons")).filter((f) => f.endsWith(".json")).map((f) => read(`content/lessons/${f}`));

test("the app's names cover every command the lessons use, for the version the lessons are for", () => {
  assert.equal(data.app, fs.readFileSync(path.join(root, ".solidcraft-version"), "utf8").trim());
  const used = new Set(lessons.flatMap((l) => l.steps.flatMap((s) => (s.demo ?? []).map((d) => d.command).filter(Boolean))));
  assert.deepEqual([...used].filter((id) => !data.commands[id] && !data.no_button[id] && !data.commands[data.same_as[id]]), []);
});

test("docs/ui-reference.md is the one written from the names", () => {
  assert.equal(fs.readFileSync(path.join(root, "docs/ui-reference.md"), "utf8"), reference(data));
});

test("the cylinder box has no Direction", () => {
  const made = lesson("solid.cylinder", ["Set Direction to Y, and Y to -10."]);
  assert.ok(checkLesson(new Names(data), made).some((f) => f.words === "Direction" && f.level === "sure"));
});
