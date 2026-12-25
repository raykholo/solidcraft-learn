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

/** What one made-up part of this size tells, from its steps. */
const told = (size, { definitions = [], sketches = [], holes = [], demo = [], ...more }) =>
  describe(
    { inspect: { timeline: [], bodies: [{ name: "Body1", closed: true, volume_mm3: 1, bbox: { min: [0, 0, 0], max: size } }] }, holes: { holes }, sketches, definitions: definitions.map((d, i) => ({ id: i + 1, name: `Step${i + 1}`, inputs: [], ...d })), ...more },
    { ...lesson, steps: [{ demo }] },
  );
const inputs = (values) => Object.entries(values).map(([label, expression]) => ({ label, expression }));
const flat = (id, height, curves, area) => ({ id, world_plane: { origin: [0, 0, height], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }, curves, profiles: area ? [{ area_mm2: area }] : [] });
const path = (...corners) => corners.slice(1).map((to, i) => ({ id: `l${i + 1}`, type: "line", start_at: corners[i], end_at: to }));
const COUNTED = "The numbers in brackets are counted from the left and from the front.";

test("a screw hole keeps its cone when the app lists it without one, also in a copy", () => {
  const at = (x) => ({ body: "Body1", diameter: 5, center: [x, 10, 6], axis: [0, 0, -1], through: true, depth: 6 });
  const demo = [{ command: "solid.hole", params: { position: [10, 10, 6], diameter: 5, type: "countersink", cs_diameter: 10, cs_angle: 90 } }];
  const { sizes } = told([50, 20, 6], { holes: [at(10), at(40)], demo });
  assert.equal(sizes[1], `2 times hole 5 across with a cone 10 across at 90°, right through, from the top: at (10, 10) and (40, 10). ${COUNTED}`);
});

test("two ribs from one drawing are two lines", () => {
  const rib = { type_name: "RibFeature", definition: { sketch: "s" }, inputs: inputs({ Thickness: "1 mm" }) };
  const curves = [5, 15].map((y, i) => ({ id: `l${i + 1}`, type: "line", start_at: [5, y], end_at: [25, y] }));
  const demo = ["l1", "l2"].map((id) => ({ command: "solid.rib", params: { curves: [id] } }));
  const { sizes } = told([30, 20, 10], { definitions: [rib, rib], sketches: [flat("s", 2, curves)], demo });
  assert.deepEqual(sizes.slice(1), [5, 15].map((y) => `Thin wall 1 thick along a line, seen from the top: line from (5, ${y}) to (25, ${y}). The line lies 2 from the bottom. ${COUNTED}`));
});

const pulled = { type_name: "ExtrudeFeature", definition: { sketch: "s", profiles: { type: "all" }, extent: { direction: "positive", distance: "4 mm" } } };

test("half a circle says which way it bends", () => {
  const [a, b, , d] = path([0, 0], [20, 0], [20, 10], [0, 10], [0, 0]);
  const arch = [a, b, { id: "a1", type: "arc", radius: 10, start_at: [20, 10], end_at: [0, 10], center_at: [10, 10] }, d];
  const { sizes, notes } = told([20, 20, 4], { definitions: [pulled], sketches: [flat("s", 0, arch)] });
  assert.equal(sizes[1], `Solid, seen from the top: shape from (0, 0) to (20, 0), (20, 10), bent with radius 10 around (10, 10) through (10, 20) to (0, 10), (0, 0). It goes the whole way from bottom to top. ${COUNTED}`);
  assert.deepEqual(notes, []);
});

test("where no line runs into the bend, the area tells the way, and without it a person is asked", () => {
  const lines = path([0, 0], [20, 0], [20, 15], [15, 15], [5, 15], [0, 15], [0, 0]);
  const notched = lines.map((c, i) => (i === 3 ? { id: "a1", type: "arc", radius: 5, start_at: [15, 15], end_at: [5, 15], center_at: [10, 15] } : c));
  const known = told([20, 15, 4], { definitions: [pulled], sketches: [flat("s", 0, notched, 300 - 12.5 * Math.PI)] });
  assert.match(known.sizes[1], /\(15, 15\), bent with radius 5 around \(10, 15\) through \(10, 10\) to \(5, 15\)/);
  assert.deepEqual(known.notes, []);
  const unknown = told([20, 15, 4], { definitions: [pulled], sketches: [flat("s", 0, notched)] });
  assert.deepEqual(unknown.notes, ['Extrude "Step1": say which way the bend goes.']);
});

