// What a beginner plausibly does instead in lessons 31 to 50, step by step, for tools/break-lessons.mjs, in the
// same shape as ../mistakes.mjs: only steps that file doesn't have. Every one must be refused. Some are not yet:
// LANE-NOTES.md lists the checks that by their code would accept one, and what would cure them.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const line = (...points) => ["sketch.line", { points }];
const box = (x, y, z, length, width, height, more = {}) => ["solid.box", { corner: [x, y, z], length, width, height, ...more }];
const cylinder = (base, diameter, height, operation = "new", more = {}) => ["solid.cylinder", { base, diameter, height, operation, ...more }];
const extrude = (params) => ["solid.extrude", params];
const hole = (position, diameter, more = {}) => ["solid.hole", { position, diameter, ...more }];
const parts = (...bodies) => ["component.from_bodies", { bodies }];
const held = (occurrence, grounded) => ["occurrence.ground", { occurrence, grounded }];
const undo = ["edit.undo", {}];
const canceled = { "canceled instead of finished": [["sketch.cancel", {}]] };

// Lesson 32
const post = (base, more = {}) => cylinder(base, 2, 4, "new", { axis: "Z", ...more });
// Lesson 33
const boss = (position) => ["plastic.boss", { position, diameter: 6, height: 12, hole_diameter: 3 }];
const snap = (position, hook = [0, -1, 0]) => ["plastic.snap_fit", { position, direction: [0, 0, 1], hook, length: 16, thickness: 1, width: 6, catch_depth: 1, catch_length: 2 }];
// Lesson 34
const Z_UP = { z: [0, 0, 1], x: [1, 0, 0] };
const largePivot = (more) => ["joint.create", { type: "revolute", a: { occurrence: "Spur Gear M1 Z40", point: [0, 0, 4], ...Z_UP }, b: { occurrence: "Body1", point: [30, 0, 4], ...Z_UP }, flip: true, name: "Large pivot", ...more }];
const smallPivot = (more) => ["joint.as_built", { type: "revolute", a: "Spur Gear M1 Z20", b: "Body1", at: { point: [0, 0, 4], ...Z_UP }, name: "Small pivot", ...more }];

