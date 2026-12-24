// Right answers done another way than the demo, in lessons 11 to 30: the same shape as tools/other-ways.mjs, and
// only steps that file has none for. Each must be accepted, and so must the rest of the lesson built on it. A text
// says why a step has no other way. The ones today's checks refuse are listed in LANE-NOTES.md.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const centered = (x, y, cornerX, cornerY) => ["sketch.rectangle.center", { center: [x, y], corner: [cornerX, cornerY] }];
const line = (...points) => ["sketch.line", { points }];
const byMouse = (...points) => ["sketch.line", { points, infer: true }];
const drag = (point, to) => ["sketch.move_point", { point, to }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const across = (x, y, diameter) => ["sketch.circle.center", { center: [x, y], diameter }];
const con = (kind, params) => ["sketch.constraint." + kind, params];
const fix = (entity) => ["sketch.constraint.fix", { entity, fixed: true }];
const extrude = (params) => ["solid.extrude", params];
const plane = (offset) => ["construct.plane", { refs: ["XY"], with: { offset } }];
const boxAround = (x, y, z, length, width, height, operation = "new") => ["solid.box", { center: [x, y, z], length, width, height, operation }];
const combine = (target, tool, operation) => ["solid.combine", { target, tools: [tool], operation, keep_tools: false }];
const move = (body, params) => ["solid.move", { bodies: [body], copy: false, ...params }];
const text = (word, height, at) => ["sketch.text", { text: word, at, height }];
const named = (name, expression) => ["parameters.add", { name, expression, unit: "mm" }];
const row = (name, values = {}) => ["config.row", { name, values }];
const column = (param) => ["config.column", { param }];
const activate = (name) => ["config.activate", { row: name }];
const drive = (value) => ["joint.drive", { joint: "Pivot", value }];
const undo = ["edit.undo", {}];
const ONE_WAY = "Only the button ends a sketch.";
// Seen from the other side; the numbers beside the pointer stay right.
const flatTurned = { "turned around": [sketch("XY", { flip: true })] };
const frontTurned = { "turned around": [sketch("XZ")] };

export const OTHER_WAYS = {
  "sketch-tools": {
    "tangent-arc": { "the same arc by three points": [["sketch.arc.three_point", { start: "a1.start", end: [30, -10], through: [22.9289321881, -7.0710678119] }]] },
    trim: { "clicked left of the top": [["sketch.trim", { curve: "a1", at: [4, 8] }]], "clicked right of the top": [["sketch.trim", { curve: "a1", at: [16, 8] }]] },
    "finish-practice": ONE_WAY,
    "start-plate": flatTurned,
    level: { "with the Horizontal/Vertical button": [con("horizontal_vertical", { line: "l2" })] },
    parallel: { "the top picked first": [con("parallel", { a: "l3", b: "l1" })] },
    "square-corner": { "the left side picked first": [con("perpendicular", { a: "l4", b: "l1" })] },
    equal: { "the left side picked first": [con("equal", { a: "l4", b: "l2" })] },
    round: { "the top picked first": [["sketch.fillet", { a: "l3", b: "l2", radius: 4 }]] },
    "finish-outline": ONE_WAY,
    extrude: {
      "clicked on the right side of the border": [extrude({ sketch: { $feature: 2 }, profiles: [{ point: [29, 8] }], distance: 3 })],
      "3 as a sum": [extrude({ sketch: { $feature: 2 }, profiles: [{ point: [1, 10] }], distance: "1+2" })],
    },
  },
  "sweep-loft": {
    "square-start": flatTurned,
    square: ONE_WAY,
    plane: { "in centimeters": [plane("3 cm")], "as a sum": [plane("10+20")] },
    "circle-start": { "turned around": [sketch({ $feature: 2 }, { flip: true })], "30 above the flat sheet, without the new one": [sketch("XY", { offset: 30 })] },
    "circle-draw": { "by the size across": [across(0, 0, 14)] },
    circle: ONE_WAY,
    loft: { "the circle picked first": [["solid.loft", { sections: [{ sketch: { $feature: 3 } }, { sketch: { $feature: 1 } }], operation: "new" }]] },
    "path-start": frontTurned,
    path: ONE_WAY,
    "profile-start": flatTurned,
    "profile-draw": { "by the size across": [across(40, 0, 4)] },
    profile: ONE_WAY,
    sweep: { "with Join, which leaves it apart from the first part": [["solid.sweep", { sketch: { $feature: 6 }, path_sketch: { $feature: 5 }, path: ["l1"], operation: "join" }]] },
  },
  parameters: {
    names: { "as a sum": [named("height", "2+3")], "in centimeters": [named("height", "0.5 cm")] },
    "outline-start": flatTurned,
    "finish-outline": ONE_WAY,
    extrude: { "clicked inside the rectangle": [extrude({ sketch: { $feature: 1 }, distance: "height", profiles: [{ point: [5, 5] }] })], "as a formula": [extrude({ sketch: { $feature: 1 }, distance: "height*1" })] },
    "row-long": { "named wrong, undone, then named right": [row("Row 2"), undo, row("Long")] },
    "column-depth": { "height added along with it": [column("depth"), column("height")], "height added first": [column("height"), column("depth")] },
    "compact-width": { "without a unit": [row("Compact", { "param:width": "30" })], "in centimeters": [row("Compact", { "param:width": "3 cm" })] },
    sizes: { "without a unit": [row("Long", { "param:height": "8" })], "in centimeters": [row("Long", { "param:height": "0.8 cm" })] },
    compact: { "Long tried first": [activate("Long"), activate("Compact")] },
    long: { "Compact clicked once more first": [activate("Compact"), activate("Long")] },
    return: { "Long clicked once more first": [activate("Long"), activate("Compact")] },
  },
  "components-joints": {
    "base-start": flatTurned,
    "base-outline": ONE_WAY,
    "arm-start": { "clicked at another spot": [sketch({ face: [-15, 12, 4] })] },
    "arm-draw": { "from the other corner": [rect(16, 4, 0, 0)], "by its center": [centered(8, 2, 16, 4)] },
    "arm-outline": ONE_WAY,
    components: {
      "the arm picked first": [["component.from_bodies", { bodies: ["Body2", "Body1"] }]],
      "one after the other": [["component.from_bodies", { bodies: ["Body1"] }], ["component.from_bodies", { bodies: ["Body2"] }]],
    },
    joint: { "the arm picked first": [["joint.as_built", { type: "revolute", a: "Body2", b: "Body1", at: { point: [0, 0, 4], z: [0, 0, 1], x: [1, 0, 0] }, name: "Pivot" }]] },
    swing: { "30 first, then 60": [drive(30), drive(60)] },
    "set-angle": { "back to 0 first": [drive(0), drive(30)], "90 first, then 30": [drive(90), drive(30)] },
  },
  "sheet-metal": {
    "outline-start": flatTurned,
    outline: ONE_WAY,
    base: { "with the rule that is active anyway": [["sheet.flange", { sketch: { $feature: 1 }, body_name: "Bracket" }]] },
    "ear-start": { "clicked at another spot": [sketch({ face: [5, 18, 2] })] },
    "tab-outline": ONE_WAY,
    tab: "One small rectangle and one sheet: there is nothing to pick another way, and an extrusion is no tab.",
    "second-bend": {
      "clicked near the end of the edge": [["sheet.flange", { edges: [[33, 24, 2]], height: 10, body: "Bracket" }]],
      "10 as a sum": [["sheet.flange", { edges: [[20, 24, 2]], height: "5+5", body: "Bracket" }]],
    },
    unfold: "One sheet and one button: there is nothing to pick.",
    refold: "One sheet and one button: there is nothing to pick.",
  },
  surfaces: {
    "open-sketch": flatTurned,
    finish: ONE_WAY,
    extrude: { "in centimeters": [["surface.extrude", { sketch: { $feature: 1 }, curves: ["l1"], distance: "2 cm", body_name: "Skin" }]] },
    extend: {
      "clicked near the end of the edge": [["surface.extend", { body: "Skin", edges: [[26, 0, 20]], distance: 5 }]],
      "in centimeters": [["surface.extend", { body: "Skin", edges: [[15, 0, 20]], distance: "0.5 cm" }]],
    },
  },
  weldments: {
    "open-sketch": flatTurned,
    finish: ONE_WAY,
    members: "All four lines, one tube, one kind of corner: every choice is given, and which line is clicked first makes no difference to the command.",
  },
  "sketch-constraints": {
    open: flatTurned,
    "base-lines": {
      "both lines in one go": [["sketch.line", { points: [[-12, 0], [11, 1], [10, 22]], infer: false }]],
      "straightened by SolidCraft while drawing": [byMouse([-10, 1], [11, 1], [11, 20])],
    },
    "top-arc": {
      "from left to right": [["sketch.arc.three_point", { start: [-10, 21], end: "l2.end", through: [0, 32] }]],
      "as a tangent arc": [["sketch.arc.tangent", { start: "l2.end", end: [-10, 21] }]],
    },
    outline: { "from the bottom up": [["sketch.line", { points: ["l1.start", "a1.end"], infer: false }]] },
    symmetry: { "the left side picked first": [con("symmetry", { a: "l3", b: "l2", line: "l4" })] },
    place: {
      "the corner picked first": [con("horizontal", { points: ["l1.start", "origin"] })],
      "the bottom right corner": [con("horizontal", { points: ["origin", "l1.end"] })],
    },
    finish: ONE_WAY,
    extrude: { "4 as a sum": [extrude({ distance: "2+2" })], "in centimeters": [extrude({ distance: "0.4 cm" })] },
  },
  "threaded-holes": {
    "head-seat": { "4.5 typed as a diameter": [["solid.hole", { position: [10, 30, 8], diameter: 4.5, through_all: true, type: "counterbore", cb_diameter: 8, cb_depth: 3 }]] },
    tap: { "all the way through, said outright": [["solid.hole", { position: [30, 10, 8], thread: "M4", through_all: true }]] },
    pattern: { "both numbers as sums": [["solid.pattern.rectangular", { features: [{ $feature: "5" }], dir1: [1, 0, 0], count1: "1+1", spacing1: "10+10" }]] },
  },
  "combine-bodies": {
    second: { "placed by its middle": [boxAround(20, 5, 5, 20, 10, 10)] },
    join: "The other block picked first makes the same part, but it keeps that block's name, and the next demos ask for the first one's.",
    cutter: { "placed by its middle": [boxAround(15, 5, 5, 10, 2, 14)] },
    cut: "The part has to come first, and there is only one cutter.",
    mask: { "placed by its middle": [boxAround(7.5, 5, 5, 15, 20, 10)] },
    intersect: { "the big block picked first": [combine("Body4", "Body1", "intersect")] },
  },
};
