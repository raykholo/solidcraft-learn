// The checker for names, with small made-up lessons and a small made-up app; at the end the real names.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Names, acts, checkAll, checkLesson, checkPicture, closest, line, reference, same } from "../tools/lib/app-names.mjs";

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
  elsewhere: [{ from: "browser.rs", labels: ["Bodies", "History"] }],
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

test("the number on a button is the line that names it", () => {
  const lines = ["Click the Model tab.", "Click Tube.", "Click OK."];
  const picture = (p) => found("solid.tube", lines, { picture: p }).filter((f) => f.where === "picture");
  assert.deepEqual(picture({ button: "solid.tube", numbers: [2] }), []);
  const [f] = picture({ button: "solid.tube" });
  assert.equal(f.level, "sure");
  assert.equal(f.has, "line 2 names it");
  // Without a button of its own, the picture shows the one of the demo's command.
  assert.equal(picture({})[0].has, "line 2 names it");
  // In a menu it has no number.
  assert.deepEqual(picture({ menu: ["panel:MODEL:CREATE"], button: "dropdown:solid.tube" }), []);
});

test("a picture's menu, and its button on the tab it names", () => {
  const all = [];
  const step = (picture) => ({ id: "one", do: [{ text: "Click Tube." }], demo: [{ command: "solid.tube", params: {} }], picture });
  const add = (level, name, has) => all.push([level, name, has]);
  checkPicture(names, step({ menu: ["panel:MODEL:MAKE"], button: "dropdown:solid.tube" }), add);
  checkPicture(names, step({ menu: ["panel:MODEL:MODIFY"], button: "dropdown:solid.tube" }), add);
  checkPicture(names, step({ tab: "TOOLS", button: "solid.tube" }), add);
  assert.deepEqual(all.map(([level, name]) => [level, name]), [["sure", "menu panel:MODEL:MAKE"], ["sure", "button dropdown:solid.tube"], ["sure", "button solid.tube"]]);
});