export const MISTAKES = {
  "direct-edits": {
    box: { "20 long, 40 wide": [box(0, 0, 0, 20, 40, 10)], "around the dot": [box(-20, -10, 0, 40, 20, 10)], "10 long, 40 high": [box(0, 0, 0, 10, 20, 40)] },
    hole: {
      "15 and 10 the other way round": [hole([10, 15, 10], 6)],
      "15 from the right end": [hole([25, 10, 10], 6)],
      "in the side facing you": [hole([15, 0, 5], 6)],
      "only 5 mm deep": [hole([15, 10, 10], 6, { depth: 5 })],
    },
    lengthen: {
      "the short end on the left": [["solid.press_pull", { face: [0, 10, 5], distance: 10 }]],
      "the top": [["solid.press_pull", { face: [30, 5, 10], distance: 10 }]],
      "pushed in, not pulled out": [["solid.press_pull", { face: [40, 10, 5], distance: -10 }]],
    },
    thicken: {
      "the long side at the back": [["solid.offset_face", { faces: [[25, 20, 5]], distance: 2 }]],
      "the top": [["solid.offset_face", { faces: [[35, 5, 10]], distance: 2 }]],
      "2 mm thinner": [["solid.offset_face", { faces: [[25, 0, 5]], distance: -2 }]],
    },
    heal: {
      "Heal turned off": [["face.delete", { faces: [[18, 10, 5]], heal: false }]],
      "the long side, not the wall of the hole": [["face.delete", { faces: [[25, -2, 5]], heal: true }]],
      "the hole deleted in History": [["timeline.delete", { feature: { $feature: "2" } }]],
    },
  },
  "pattern-on-path": {
    plate: { "on top of the sheet, not below it": [box(0, 0, 0, 40, 25, 3, { operation: "new" })], "25 long, 40 wide": [box(0, 0, -3, 25, 40, 3, { operation: "new" })] },
    "route-sketch": {
      "on a side of the plate": [sketch({ face: [20, 0, -1.5] }, { project_edges: false })],
      "on the bottom of the plate": [sketch({ face: [20, 12, -3] }, { project_edges: false })],
      "on the sheet standing up in front": [sketch("XZ")],
    },
    line: { "straight up": [line([5, 5], [5, 25])], "from the corner of the plate": [line([0, 0], [25, 5])], "a rectangle": [rect(5, 5, 25, 15)] },
    bend: {
      "down instead of up": [["sketch.arc.tangent", { start: "l1.end", end: [35, -5] }]],
      "from the left end of the line": [["sketch.arc.tangent", { start: "l1.start", end: [-5, 15] }]],
      "a straight line": [line("l1.end", [35, 15])],
      "an arc with a corner where it leaves the line": [["sketch.arc.three_point", { start: "l1.end", end: [35, 15], through: [27, 12] }]],
    },
    finish: canceled,
    stud: {
      "joined to the plate": [cylinder([5, 5, 0], 2, 4, "join", { axis: "Z" })],
      "at the corner of the plate": [post([0, 0, 0])],
      "2 for the radius": [["solid.cylinder", { radius: 2, height: 4, base: [5, 5, 0], axis: "Z", operation: "new" }]],
      "down through the plate": [post([5, 5, -4])],
    },
    pattern: {
      "along the line only": [["solid.pattern.path", { bodies: ["Body2"], path_sketch: { $feature: 2 }, path: ["l1"], count: 5, orientation: "identical", spacing: 8 }]],
      "the plate, not the post": [["solid.pattern.path", { bodies: ["Body1"], path_sketch: { $feature: 2 }, path: ["l1", "a1"], count: 5, orientation: "identical", spacing: 8 }]],
      "a straight row": [["solid.pattern.rectangular", { bodies: ["Body2"], dir1: [1, 0, 0], count1: 5, spacing1: 8 }]],
    },
  },
  "molded-part-features": {
    box: { "40 long, 60 wide": [box(0, 0, 0, 40, 60, 20)], "around the dot": [box(-30, -20, 0, 60, 40, 20)] },
    shell: {
      "open at the bottom": [["solid.shell", { faces: [[30, 20, 0]], thickness: 2 }]],
      "open at the front": [["solid.shell", { faces: [[30, 0, 10]], thickness: 2 }]],
      "walls outward": [["solid.shell", { faces: [[30, 20, 20]], thickness: 2, direction: "outside" }]],
    },
    "first-post": { "on the rim of the wall": [boss([1, 20, 20])], "in the middle of the floor": [boss([30, 20, 2])], "in the upper right corner": [boss([50, 30, 2])] },
    "second-post": { "on the first one": [boss([10, 10, 2])], "on the rim of the wall": [boss([59, 20, 20])], "in the lower right corner": [boss([50, 10, 2])] },
    lip: { "on the floor": [["plastic.lip", { face: [30, 20, 2], width: 1, height: 2 }]], "on the outside of a wall": [["plastic.lip", { face: [0, 20, 10], width: 1, height: 2 }]] },
    snap: {
      "the hook toward the inside": [snap([30, 5, 2], [0, 1, 0])],
      "in the middle of the floor": [snap([30, 20, 2])],
      "at the back wall": [snap([30, 35, 2])],
      "on the rim of the wall": [snap([30, 1, 22])],
    },
  },
  gears: {
    component: { "set free afterwards": [parts("Body1"), held("Body1", false)] },
    "large-pivot": {
      "the shaft at the dot, not the free one": [largePivot({ b: { occurrence: "Body1", point: [0, 0, 4], ...Z_UP } })],
      "Flip left off": [largePivot({ flip: false })],
      "Type left at Rigid": [largePivot({ type: "rigid" })],
      "called Small pivot": [largePivot({ name: "Small pivot" })],
    },
    "small-pivot": {
      "Type left at Rigid": [smallPivot({ type: "rigid" })],
      "called Pivot": [smallPivot({ name: "Pivot" })],
      "around the other shaft": [smallPivot({ at: { point: [30, 0, 4], ...Z_UP } })],
    },
  },
  "stitch-to-solid": {
    "bottom-cap": {
      "the four top edges": [["surface.patch", { body: "Body1", edges: [[15, 0, 15], [30, 10, 15], [15, 20, 15], [0, 10, 15]] }]],
      "the four edges of the front wall": [["surface.patch", { body: "Body1", edges: [[15, 0, 0], [30, 0, 7.5], [15, 0, 15], [0, 0, 7.5]] }]],
      "the two bottom edges in front only": [["surface.patch", { body: "Body1", edges: [[15, 0, 0], [30, 10, 0]] }]],
    },
  },
};
