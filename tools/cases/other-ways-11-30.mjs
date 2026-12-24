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
  "construction-planes": {
    offset: { "in centimeters": [plane("0.8 cm")], "as a sum": [plane("4+4")] },
    "boss-sketch": { "turned around": [sketch({ $feature: 3 }, { flip: true })], "8 above the flat sheet, without the new one": [sketch("XY", { offset: 8 })] },
    "boss-outline": { "from the other corner": [rect(4, 4, -4, -4)], "from the upper left": [rect(-4, 4, 4, -4)], "by its center": [centered(0, 0, 4, 4)] },
    "finish-boss": ONE_WAY,
    boss: { "4 as a sum": [extrude({ sketch: { $feature: 4 }, distance: "2+2", direction: "negative", operation: "join" })], "clicked inside the square": [extrude({ sketch: { $feature: 4 }, distance: 4, direction: "negative", operation: "join", profiles: [{ point: [1, 1] }] })] },
    angle: { "45 as a sum": [["construct.plane.at_angle", { base: "XY", axis: "X", angle: "40+5" }]] },
    "slope-sketch": { "turned around": [sketch({ $feature: 6 }, { flip: true })] },
    "cut-outline": { "from the other corner": [rect(2, 20, -2, -20)], "from the upper left": [rect(-2, 20, 2, -20)], "by its center": [centered(0, 0, 2, 20)] },
    "finish-cut": ONE_WAY,
    cut: { "2 as a sum": [extrude({ sketch: { $feature: 7 }, distance: "1+1", direction: "symmetric", operation: "cut" })], "in centimeters": [extrude({ sketch: { $feature: 7 }, distance: "0.2 cm", direction: "symmetric", operation: "cut" })] },
  },
  "sweep-handle": {
    base: { "placed by its middle": [boxAround(0, 0, -2, 40, 10, 4)] },
    "path-sketch": frontTurned,
    "first-leg": { "straightened by SolidCraft while drawing": [byMouse([-15, 0], [-15, 20])], "drawn crooked, then its end moved into place": [line([-15, 0], [-13, 17]), drag("l1.end", [-15, 20])] },
    "round-top": "The Arc tool draws the same round top, but it may keep its two ends the other way around, and the next demo starts at one of them by name.",
    "second-leg": { "from the bottom up": [byMouse([15, 0], "a1.end")] },
    "finish-path": ONE_WAY,
    "section-sketch": { ...flatTurned, "on the top of the base, which lies on that sheet": [sketch({ face: [5, 2, 0] })] },
    section: { "by the radius": [circle(-15, 0, 2)] },
    "finish-section": ONE_WAY,
    sweep: "One circle, and a path whose pieces are clicked in the order they are passed: the choices are all given.",
    join: { "the handle picked first": [combine("Body2", "Body1", "join")] },
  },
  "capstone-stand": {
    "side-sketch": frontTurned,
    define: { "one line after the other": ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8"].map(fix) },
    finish: ONE_WAY,
    width: { "60 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "30+30", operation: "new" })], "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "6 cm", operation: "new" })] },
    "window-sketch": frontTurned,
    window: {
      "the other way around": [line([25, 12], [44, 70], [59, 12], [25, 12])],
      "from the tip": [line([44, 70], [25, 12], [59, 12], [44, 70])],
      "line by line": [byMouse([25, 12], [59, 12]), byMouse("l1.end", [44, 70]), byMouse("l2.end", "l1.start")],
    },
    "finish-window": ONE_WAY,
    lighten: {
      "all the way through": [extrude({ sketch: { $feature: 3 }, through_all: true, operation: "cut" })],
      "both ways, far enough": [extrude({ sketch: { $feature: 3 }, distance: 120, direction: "symmetric", operation: "cut" })],
    },
    contact: { "the top first, and clicked near the ends": [["solid.fillet", { edges: [[45, -55, 90], [39, -5, 90], [6, -10, 14], [0, -50, 14]], radius: 1 }]] },
    "opening-sketch": flatTurned,
    "opening-circle": { "by the radius": [circle(10, -10, 1.5)] },
    "finish-opening": ONE_WAY,
    opening: { "all the way through": [extrude({ sketch: { $feature: 6 }, through_all: true, operation: "cut" })], "both ways, far enough": [extrude({ sketch: { $feature: 6 }, distance: 12, direction: "symmetric", operation: "cut" })] },
    repeat: { "both numbers as sums": [["solid.pattern.rectangular", { features: [{ $feature: "7" }], dir1: [0, -1, 0], count1: "2+1", spacing1: "10+10" }]] },
  },
  "draft-and-split": {
    "footprint-sketch": flatTurned,
    outline: { "from the other corner": [rect(20, 15, -20, -15)], "from the upper left": [rect(-20, 15, 20, -15)], "by its center": [centered(0, 0, 20, 15)] },
    finish: ONE_WAY,
    blank: { "20 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "10+10", operation: "new" })], "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "2 cm", operation: "new" })] },
    draft: { "in another order, clicked near the corners": [["solid.draft", { faces: [[20, 9, 5], [-20, -9, 15], [12, 15, 3], [-12, -15, 17]], angle: 3, neutral: "XY", pull: [0, 0, 1] }]] },
    split: "One block and one sheet: there is nothing to pick another way.",
  },
  "move-copy-scale": {
    block: { "placed by its middle": [boxAround(10, 5, 2.5, 20, 10, 5)], "its sizes as sums": [["solid.box", { corner: [0, 0, 0], length: "10+10", width: "5+5", height: "2+3", operation: "new" }]] },
    move: { "in two goes": [move("Body1", { translate: [10, 0, 0] }), move("Body1", { translate: [20, 0, 0] })] },
    copy: { "in two goes": [move("Body1", { translate: [0, 10, 0], copy: true }), move("Body1 (2)", { translate: [0, 20, 0] })] },
    rotate: {
      "three quarters the other way": [move("Body1 (2)", { origin: [30, 30, 0], axis: [0, 0, 1], angle: -270 })],
      "around the corner above that one": [move("Body1 (2)", { origin: [30, 30, 5], axis: [0, 0, 1], angle: 90 })],
    },
    scale: "One corner, one block and one number: all of them are given.",
  },
};
