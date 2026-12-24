// The cases for lessons 71 to 88 that tools/break-lessons.mjs plays in real SolidCraft: here only what can be told
// without it. Names and places in History that fit the lessons, and the cures LANE-NOTES.md proposes.
import test from "node:test";
import assert from "node:assert/strict";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";
import { placeRefs } from "../presenter/lib/session.mjs";
import { MISTAKES as OLD_MISTAKES } from "../tools/mistakes.mjs";
import { OTHER_WAYS as OLD_WAYS } from "../tools/other-ways.mjs";
import { MISTAKES } from "../tools/cases/mistakes-71-88.mjs";
import { OTHER_WAYS } from "../tools/cases/other-ways-71-88.mjs";

const all = loadLessons();
const lessons = all.filter((l) => l.number >= 71 && l.number <= 88);
const edits = (step) => (step.demo ?? []).filter((a) => a.command).map(({ command, params }) => [command, params ?? {}]);
const judged = (step) => step.check && !step.auto && edits(step).length > 0 && !/^camera/.test(step.check.kind ?? "");

/** Every case of a file: where it stands, its lesson and step, and its commands. A text instead of cases has none. */
const cases = (file) =>
  Object.entries(file).flatMap(([id, steps]) =>
    Object.entries(steps).flatMap(([stepId, own]) =>
      typeof own === "string" ? [] : Object.entries(own).map(([label, demo]) => {
        const lesson = all.find((l) => l.id === id);
        return { where: `${id}/${stepId}: ${label}`, lesson, index: lesson?.steps.findIndex((s) => s.id === stepId) ?? -1, demo };
      })));
const both = [...cases(MISTAKES), ...cases(OTHER_WAYS)];

test("every case names a judged step of lessons 71 to 88", () => {
  for (const file of [MISTAKES, OTHER_WAYS]) {
    for (const [id, steps] of Object.entries(file)) {
      const lesson = lessons.find((l) => l.id === id);
      assert.ok(lesson, id);
      for (const stepId of Object.keys(steps)) assert.ok(lesson.steps.some((s) => s.id === stepId && judged(s)), `${id}/${stepId}`);
    }
  }
});

