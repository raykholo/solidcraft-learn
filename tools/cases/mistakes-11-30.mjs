// What a beginner plausibly does instead, in lessons 11 to 30: the same shape as tools/mistakes.mjs, and only
// steps that file has no wrong answer for. Every one has to be refused. The ones today's checks let through are
// listed in LANE-NOTES.md, each with the smallest change that stops it.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const line = (...points) => ["sketch.line", { points }];
const triangle = (a, b, c) => ["sketch.line", { points: [a, b, c, a] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const extrude = (params) => ["solid.extrude", params];
const fillet = (edges, radius) => ["solid.fillet", { edges, radius }];
const chamfer = (edges, distance) => ["solid.chamfer", { edges, distance }];
const block = (x, y, z, length, width, height, operation = "new") => ["solid.box", { corner: [x, y, z], length, width, height, operation }];
const combine = (target, tool, operation) => ["solid.combine", { target, tools: [tool], operation, keep_tools: false }];
const cylinder = (base, more) => ["solid.cylinder", { base, axis: "Z", operation: "new", ...more }];
const text = (word, height, at) => ["sketch.text", { text: word, at, height }];
const activate = (row) => ["config.activate", { row }];
const change = (name, expression) => ["parameters.change", { name, expression }];
const CANCELED = { "canceled instead of finished": [["sketch.cancel", {}]] };
const otherPlanes = (right) => Object.fromEntries(["XY", "XZ", "YZ"].filter((p) => p !== right).map((p) => [`the sketch on ${p}`, [sketch(p)]]));

export const MISTAKES = {
  parameters: {
    return: {
      "Long activated again": [activate("Long")],
      "Compact's width typed into its row, not activated": [["config.row", { name: "Compact", values: { "param:width": "30 mm" } }]],
      "the sizes typed under Parameters instead": [change("width", "30 mm"), change("height", "5 mm")],
    },
  },
  "construction-planes": {
    offset: {
      "8 below": [["construct.plane", { refs: ["XY"], with: { offset: -8 } }]],
      "from the sheet standing up in front": [["construct.plane", { refs: ["XZ"], with: { offset: 8 } }]],
    },
    "boss-sketch": { "the sheet inside the plate": [sketch("XY")], "the top of the plate": [sketch({ face: [7, 7, 4] })], "the sheet standing up in front": [sketch("XZ")] },
    "boss-outline": { "from the dot": [rect(0, 0, 8, 8)], "4 across, not 8": [rect(-2, -2, 2, 2)] },
    "finish-boss": CANCELED,
    boss: {
      "up, away from the plate": [extrude({ sketch: { $feature: 4 }, distance: 4, direction: "positive", operation: "join" })],
      "a body of its own": [extrude({ sketch: { $feature: 4 }, distance: 4, direction: "negative", operation: "new" })],
      "both ways": [extrude({ sketch: { $feature: 4 }, distance: 8, direction: "symmetric", operation: "join" })],
    },
    angle: {
      "around the other line": [["construct.plane.at_angle", { base: "XY", axis: "Y", angle: 45 }]],
      "leaning the other way": [["construct.plane.at_angle", { base: "XY", axis: "X", angle: -45 }]],
      "one more level sheet": [["construct.plane", { refs: ["XY"], with: { offset: 45 } }]],
    },
    "slope-sketch": { "the flat sheet": [sketch("XY")], "the sheet above the plate": [sketch({ $feature: 3 })], "the sheet standing up in front": [sketch("XZ")] },
    "cut-outline": { "lying, not upright": [rect(-20, -2, 20, 2)], "from the dot": [rect(0, 0, 4, 40)] },
    "finish-cut": CANCELED,
    cut: {
      "joined, not cut": [extrude({ sketch: { $feature: 7 }, distance: 2, direction: "symmetric", operation: "join" })],
      "to one side only": [extrude({ sketch: { $feature: 7 }, distance: 2, direction: "positive", operation: "cut" })],
      "a body of its own": [extrude({ sketch: { $feature: 7 }, distance: 2, direction: "symmetric", operation: "new" })],
    },
  },
  "sweep-handle": {
    base: {
      "from the dot": [block(0, 0, 0, 40, 10, 4)],
      "on top of the flat sheet, not below it": [block(-20, -5, 0, 40, 10, 4)],
      "40 and 10 swapped": [block(-5, -20, -4, 10, 40, 4)],
    },
    "path-sketch": otherPlanes("XZ"),
    "first-leg": { "on the right": [line([15, 0], [15, 20])], "from the dot": [line([0, 0], [0, 20])], "lying, not upright": [line([-15, 0], [5, 0])] },
    "round-top": {
      "from the lower end of the line": [["sketch.arc.tangent", { start: "l1.start", end: [15, 20] }]],
      "a straight line across": [line("l1.end", [15, 20])],
      "back down to the foot's height": [["sketch.arc.tangent", { start: "l1.end", end: [15, 0] }]],
    },
    "second-leg": {
      "from the foot of the left leg": [line("l1.start", [15, 0])],
      "beside the end of the round top": [["sketch.line", { points: [[14, 20], [15, 0]], infer: false }]],
      "down to the left foot": [line("a1.end", [-15, 0])],
    },
    "finish-path": CANCELED,
    "section-sketch": otherPlanes("XY"),
    section: { "around the dot": [circle(0, 0, 2)], "at the right foot": [circle(15, 0, 2)], "4 for the radius": [circle(-15, 0, 4)] },
    "finish-section": CANCELED,
    sweep: {
      "only the left leg": [["solid.sweep", { sketch: { $feature: 3 }, path_sketch: { $feature: 2 }, path: ["l1"], operation: "new" }]],
      "without the right leg": [["solid.sweep", { sketch: { $feature: 3 }, path_sketch: { $feature: 2 }, path: ["l1", "a1"], operation: "new" }]],
      "joined to the base at once": [["solid.sweep", { sketch: { $feature: 3 }, path_sketch: { $feature: 2 }, path: ["l1", "a1", "l2"], operation: "join" }]],
      "extruded instead": [extrude({ sketch: { $feature: 3 }, distance: 20, operation: "new" })],
    },
    join: { "cut, not joined": [combine("Body1", "Body2", "cut")], intersect: [combine("Body1", "Body2", "intersect")] },
  },
  "capstone-stand": {
    define: {
      "only the bottom line": [["sketch.constraint.fix", { entity: "l1", fixed: true }]],
      "clicked twice, so loose again": [
        ["sketch.constraint.fix", { entities: ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8"], fixed: true }],
        ["sketch.constraint.fix", { entities: ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8"], fixed: false }],
      ],
      "the bottom made level": [["sketch.constraint.horizontal", { line: "l1" }]],
    },
    finish: CANCELED,
    width: {
      "toward the back": [extrude({ sketch: { $feature: 1 }, distance: 60, direction: "negative", operation: "new" })],
      "half to each side": [extrude({ sketch: { $feature: 1 }, distance: 60, direction: "symmetric", operation: "new" })],
      "6 for 60": [extrude({ sketch: { $feature: 1 }, distance: 6, operation: "new" })],
    },
    "window-sketch": { ...otherPlanes("XZ"), "the front of the stand": [sketch({ face: [30, -60, 3] })] },
    window: { "not closed": [line([25, 12], [59, 12], [44, 70])], "the tip above the right corner": [triangle([25, 12], [59, 12], [59, 70])], "a rectangle": [rect(25, 12, 59, 70)] },
    "finish-window": CANCELED,
    lighten: {
      "joined, not cut": [extrude({ sketch: { $feature: 3 }, distance: 60, operation: "join" })],
      "the wrong way, into the air": [extrude({ sketch: { $feature: 3 }, distance: 60, direction: "negative", operation: "cut" })],
      "half to each side": [extrude({ sketch: { $feature: 3 }, distance: 60, direction: "symmetric", operation: "cut" })],
    },
    contact: {
      "only the two at the very top": [fillet([[39, -30, 90], [45, -30, 90]], 1)],
      "only the two on the lip": [fillet([[0, -30, 14], [6, -30, 14]], 1)],
      "the front corner of the foot for one of them": [fillet([[0, -30, 14], [6, -30, 14], [39, -30, 90], [70, -30, 0]], 1)],
      "cut flat, not round": [chamfer([[0, -30, 14], [6, -30, 14], [39, -30, 90], [45, -30, 90]], 1)],
    },
    "opening-sketch": { ...otherPlanes("XY"), "the ledge itself": [sketch({ face: [10, -30, 6] })] },
    "opening-circle": { "above the dot, not below": [circle(10, 10, 1.5)], "the two numbers swapped": [circle(-10, 10, 1.5)], "3 for the radius": [circle(10, -10, 3)] },
    "finish-opening": CANCELED,
    opening: {
      "down, into the air": [extrude({ sketch: { $feature: 6 }, distance: 6, direction: "negative", operation: "cut" })],
      "joined, not cut": [extrude({ sketch: { $feature: 6 }, distance: 6, operation: "join" })],
      "half to each side": [extrude({ sketch: { $feature: 6 }, distance: 6, direction: "symmetric", operation: "cut" })],
    },
  },
  "draft-and-split": {
    "footprint-sketch": otherPlanes("XY"),
    outline: { "from the dot": [rect(0, 0, 40, 30)], "30 wide, 40 deep": [rect(-15, -20, 15, 20)] },
    finish: CANCELED,
    blank: {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 20, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 20, direction: "symmetric", operation: "new" })],
      "2 for 20": [extrude({ sketch: { $feature: 1 }, distance: 2, operation: "new" })],
    },
  },
  "move-copy-scale": {
    block: { "around the dot": [block(-10, -5, 0, 20, 10, 5)], "20 and 10 swapped": [block(0, 0, 0, 10, 20, 5)], "standing up": [block(0, 0, 0, 5, 10, 20)] },
    move: {
      "to the back": [["solid.move", { bodies: ["Body1"], translate: [0, 30, 0], copy: false }]],
      "to the left": [["solid.move", { bodies: ["Body1"], translate: [-30, 0, 0], copy: false }]],
      "copied, not moved": [["solid.move", { bodies: ["Body1"], translate: [30, 0, 0], copy: true }]],
    },
  },
};