test("a row at a slant says how far each copy moves", () => {
  const { sizes } = told([30, 10, 30], { definitions: [{ type_name: "RectangularPatternFeature", definition: { features: [9], pattern: { count1: "3", spacing1: "5 mm", dir1: [3, 0, 4] } } }] });
  assert.equal(sizes[1], "3 equal copies in a row, each 3 further right and 4 further up than the one before.");
});

test("copies stand with the one step they repeat, and several steps wait for a person", () => {
  const sketches = [flat("s", 0, path([0, 2], [6, 2], [6, 8], [0, 8], [0, 2]))];
  const row = (features) => ({ type_name: "RectangularPatternFeature", definition: { features, pattern: { count1: "3", spacing1: "12 mm", dir1: [1, 0, 0] } } });
  const one = told([30, 10, 4], { definitions: [pulled, row([1])], sketches });
  assert.deepEqual(one.sizes.slice(1), ["Solid, seen from the top: rectangle 6 x 6, right at the left and in the middle from front to back. It goes the whole way from bottom to top. 3 of these in a row, going to the right, 12 from one to the next."]);
  assert.deepEqual(one.notes, []);
  const two = told([30, 10, 4], { definitions: [pulled, pulled, row([1, 2])], sketches });
  assert.equal(two.sizes.at(-1), "3 equal copies in a row, going to the right, 12 from one to the next.");
  assert.deepEqual(two.notes, ['Rectangular Pattern "Step3": say what is repeated.']);
});

test("the sides of a sheet at the top are bent down", () => {
  const { sizes } = told([40, 20, 12], {
    definitions: [
      { type_name: "BaseFlangeFeature", definition: { sketch: "s", rule: "Thin" } },
      { type_name: "EdgeFlangeFeature", definition: { edges: [[37, 10, 12]] }, inputs: inputs({ Angle: "70 deg", Height: "15 mm" }) },
    ],
    sketches: [flat("s", 10, path([3, 0], [37, 0], [37, 20], [3, 20], [3, 0]))],
    sheet_rules: { rules: [{ rule: { name: "Thin" }, values: { thickness: 2, bend_radius: 1 } }] },
  });
  assert.deepEqual(sizes.slice(1), [
    "Sheet metal 2 thick, bends with radius 1.",
    "The flat sheet at the top, seen from the top: rectangle 34 x 20, in the middle from left to right and in the middle from front to back.",
    "Side bent down by 70°, 15 long, at the right (position: inside).",
  ]);
});

test("a thread says at which end it starts", () => {
  const { sizes, notes } = told([10, 10, 20], {
    definitions: [{ type_name: "ThreadFeature", definition: { designation: "M10" }, inputs: inputs({ Length: "8 mm" }) }],
    demo: [{ command: "solid.thread", params: { from: [5, 5, 0] } }],
  });
  assert.equal(sizes[1], "M10 thread, 8 long, starting at the bottom, really cut, not only marked.");
  assert.deepEqual(notes, []);
});

test("a round edge that is not around the part's middle is named by its place", () => {
  const { sizes } = told([30, 10, 20], { definitions: [{ type_name: "FilletFeature", definition: { edges: [[30, 5, 8]] }, pick_names: { edge_refs: [{ dir: [0, 0, 0] }] }, inputs: inputs({ Radius: "1 mm" }) }] });
  assert.equal(sizes[1], "Round edges, radius 1: the round edge that passes right at the right, in the middle from front to back and 8 from the bottom.");
});

test("a mirror of single steps waits for a person's words", () => {
  const { todo } = told([30, 10, 20], { definitions: [{ type_name: "MirrorFeature", definition: { features: [9], plane: { name: "YZ" } } }] });
  assert.deepEqual(todo, ['Mirror "Step1": say what is mirrored, and where the mirror stands.']);
});
