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
const slot = (p0, p1, width) => ["sketch.slot.center_to_center", { p0, p1, width }];
const hexagon = (center, angle) => ["sketch.polygon.inscribed", { center, radius: 5, sides: 6, angle }];
const SIDES = ["l4", "l5", "l6", "l7", "l8", "l9"];
const ring = (entities, center, count, angle) => ["sketch.pattern.circular", { entities, center, count, angle }];
const rounded = (p0, p1) => ["sketch.rectangle.rounded", { p0, p1, radius: 4 }];
const cone = (base, more) => ["solid.cone", { radius: 10, top_radius: 0, height: 15, base, axis: "Z", operation: "join", ...more }];
const coil = (more) => ["solid.coil", { diameter: 20, pitch: 5, turns: 4, section: "circular", section_size: 2, axis: "Z", base: [0, 0, 0], operation: "new", ...more }];
const thread = (more) => ["solid.thread", { face: [34, 0, 18], from: [30, 0, 20], designation: "M8x1.25", modeled: true, length: 10, hand: "right", ...more }];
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
  "ribs-and-webs": {
    "finish-outline": CANCELED,
    bracket: {
      "all of it to one side": [extrude({ sketch: { $feature: 1 }, distance: 30, operation: "new" })],
      "30 to each side": [extrude({ sketch: { $feature: 1 }, distance: 60, direction: "symmetric", operation: "new" })],
    },
    "rib-sketch": { ...otherPlanes("XZ"), "the side of the bracket": [sketch({ face: [20, -15, 2] })] },
    "rib-line": {
      "closed to a triangle": [triangle([4, 24], [24, 4], [4, 4])],
      "from the outer corners": [line([0, 24], [24, 0])],
      "from the dot": [line([0, 0], [24, 24])],
    },
    "finish-rib-line": CANCELED,
    rib: {
      "away from the corner": [["solid.rib", { sketch: { $feature: 3 }, curves: ["l1"], thickness: 3, flip: true }]],
      "Web instead of Rib": [["solid.web", { sketch: { $feature: 3 }, curves: ["l1"], thickness: 3 }]],
    },
    "web-sketch": { ...otherPlanes("XZ"), "the side of the bracket": [sketch({ face: [20, -15, 2] })] },
    "web-lines": {
      "closed to a triangle": [triangle([4, 24], [19, 30], [34, 4])],
      "straight, without the middle spot": [line([4, 24], [34, 4])],
      "the two lines apart": [line([4, 24], [19, 30]), line([22, 30], [34, 4])],
    },
    "finish-web-lines": CANCELED,
    web: {
      "only one of the two lines": [["solid.web", { sketch: { $feature: 5 }, curves: ["l1"], thickness: 2 }]],
      "Rib instead of Web": [["solid.rib", { sketch: { $feature: 5 }, curves: ["l1", "l2"], thickness: 2 }]],
    },
  },
  "slots-and-polygons": {
    "plate-sketch": otherPlanes("XY"),
    "plate-outline": { "from the dot": [rect(0, 0, 100, 100)], "50 across, not 100": [rect(-25, -25, 25, 25)] },
    "finish-plate": CANCELED,
    plate: {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 4, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 4, direction: "symmetric", operation: "new" })],
    },
    "openings-sketch": { "the sheet under the plate": [sketch("XY")], "a side of the plate": [sketch({ face: [50, 0, 2] })], "the bottom of the plate": [sketch({ face: [30, 30, 0] })] },
    slot: {
      "standing, not lying": [slot([0, -10], [0, 10], 6)],
      "20 long over all": [slot([-7, 0], [7, 0], 6)],
      "from the dot": [slot([0, 0], [20, 0], 6)],
      "a rectangle": [rect(-10, -3, 10, 3)],
    },
    hexagon: {
      "on the left": [hexagon([-30, 0], 0)],
      "around the spot of the second click": [hexagon([35, 0], 0)],
      "a corner up, not to the right": [hexagon([30, 0], 90)],
      "in the slot": [hexagon([0, 0], 0)],
    },
    repeat: {
      "half a turn": [ring(SIDES, [0, 0], 4, 180)],
      "around the hexagon's own middle": [ring(SIDES, [30, 0], 4, 360)],
      "around a corner of the plate": [ring(SIDES, [50, 50], 4, 360)],
      "one side not picked": [ring(SIDES.slice(0, 5), [0, 0], 4, 360)],
    },
    "finish-openings": CANCELED,
    cut: {
      "only the slot": [extrude({ sketch: { $feature: 3 }, profiles: [{ point: [0, 0] }], direction: "negative", operation: "cut", through_all: true })],
      "up, into the air": [extrude({ sketch: { $feature: 3 }, profiles: "all", direction: "positive", operation: "cut", through_all: true })],
      "joined, not cut": [extrude({ sketch: { $feature: 3 }, profiles: "all", distance: 4, direction: "positive", operation: "join" })],
    },
  },
  "text-and-emboss": {
    "plate-sketch": otherPlanes("XY"),
    outline: {
      "a rectangle with sharp corners": [rect(-40, -20, 40, 20)],
      "40 wide, 80 high": [rounded([-20, -40], [20, 40])],
      "from the dot": [rounded([0, 0], [80, 40])],
      "drawn up instead of down": [rounded([-40, 20], [40, 60])],
    },
    "finish-outline": CANCELED,
    plate: {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 3, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 3, direction: "symmetric", operation: "new" })],
    },
    "name-sketch": { "the sheet under the plate": [sketch("XY")], "a side of the plate": [sketch({ face: [0, -20, 1.5] })], "the bottom of the plate": [sketch({ face: [10, 10, 0] })] },
    "raised-text": {
      "in small letters": [text("make", 8, [-20, 5])],
      "the height left at 5": [text("MAKE", 5, [-20, 5])],
      "partly beside the plate": [text("MAKE", 8, [30, 5])],
    },
    "finish-raised": CANCELED,
    raise: {
      "cut in": [extrude({ sketch: { $feature: 3 }, distance: 1, direction: "negative", operation: "cut" })],
      "down, into the plate": [extrude({ sketch: { $feature: 3 }, distance: 1, direction: "negative", operation: "join" })],
      "bodies of their own": [extrude({ sketch: { $feature: 3 }, distance: 1, operation: "new" })],
    },
    "word-sketch": { "the sheet under the plate": [sketch("XY")], "a side of the plate": [sketch({ face: [0, -20, 1.5] })] },
    "engraved-text": {
      "MAKE once more": [text("MAKE", 6, [-20, -12])],
      "in small letters": [text("cad", 6, [-20, -12])],
      "the height left at 5": [text("CAD", 5, [-20, -12])],
      "partly beside the plate": [text("CAD", 6, [33, -12])],
    },
    "finish-engraved": CANCELED,
    engrave: {
      "raised, not cut in": [extrude({ sketch: { $feature: 5 }, distance: 0.5, operation: "join" })],
      "up, into the air": [extrude({ sketch: { $feature: 5 }, distance: 0.5, direction: "positive", operation: "cut" })],
      "all the way through": [extrude({ sketch: { $feature: 5 }, through_all: true, direction: "negative", operation: "cut" })],
    },
  },
  "primitive-solids": {
    body: { "lying, not standing": [cylinder([0, 0, 0], { radius: 10, height: 40, axis: "X" })], "below the flat sheet": [cylinder([0, 0, -40], { radius: 10, height: 40 })], "20 for the radius": [cylinder([0, 0, 0], { radius: 20, height: 40 })] },
    nose: {
      "Z left at 0": [cone([0, 0, 0])],
      "the top as wide as the bottom": [cone([0, 0, 40], { top_radius: 10 })],
      "a body of its own": [cone([0, 0, 40], { operation: "new" })],
      "40 typed for X": [cone([40, 0, 0])],
    },
    detail: {
      "on the tip": [["solid.sphere", { radius: 2, center: [0, 0, 55], operation: "join" }]],
      "4 for the radius": [["solid.sphere", { radius: 4, center: [0, 0, 0], operation: "join" }]],
      "a body of its own": [["solid.sphere", { radius: 2, center: [0, 0, 0], operation: "new" }]],
      "cut, not joined": [["solid.sphere", { radius: 2, center: [0, 0, 0], operation: "cut" }]],
    },
    "right-fin": {
      "without the minus before the 4": [block(3, -1, 4, 15, 2, 4, "join")],
      "without the minus before the 1": [block(3, 1, -4, 15, 2, 4, "join")],
      "15 and 2 swapped": [block(3, -1, -4, 2, 15, 4, "join")],
      "a body of its own": [block(3, -1, -4, 15, 2, 4, "new")],
    },
    "left-fin": {
      "the first fin's place again": [block(3, -1, -4, 15, 2, 4, "join")],
      "without the minus before the 18": [block(18, -1, -4, 15, 2, 4, "join")],
      "without the minus before the 1": [block(-18, 1, -4, 15, 2, 4, "join")],
      "toward the front": [block(-1, -18, -4, 2, 15, 4, "join")],
    },
  },
  "coils-and-threads": {
    spring: { "lying, not standing": [coil({ axis: "X" })], "Diameter and Pitch swapped": [coil({ diameter: 5, pitch: 20 })], "20 for Pitch, too": [coil({ pitch: 20 })] },
    rod: {
      "in the middle of the spring": [cylinder([0, 0, 0], { diameter: 8, height: 20 })],
      "30 typed for Y": [cylinder([0, 30, 0], { diameter: 8, height: 20 })],
      "30 typed for Z": [cylinder([0, 0, 30], { diameter: 8, height: 20 })],
      "8 for the radius": [cylinder([30, 0, 0], { radius: 8, height: 20 })],
    },
    thread: {
      "Modeled left off": [thread({ modeled: false })],
      "from the bottom edge": [thread({ face: [34, 0, 2], from: [30, 0, 0] })],
      "the whole rod": [thread({ length: 20 })],
    },
  },
};