test("every judged step has its cases in exactly one of the two files", () => {
  const wrong = [];
  for (const lesson of lessons) {
    for (const step of lesson.steps.filter(judged)) {
      for (const [kind, older, newer] of [["wrong answer", OLD_MISTAKES, MISTAKES], ["other right way", OLD_WAYS, OTHER_WAYS]]) {
        const n = [older, newer].filter((file) => file[lesson.id]?.[step.id] !== undefined).length;
        if (n !== 1) wrong.push(`${lesson.id}/${step.id}: ${kind} in ${n} files`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test("a case is a list of commands, and not the demo again", () => {
  for (const { where, lesson, index, demo } of both) {
    assert.ok(Array.isArray(demo) && demo.length > 0, where);
    for (const [command, params] of demo) assert.ok(typeof command === "string" && params !== null && typeof params === "object", where);
    assert.notDeepEqual(demo, edits(lesson.steps[index]), where);
  }
});

test("commands and parameters are ones that a demo or an older case uses", () => {
  const known = new Map();
  const learn = ([command, params]) => {
    if (!known.has(command)) known.set(command, new Set());
    for (const key of Object.keys(params)) known.get(command).add(key);
  };
  all.flatMap((l) => l.steps).flatMap(edits).forEach(learn);
  [...cases(OLD_MISTAKES), ...cases(OLD_WAYS)].flatMap((c) => c.demo).forEach(learn);
  const unknown = both.flatMap(({ where, demo }) =>
    demo.flatMap(([command, params]) => (known.has(command) ? Object.keys(params).filter((key) => !known.get(command).has(key)).map((key) => `${where}: ${command} ${key}`) : [`${where}: ${command}`])));
  assert.deepEqual(unknown, []);
});

// What takes a place in History: a sketch when it is opened, and whatever builds something.
const made = (demo) => demo.map(([command]) => command).filter((c) => c === "sketch.create" || /^(solid|construct)\./.test(c));
const madeBefore = (lesson, index) => made(lesson.steps.slice(0, index).flatMap(edits));

test("a place in History that a case names holds what the command wants", () => {
  for (const { where, lesson, index, demo } of both) {
    const history = madeBefore(lesson, index);
    for (const [command, params] of demo) {
      for (const place of placeRefs(params.sketch ?? null)) assert.equal(history[place - 1], "sketch.create", `${where}: place ${place}`);
      for (const place of placeRefs(params.features ?? null)) assert.match(history[place - 1] ?? "", /^solid\./, `${where}: place ${place}`);
      history.push(...made([[command, params]]));
    }
  }
});

test("another right way leaves the places the later demos name where they were", () => {
  for (const { where, lesson, index, demo } of cases(OTHER_WAYS)) {
    const before = madeBefore(lesson, index).length;
    const shift = made(demo).length - made(edits(lesson.steps[index])).length;
    if (!shift) continue;
    const named = lesson.steps.slice(index + 1).flatMap(edits).flatMap(([, params]) => placeRefs(params));
    assert.ok(named.every((place) => place <= before), `${where}: later demos name the places ${named.join(", ")}`);
  }
});

// The cures from LANE-NOTES.md that need no new field, on made-up designs: each tells the wrong work from the right.
const FRONT = { origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 0, 1] };
const flat = (z) => ({ origin: [0, 0, z], x_dir: [1, 0, 0], y_dir: [0, 1, 0] });
const line = (id, start_at, end_at) => ({ id, type: "line", start_at, end_at });
const drawing = (id, plane, curves) => ({ id, name: `Sketch${id}`, plane, curves, constraints: [], links: [], profiles: [{ curves: curves.map((c) => c.id), holes: [] }] });
const design = ({ sketches = [], bodies = [], timeline = [], open = null }) => ({ sketches, inspect: { active_sketch: open, bodies, timeline } });
const tells = (check, right, wrong) => {
  assert.deepEqual(evaluate(check, design(right), design({})), { ok: true, missing: [] });
  assert.equal(evaluate(check, design(wrong), design({})).ok, false);
};

test("two ends on the dot tell a side closed there from one closed at the front end", () => {
  const side = (last) => ({ open: 1, sketches: [drawing(1, FRONT, [
    line("l1", [0, 0], [90, 0]),
    line("l2", [90, 0], [90, 12]),
    line("l3", [90, 12], [50, 12]),
    { id: "a1", type: "arc", start_at: [50, 12], end_at: [0, 12], center_at: [25, 12], radius: 25 },
    line("l4", [0, 12], last),
  ])] });
  const check = { kind: "sketch", active: true, lines: { equals: 4 }, arcs: { equals: 1 }, profiles: { equals: 1 } };
  assert.equal(evaluate(check, design(side([90, 0])), design({})).ok, true, "without the points both pass");
  tells({ ...check, points: [[0, 0], [0, 0]] }, side([0, 0]), side([90, 0]));
});

const TRIANGLE = [line("l1", [0, 0], [9, 0]), line("l2", [9, 0], [0, 9]), line("l3", [0, 9], [0, 0])];

test("the height of the sheet tells a finished sketch from a canceled one with an older twin", () => {
  const older = drawing(1, flat(0), TRIANGLE);
  const check = { kind: "sketch", newest: true, lines: { equals: 3 } };
  assert.equal(evaluate(check, design({ sketches: [older] }), design({})).ok, true, "without the height the older one passes");
  tells({ ...check, plane: "XY", offset: 7 }, { sketches: [older, drawing(2, flat(7), TRIANGLE)] }, { sketches: [older] });
});

test("the number of sketches does so where both lie on the same sheet", () => {
  const sketch = (id) => ({ id, type: "Sketch" });
  tells({ kind: "feature", type: "Sketch", count: { equals: 2 } }, { timeline: [sketch(1), sketch(2)] }, { timeline: [sketch(1)] });
});

test("a box tells a part that grew to both sides from one beside the middle", () => {
  const part = (min, max) => ({ bodies: [{ volume_mm3: 12000, bbox: { min, max } }] });
  tells({ kind: "bodies", count: { equals: 1 }, boxes: [{ min: [0, -10, 0], max: [30, 10, 20] }] }, part([0, -10, 0], [30, 10, 20]), part([0, -20, 0], [30, 0, 20]));
});

test("the balance point tells a box open at the top from one open at the bottom", () => {
  const box = (z) => ({ bodies: [{ volume_mm3: 5000, center_of_mass: [20, 15, z] }] });
  tells({ kind: "bodies", count: { equals: 1 }, center_of_mass: { at: [null, null, 6], tolerance: 1.5 } }, box(6.8), box(14));
});

test("at least one fillet also accepts two made one after the other", () => {
  const fillets = (n) => ({ timeline: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: "FilletFeature" })) });
  tells({ kind: "feature", type: "FilletFeature", count: { min: 1 } }, fillets(2), fillets(0));
});
