import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { describe, drawingTools, entryOf, goalOf, leftOut } from "../tools/challenge.mjs";

const lessons = loadLessons();
const file = JSON.parse(fs.readFileSync(new URL("../content/challenges.json", import.meta.url), "utf8"));

test("every lesson has a challenge or a reason for having none", () => {
  for (const lesson of lessons) {
    const why = leftOut(lesson);
    assert.equal(file.left_out[lesson.id] ?? null, why, lesson.id);
    assert.equal(lesson.id in file.lessons, !why, lesson.id);
  }
  assert.equal(Object.keys(file.lessons).length + Object.keys(file.left_out).length, lessons.length, "no lesson is gone from the course and still in the file");
});

test("what is offered can be shown and compared", () => {
  for (const [id, one] of Object.entries(file.lessons)) {
    assert.ok(!/NaN|undefined|null/.test(JSON.stringify(one)), id);
    if (one.todo.length) continue;
    assert.ok(one.goal && one.sizes.length && one.tools.length, id);
    assert.ok(one.shape.bodies.length > 0, id);
    for (const b of one.shape.bodies) assert.ok(b.volume > 0 && b.box.every((side) => side > 0), id);
  }
});

const lesson = { id: "x", number: 9, title: "Capstone: desk hook", summary: "Build a desk hook. Then hang something on it.", steps: [{ demo: [{ command: "solid.box" }, { command: "solid.hole" }] }] };
const seen = {
  inspect: {
    timeline: [{ id: 1, type: "BoxFeature", name: "Box1" }, { id: 2, type: "HoleFeature", name: "Hole1" }],
    bodies: [{ name: "Body1", closed: true, volume_mm3: 11717.2566, bbox: { min: [0, 0, 0], max: [40, 30, 10] }, center_of_mass: [20.2413, 14.8793, 5] }],
  },
  holes: { holes: [{ body: "Body1", diameter: 6, center: [10, 20, 10], axis: [0, 0, -1], through: true, depth: 10 }] },
  sketches: [],
  definitions: [
    { id: 1, type_name: "BoxFeature", name: "Box1", definition: { corner: [0, 0, 0], length: "40 mm", width: "30 mm", height: "10 mm" }, inputs: [] },
    { id: 2, type_name: "HoleFeature", name: "Hole1", definition: {}, inputs: [] },
  ],
};

test("sizes come from the finished part", () => {
  const { sizes, todo } = describe(seen, lesson);
  assert.deepEqual(sizes, ["Outside: 40 wide, 30 deep and 10 high. All sizes are in mm.", "Hole 6 across, right through, seen from the top: 10 from the left, 20 from the front."]);
  assert.deepEqual(todo, []);
});

test("an entry has the goal, the tools and the shape", () => {
  const one = entryOf(lesson, seen);
  assert.equal(one.goal, "Build a desk hook.");
  assert.deepEqual(one.tools, [{ tool: "Box", makes: "BoxFeature" }, { tool: "Hole", makes: "HoleFeature" }]);
  assert.deepEqual(one.shape.bodies[0].box, [40, 30, 10]);
  assert.deepEqual(one.shape.bodies[0].holes[0].at, [-10, 5, 0]);
});

test("words a person wrote stay, and the shape is still renewed", () => {
  const before = { by_hand: ["goal", "sizes"], goal: "A hook for the desk.", sizes: ["40 x 30 x 10."], todo: [], notes: ["goal: old", "old"], shape: { bodies: [] } };
  const one = entryOf(lesson, seen, before);
  assert.equal(one.goal, before.goal);
  assert.deepEqual(one.sizes, before.sizes);
  assert.deepEqual(one.by_hand, before.by_hand);
  assert.equal(one.shape.bodies.length, 1);
  assert.deepEqual(one.notes, []);
});

test("a goal is about the part, not about the lesson's other work", () => {
  assert.equal(goalOf(lesson).goal, "Build a desk hook.");
  assert.equal(goalOf({ ...lesson, summary: "Build a desk hook, then inspect it." }).goal, "Make a desk hook.");
  assert.equal(goalOf({ ...lesson, title: "Capstone: egg cup", summary: "We use many tools." }).goal, "Make an egg cup.");
  assert.equal(goalOf({ ...lesson, title: "Shells", summary: "We use many tools." }).goal, 'Make the part from the lesson "Shells" again.');
});

test("a drawing the demo throws away needs no tools", () => {
  const actions = ["sketch.create", "sketch.line", "sketch.cancel", "sketch.create", "sketch.circle.center", "sketch.circle.center", "sketch.dimension"].map((command) => ({ command }));
  assert.deepEqual(drawingTools(actions), [["Circle", "Dimension"]]);
});