test("a picture's rows for a command whose box isn't in the list are not passed over", () => {
  const [f] = found("tools.gauge", ["Click the Tools tab.", "Click Gauge."], { picture: { button: false, box: ["Scale"] } });
  assert.equal(f.level, "look");
  assert.match(f.has, /weren't checked/);
});

test("fields are found in every way a line can ask for them", () => {
  const field = (text) => words(found("solid.tube", ["Click Tube.", text]));
  assert.deepEqual(field("Type 10 for Girth."), ["Girth"]);
  assert.deepEqual(field("Type 2.5 in Girth and click OK."), ["Girth"]);
  assert.deepEqual(field("For Girth, click the rim."), ["Girth"]);
  assert.deepEqual(field("Change Girth to 4."), ["Girth"]);
  assert.deepEqual(field("Check that Girth says 4."), ["Girth"]);
  assert.deepEqual(field("Leave Girth at the 2 mm it has."), ["Girth"]);
  assert.deepEqual(field("Type 10 for Width."), []);
  assert.deepEqual(field("Set Height 5, Width 20 and Operation Join, then click OK."), []);
});

test("a numbered field the dialog lacks isn't taken for the one without a number", () => {
  assert.deepEqual(words(found("solid.tube", ["Click Tube.", "Set Width 3 to 5."])), ["Width 3"]);
});

test("one unknown value doesn't hide the field after it", () => {
  assert.deepEqual(words(found("solid.tube", ["Click Tube.", "Set Operation to Merge and Girth to 5."])), ["Operation: Merge", "Girth"]);
});

test("hints: the closing button, an old feature, and another tool's box", () => {
  const hint = (text, command = "solid.push", first = "Click Push.") => found(command, [first], { hints: [text] });
  const [f] = hint("Set Distance to 3, then click OK.");
  assert.deepEqual([f.level, f.words, f.where], ["likely", "OK", "hint 1"]);
  assert.deepEqual(hint("Set Distance to 3, then click Done."), []);
  assert.deepEqual(hint("One left out? Double-click its icon in History, then click OK."), []);
  assert.deepEqual(hint("No part yet? Click Tube, set Width to 3 and click OK."), []);
});

test("a hint may choose something first and then use the field it shows", () => {
  assert.deepEqual(found("solid.tube", ["Click Tube."], { hints: ["Set Operation to Cut, then click the Targets box."] }), []);
  assert.equal(found("solid.tube", ["Click Tube."], { hints: ["Click the Targets box."] })[0].level, "likely");
});

test("a hint with the whole way is walked from the start of the step", () => {
  assert.deepEqual(found("tools.gauge", ["Click the Tools tab.", "Click Gauge."], { hints: ["On the Tools tab, click Gauge."] }), []);
  const [f] = found("solid.knob", ["Click the word Create, then Knob."], { hints: ["On the Model tab, open Modify and click Knob."] });
  assert.equal(f.where, "hint 1");
  assert.match(f.has, /in the menu under "Create"/);
});

test("a touchpad's own hint doesn't undo what the step did", () => {
  const two = lesson("tools.gauge", ["Click the Tools tab."], { touchpad: { hints: ["Use two fingers."] } });
  two.steps[0].demo = [];
  two.steps.push({ id: "two", title: "two", do: [{ text: "Click Gauge." }], demo: [{ command: "tools.gauge", params: {} }] });
  assert.deepEqual(checkLesson(names, two), []);
});

test("a button in the wrong tab is said once, not in every step after it", () => {
  const two = lesson("tools.gauge", ["Click Gauge."]);
  two.steps.push({ ...two.steps[0], id: "two" });
  assert.deepEqual(checkLesson(names, two).map((f) => f.step), ["one"]);
});

test("a claim about two tabs needs both, and one about an unknown name is worth a look", () => {
  const claim = (text) => found("solid.tube", ["Click Tube."], { hints: [text] });
  assert.deepEqual(words(claim("Tube is on the Tools tab and on the Model tab.")), ["Tube on the Tools tab"]);
  assert.deepEqual(words(claim("Knob is the word with a small arrow on the Tools tab.")), ["Knob on the Tools tab"]);
  assert.deepEqual(claim("Sprocket is on the Model tab.").map((f) => [f.level, f.words]), [["look", "Sprocket"]]);
  assert.deepEqual(claim("It is on the Model tab."), []);
});

test("the demo's own words don't make a field name the lesson's", () => {
  const made = lesson("solid.tube", ["Click Tube.", "Now the Girth is right."]);
  made.steps[0].demo[0].params = { girth: 5, mode: "girth" };
  assert.deepEqual(words(checkLesson(names, made)), ["Girth"]);
  made.steps[0].demo[0].params = { name: "Girth" };
  assert.deepEqual(checkLesson(names, made), []);
});

test("an old feature opened by its place in History has its own box", () => {
  const made = lesson("solid.push", ["Click Push.", "Click Done."]);
  made.steps.push({ id: "two", title: "two", do: [{ text: "Double-click the first icon in History." }, { text: "Set Girth to 4." }, { text: "Click OK." }], demo: [{ command: "timeline.edit", params: { feature: { $feature: "1" } } }] });
  assert.deepEqual(checkLesson(names, made).map((f) => [f.step, f.words]), [["two", "Girth"]]);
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

test("OK or Done is right where the box has one of them, and a then OK is no field", () => {
  const found = (id, line) => checkLesson(new Names(data), lesson(id, [line]));
  assert.deepEqual(found("solid.move", "Click OK or Done.").filter((f) => f.level === "sure"), []);
  assert.equal(found("solid.move", "Click OK.").filter((f) => f.level === "sure").length, 1);
  assert.deepEqual(found("solid.box", "Set X 3, Y -1 and Z -4, then OK.").filter((f) => f.words === "OK"), []);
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
