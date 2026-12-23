// What a beginner plausibly does instead, step by step, for tools/break-lessons.mjs: every one must be refused.
// Sizes, left-out work and stray extras are tried by themselves; these are the wrong place, side, face and
// direction, which no rule can guess. Every checked step of lessons 1 to 10 needs at least one.
const sketch = (plane) => ["sketch.create", { plane }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const size = (id, value) => ["sketch.dimension", { entities: [id], value }];
const place = (type, value) => ["sketch.dimension", { entities: ["origin", "c1.center"], type, value }];
const finish = ["sketch.finish", {}];
const revolve = (angle, axis = "Z", operation = undefined) => ["solid.revolve", { axis: { type: "world", axis }, angle, ...(operation && { operation }) }];
const extrude = (params) => ["solid.extrude", params];
const fillet = (edges, radius = 2) => ["solid.fillet", { edges, radius }];
const chamfer = (edges, distance = 2) => ["solid.chamfer", { edges, distance }];
const hole = (position, more = {}) => ["solid.hole", { position, diameter: 6, type: "simple", ...more }];
const bore = { type: "counterbore", cb_diameter: 12, cb_depth: 2 };
const triangle = (a, b, c) => ["sketch.line", { points: [a, b, c, a] }];
const line = (a, b) => ["sketch.line", { points: [a, b] }];
const con = (kind, params) => ["sketch.constraint." + kind, params];
const block = (x, y, z, length, width, height, operation = "new") => ["solid.box", { corner: [x, y, z], length, width, height, operation }];
const combine = (target, tool, operation) => ["solid.combine", { target, tools: [tool], operation, keep_tools: false }];
const undo = ["edit.undo", {}];
const made = (body, material) => ["material.assign", { bodies: [body], material }];
const stock = (name, more = {}) => ["sheet.manage_rules", { name, thickness: 2, bend_radius: 2, k_factor: 0.5, active: true, ...more }];
const post = (x, operation = "join") => ["solid.cylinder", { diameter: 4, height: 4, base: [x, 0, 0], operation }];
const gear = (teeth, module = 1) => ["gear.insert", { module, teeth, face_width: 4, bore_diameter: 5 }];
const named = (name, expression) => ["parameters.add", { name, expression, unit: "mm" }];
const row = (name, values = {}) => ["config.row", { name, values }];
const column = (param) => ["config.column", { param }];
const otherPlanes = (right) => Object.fromEntries(["XY", "XZ", "YZ"].filter((p) => p !== right).map((p) => [`the sketch on ${p}`, [sketch(p)]]));

export const MISTAKES = {
  "first-sketch": {
    "start-sketch": otherPlanes("XY"),
    "draw-line": { "a circle": [circle(0, 0, 10)], "a rectangle": [rect(-35, -15, 5, 15)] },
    "draw-rectangle": { "one more line": [["sketch.line", { points: [[-35, -15], [5, 15]] }]], "a circle": [circle(0, 0, 10)] },
    "draw-circle": {
      "the circle inside the rectangle": [circle(-15, 0, 5)],
      "the circle across a side": [circle(5, 0, 6)],
      "the rectangle inside the circle": [circle(-15, 0, 24.9)],
    },
    "finish-sketch": { "canceled instead of finished": [["sketch.cancel", {}]] },
  },
  "pin-it-down": {
    "start-sketch": otherPlanes("XY"),
    "pin-corner": {
      "the bottom right corner on the origin": [rect(0, 0, -45, 24)],
      "the top left corner on the origin": [rect(0, 0, 45, -24)],
      "near the origin, not on it": [rect(1, 1, 45, 24)],
      "too small to click": [rect(0, 0, 45, 2)],
      "a circle": [circle(20, 12, 8)],
    },
    "loose-corner": { "nothing dragged": [], "one more rectangle": [rect(5, 5, 20, 15)] },
    width: { "60 on an upright side": [size("l2", 60)] },
    height: { "30 on the bottom too": [size("l3", 30)], "60 and 30 the other way round": [["edit.undo", {}], size("l2", 60), size("l1", 30)] },
    "add-hole": {
      "the circle beside the rectangle": [circle(80, 15, 6)],
      "the circle across a side": [circle(60, 15, 6)],
      "the circle against a side": [circle(6, 15, 6)],
    },
    "hole-across": { "15 for 30": [place("horizontal", 15)], "3 for 30": [place("horizontal", 3)], "30 upward": [place("vertical", 30)] },
    "hole-place": { "20 for 15": [place("vertical", 20)], "1.5 for 15": [place("vertical", 1.5)] },
    "hole-size": { "10 for the radius": [["sketch.dimension", { entities: ["c1"], type: "radius", value: 10 }]] },
    finish: { "canceled instead of finished": [["sketch.cancel", {}]] },
  },
  extrude: {
    "extrude-plate": {
      "80 for 8": [extrude({ distance: 80, profiles: [{ point: [10, 10] }] })],
      "the circle instead of the plate": [extrude({ distance: 8, profiles: [{ point: [40, 25] }] })],
      "the plate and the circle": [extrude({ distance: 8, profiles: [{ point: [10, 10] }, { point: [40, 25] }] })],
    },
    "sketch-on-face": {
      "a side face": [sketch({ face: [40, 0, 4] })],
      "the bottom face": [sketch({ face: [10, 10, 0] })],
      "the plane under the plate": [sketch("XY")],
    },
    "notch-rectangle": {
      "all of it on the plate": [rect(56, 4, 72, 14)],
      "all of it below the plate": [rect(56, -20, 72, -8)],
      "over the right edge": [rect(70, 14, 95, 30)],
      "across the whole plate": [rect(56, -8, 72, 60)],
    },
    "finish-notch-sketch": { "canceled instead of finished": [["sketch.cancel", {}]] },
    cut: {
      "the plate instead of the notch": [extrude({ operation: "cut", through_all: true, direction: "negative", profiles: [{ point: [10, 10] }] })],
      "added, not cut": [extrude({ distance: 8, operation: "join" })],
      "only 5 mm deep": [extrude({ operation: "cut", distance: 5, direction: "negative" })],
      "upward, into the air": [extrude({ operation: "cut", distance: 8, direction: "positive" })],
    },
  },
  revolve: {
    "front-sketch": otherPlanes("XZ"),
    "half-section": {
      "across the axis": [rect(-8, -10, 12, 20)],
      "against the axis": [rect(0, 0, 20, 30)],
      "to the left of the axis": [rect(-20, 0, -10, 30)],
    },
    "finish-bushing-sketch": { "canceled instead of finished": [["sketch.cancel", {}]] },
    "revolve-bushing": { "36 degrees": [revolve(36)], "90 degrees": [revolve(90)], "180 degrees": [revolve(180)], "around the red axis": [revolve(360, "X")] },
    "flange-sketch": otherPlanes("XZ"),
    "flange-profile": {
      "apart from the tube": [rect(30, 0, 42, 4)],
      "inside the tube wall": [rect(12, 2, 18, 6)],
      "only a corner on the tube": [rect(20, -4, 32, 0)],
      "above the tube": [rect(20, 40, 32, 44)],
    },
    "finish-flange-sketch": { "canceled instead of finished": [["sketch.cancel", {}]] },
    "revolve-flange": { "90 degrees": [revolve(90, "Z", "join")], "a body of its own": [revolve(360, "Z", "new")], "cut, not joined": [revolve(360, "Z", "cut")] },
  },
  "fillet-chamfer": {
    "round-one-edge": {
      "the edge nearest you": [fillet([[40, 0, 10]])],
      "the edge at the back": [fillet([[0, 30, 10]])],
      "an edge of the top": [fillet([[20, 0, 20]])],
      "a chamfer": [chamfer([[0, 0, 10]])],
    },
    "several-edges": { "only one of the two": [fillet([[40, 0, 10]])], "the hidden edge as well": [fillet([[40, 0, 10], [40, 30, 10], [0, 30, 10]])], "the hidden edge for one of them": [fillet([[40, 0, 10], [0, 30, 10]])] },
    "bevel-one-edge": { "an edge of the top": [chamfer([[0, 15, 20]])], "a fillet": [fillet([[0, 30, 10]])] },
  },
  "edit-history": {
    "later-feature": { "the edge nearest you": [chamfer([[40, 0, 5]])], "the edge at the back": [chamfer([[0, 20, 5]])], "an edge of the top": [chamfer([[20, 0, 10]])], "a fillet": [fillet([[0, 0, 5]])] },
    widen: { "50 on the short side": [["parameters.change", { name: "d2", expression: "50 mm" }]] },
    thicker: { "the width, not the height": [["parameters.change", { name: "d1", expression: "12 mm" }]] },
    "restore-width": { "the short side": [["parameters.change", { name: "d2", expression: "40 mm" }]] },
    "roll-back": { "too far back": [["timeline.roll_to", { feature: { $feature: 1 } }]], "the chamfer deleted": [["timeline.delete", { feature: { $feature: "3" } }]] },
    "roll-forward": { "still before the chamfer": [["timeline.roll_to", { feature: { $feature: 2 } }]] },
  },
  "first-part": {
    "base-sketch": otherPlanes("XY"),
    footprint: { "to the left of the origin": [rect(0, 0, -40, 20)], "around the origin": [rect(-20, -10, 20, 10)], "near the origin, not on it": [rect(2, 2, 40, 20)], "too small to click": [rect(0, 0, 40, 2)] },
    "base-width": { "40 on an upright side": [size("l2", 40)], "4 for 40": [size("l1", 4)] },
    define: { "40 again": [size("l2", 40)], "2 for 20": [size("l2", 2)] },
    "finish-base": { "canceled instead of finished": [["sketch.cancel", {}]] },
    base: { "80 for 8": [extrude({ distance: 80 })] },
    "channel-start": { "on a side face": [sketch({ face: [20, 0, 4] })], "on the plane below": [sketch("XY")] },
    "channel-rectangle": {
      "along the part instead of across it": [rect(-2, 5, 42, 15)],
      "not past the edges": [rect(15, 2, 25, 18)],
      "at the end of the part": [rect(35, -2, 45, 22)],
    },
    "channel-sketch": { "10 on a long side": [size("l6", 10)], "100 for 10": [size("l5", 100)] },
    "finish-channel": { "canceled instead of finished": [["sketch.cancel", {}]] },
    "cut-channel": {
      "through the whole part": [extrude({ operation: "cut", through_all: true, direction: "negative" })],
      "added, not cut": [extrude({ operation: "join", distance: 4 })],
      "upward, into the air": [extrude({ operation: "cut", distance: 4, direction: "positive" })],
    },
    "round-corner": { "an edge of the bottom": [fillet([[0, 10, 0]])], "a chamfer": [chamfer([[0, 0, 4]])] },
  },
  "mirror-pattern": {
    "mirror-hole": { "the big hole": [["solid.mirror", { features: [{ $feature: "4" }], plane: "YZ" }]] },
    "pattern-row": {
      "2 holes": [["solid.pattern.rectangular", { features: [{ $feature: "6" }], dir1: [1, 0, 0], count1: 2, spacing1: 20 }]],
      "5 mm apart": [["solid.pattern.rectangular", { features: [{ $feature: "6" }], dir1: [1, 0, 0], count1: 3, spacing1: 5 }]],
      "the big hole": [["solid.pattern.rectangular", { features: [{ $feature: "4" }], dir1: [1, 0, 0], count1: 3, spacing1: 20 }]],
    },
    "pattern-ring": {
      "half a turn": [["solid.pattern.circular", { features: [{ $feature: "6" }], axis: { edge: [8, 0, 10] }, count: 4, angle: 180 }]],
      "around its own middle": [["solid.pattern.circular", { features: [{ $feature: "6" }], axis: { edge: [17.5, -25, 10] }, count: 4, angle: 360 }]],
    },
    "deeper-original": { "deeper, not wider": [["timeline.edit", { feature: { $feature: "6" }, set: { extent: { distance: "8 mm" } } }]], "18 wide": [["parameters.change", { name: "d3", expression: "18 mm" }]] },
  },
  "shell-hole": {
    "shell-block": {
      "open at the bottom": [["solid.shell", { faces: [[30, 20, 0]], thickness: 4, direction: "inside" }]],
      "open at the side": [["solid.shell", { faces: [[30, 0, 10]], thickness: 4, direction: "inside" }]],
      "walls outward": [["solid.shell", { faces: [[30, 20, 20]], thickness: 4, direction: "outside" }]],
    },
    "simple-hole": { "in a wall": [hole([30, 0, 10])], "in the rim": [hole([2, 20, 20])] },
    "counterbored-hole": { "in a wall": [hole([30, 0, 10], bore)], "a simple hole": [hole([42, 20, 4])], "a countersink": [hole([42, 20, 4], { type: "countersink", cs_diameter: 12, cs_angle: 90 })] },
  },
  "sketch-tools": {
    "start-practice": otherPlanes("XY"),
    arc: {
      "through (10, 5), a flatter arc": [["sketch.arc.three_point", { start: [0, 0], end: [20, 0], through: [10, 5] }]],
      "two straight lines": [["sketch.line", { points: [[0, 0], [10, 10], [20, 0]] }]],
    },
    "tangent-arc": { "from the left end": [["sketch.arc.tangent", { start: "a1.end", end: [-10, -10] }]], "a straight line": [line([20, 0], [30, -10])] },
    "cross-line": { "below the arc": [line([-5, -5], [25, -5])], "only half across": [line([-5, 5], [10, 5])] },
    trim: {
      "the line, not the arc": [["sketch.trim", { curve: "l1", at: [10, 5] }]],
      "the lower left end of the arc": [["sketch.trim", { curve: "a1", at: [0.5, 3] }]],
      "nothing trimmed": [],
    },
    "finish-practice": { "canceled instead of finished": [["sketch.cancel", {}]] },
    "start-plate": otherPlanes("XY"),
    plate: { "three sides": [triangle([0, 0], [30, 4], [26, 22])] },
    "level-bottom": { "the right side instead": [con("vertical", { line: "l2" })] },
    level: { "the top made level": [con("horizontal", { line: "l3" })] },
    parallel: { "perpendicular instead": [con("perpendicular", { a: "l1", b: "l4" })], "equal instead": [con("equal", { a: "l1", b: "l3" })] },
    "square-corner": { "parallel instead": [con("parallel", { a: "l2", b: "l4" })], "equal instead": [con("equal", { a: "l1", b: "l4" })] },
    equal: { "top and bottom parallel again": [con("parallel", { a: "l2", b: "l4" })] },
    round: { "2 for 4": [["sketch.fillet", { a: "l2", b: "l3", radius: 2 }]], "8 for 4": [["sketch.fillet", { a: "l2", b: "l3", radius: 8 }]] },
    "size-width": { "20, the height": [size("l1", 20)], "on the left side": [size("l4", 30)] },
    size: { "30 again": [size("l4", 30)], "nothing set": [] },
    offset: {
      outward: [["sketch.offset", { curves: ["l1", "l2", "l3", "l4", "a1"], distance: 2, side: [50, 40] }]],
      "4 for 2": [["sketch.offset", { curves: ["l1", "l2", "l3", "l4", "a1"], distance: 4, side: [15, 10] }]],
    },
    "finish-outline": { "canceled instead of finished": [["sketch.cancel", {}]] },
    extrude: {
      "the inner region": [extrude({ sketch: { $feature: 2 }, profiles: [{ point: [15, 10] }], distance: 3 })],
      "both regions": [extrude({ sketch: { $feature: 2 }, profiles: [{ point: [1, 1] }, { point: [15, 10] }], distance: 3 })],
    },
  },
  "sweep-loft": {
    "square-start": otherPlanes("XY"),
    "square-draw": { "10 across, not 20": [rect(-5, -5, 5, 5)], "from the origin": [rect(0, 0, 20, 20)] },
    square: { "canceled instead of finished": [["sketch.cancel", {}]] },
    plane: {
      "30 below": [["construct.plane", { refs: ["XY"], with: { offset: -30 } }]],
      "from the Front plane": [["construct.plane", { refs: ["XZ"], with: { offset: 30 } }]],
      "the plane made twice": [["construct.plane", { refs: ["XY"], with: { offset: 30 } }], ["construct.plane", { refs: ["XY"], with: { offset: 30 } }]],
    },
    "circle-start": otherPlanes("the new one"),
    "circle-draw": { "14 for the radius": [circle(0, 0, 14)], "beside the yellow dot": [circle(5, 5, 7)] },
    circle: { "canceled instead of finished": [["sketch.cancel", {}]] },
    loft: { "only the square, extruded": [extrude({ sketch: { $feature: 1 }, distance: 30, operation: "new" })] },
    "path-start": otherPlanes("XZ"),
    "path-draw": { "lying, not upright": [line([40, 0], [70, 0])], "from the origin": [line([0, 0], [0, 30])] },
    path: { "canceled instead of finished": [["sketch.cancel", {}]] },
    "profile-start": { ...otherPlanes("XY"), "on the upper plane": [sketch({ $feature: 2 })] },
    "profile-draw": { "4 for the radius": [circle(40, 0, 4)], "around the origin": [circle(0, 0, 2)] },
    profile: { "canceled instead of finished": [["sketch.cancel", {}]] },
    sweep: { "extruded instead": [extrude({ sketch: { $feature: 6 }, distance: 30, operation: "new" })] },
  },
  parameters: {
    "name-width": { "40 for the depth": [named("depth", 40)], "misspelled": [named("widht", 40)] },
    "name-depth": { "20 for the height": [named("height", 20)] },
    names: { "height made 50": [named("height", 50)], "called high": [named("high", 5)] },
    "outline-start": otherPlanes("XY"),
    outline: { "around the origin": [rect(-20, -10, 20, 10)] },
    width: { "40 typed as a number": [size("l1", 40)], "width on the right side, drawn 70 by 30": [undo, rect(0, 0, 70, 30), size("l2", "width")], "depth instead": [size("l1", "depth")] },
    depth: { "20 typed as a number": [size("l2", 20)], "width again": [size("l2", "width")] },
    "finish-outline": { "canceled instead of finished": [["sketch.cancel", {}]] },
    extrude: { "depth instead of height": [extrude({ sketch: { $feature: 1 }, distance: "depth" })] },
    resize: {
      "depth made 30 instead": [["parameters.change", { name: "depth", expression: "30 mm" }]],
      "height made 7.5 instead": [["parameters.change", { name: "height", expression: "7.5 mm" }]],
    },
    "row-compact": { "called Row 1": [row("Row 1")] },
    "row-long": { "called Compact 2": [row("Compact 2")] },
    "column-width": { "depth instead": [column("depth")] },
    "column-depth": { "height instead": [column("height")] },
    "column-height": { "nothing added": [] },
    "compact-width": { "in the row Long": [row("Long", { "param:width": "30 mm" })], "in the depth column": [row("Compact", { "param:depth": "30 mm" })] },
    sizes: { "in the row Compact": [row("Compact", { "param:height": "8 mm" })], "in the width column": [row("Long", { "param:width": "8 mm" })] },
    compact: { "Long activated": [["config.activate", { row: "Long" }]] },
    long: { "Compact activated again": [["config.activate", { row: "Compact" }]] },
  },
  "components-joints": {
    "base-start": otherPlanes("XY"),
    "base-draw": { "20 across, not 40": [rect(-10, -10, 10, 10)], "from the origin": [rect(0, 0, 40, 40)] },
    "base-outline": { "canceled instead of finished": [["sketch.cancel", {}]] },
    base: { downward: [extrude({ sketch: { $feature: 1 }, distance: 4, operation: "new", direction: "negative" })], "both ways": [extrude({ sketch: { $feature: 1 }, distance: 4, operation: "new", direction: "symmetric" })] },
    "arm-start": { "on the plane under the base": [sketch("XY")], "on a side of the base": [sketch({ face: [20, 0, 2] })] },
    "arm-draw": { "4 by 16": [rect(0, 0, 4, 16)], "from the corner of the base": [rect(-20, -20, -4, -16)] },
    "arm-outline": { "canceled instead of finished": [["sketch.cancel", {}]] },
    arm: {
      "joined to the base": [extrude({ sketch: { $feature: 3 }, distance: 3, operation: "join", profiles: [{ point: [8, 2] }] })],
      "down into the base": [extrude({ sketch: { $feature: 3 }, distance: 3, operation: "new", direction: "negative", profiles: [{ point: [8, 2] }] })],
    },
    components: { "only the base": [["component.from_bodies", { bodies: ["Body1"] }]] },
    joint: { "a rigid joint": [["joint.as_built", { type: "rigid", a: "Body1", b: "Body2", at: { point: [0, 0, 4], z: [0, 0, 1], x: [1, 0, 0] }, name: "Pivot" }]] },
    swing: { "30 degrees": [["joint.drive", { joint: "Pivot", value: 30 }]], "the other way": [["joint.drive", { joint: "Pivot", value: -60 }]] },
    "set-angle": { "90 degrees": [["joint.drive", { joint: "Pivot", value: 90 }]] },
  },
  "sheet-metal": {
    "outline-start": otherPlanes("XY"),
    "outline-draw": { "24 by 40": [rect(0, 0, 24, 40)], "around the origin": [rect(-20, -12, 20, 12)] },
    outline: { "canceled instead of finished": [["sketch.cancel", {}]] },
    base: { "extruded, not a flange": [extrude({ sketch: { $feature: 1 }, distance: 2 })] },
    "ear-start": { "on the edge of the sheet": [sketch({ face: [40, 12, 1] })], "on the Front plane": [sketch("XZ")] },
    "ear-draw": { "on the other end": [rect(-10, 8, 0, 16)], "at the corner": [rect(40, 0, 50, 8)] },
    "tab-outline": { "canceled instead of finished": [["sketch.cancel", {}]] },
    tab: { "extruded, not a tab": [extrude({ sketch: { $feature: 3 }, distance: 2, operation: "join" })] },
    "first-bend": {
      "on the edge at Y = 24": [["sheet.flange", { edges: [[20, 24, 2]], height: 14, body: "Bracket" }]],
      "10 high": [["sheet.flange", { edges: [[20, 0, 2]], height: 10, body: "Bracket" }]],
      "on the end without the tab": [["sheet.flange", { edges: [[0, 12, 2]], height: 14, body: "Bracket" }]],
    },
    "second-bend": {
      "14 high again": [["sheet.flange", { edges: [[20, 24, 2]], height: 14, body: "Bracket" }]],
      "on the end without the tab": [["sheet.flange", { edges: [[0, 12, 2]], height: 10, body: "Bracket" }]],
    },
    unfold: { "nothing unfolded": [] },
    refold: { "still flat": [] },
  },
  surfaces: {
    "open-sketch": otherPlanes("XY"),
    line: { "a rectangle": [rect(0, 0, 30, 10)], upward: [line([0, 0], [0, 30])] },
    finish: { "canceled instead of finished": [["sketch.cancel", {}]] },
    extrude: { "a solid, not a surface": [extrude({ sketch: { $feature: 1 }, distance: 20 })], downward: [["surface.extrude", { sketch: { $feature: 1 }, curves: ["l1"], distance: -20, body_name: "Skin" }]] },
    extend: {
      "the lower edge": [["surface.extend", { body: "Skin", edges: [[15, 0, 0]], distance: 5 }]],
      "a side edge": [["surface.extend", { body: "Skin", edges: [[30, 0, 10]], distance: 5 }]],
    },
    thicken: {
      "one side only": [["surface.thicken", { bodies: ["Skin"], thickness: 2, body_name: "Panel" }]],
      "1 for 2": [["surface.thicken", { bodies: ["Skin"], thickness: 1, symmetric: true, body_name: "Panel" }]],
    },
  },
  weldments: {
    "open-sketch": otherPlanes("XY"),
    layout: { "240 by 400": [rect(0, 0, 240, 400)], "40 by 24": [rect(0, 0, 40, 24)] },
    finish: { "canceled instead of finished": [["sketch.cancel", {}]] },
    members: {
      "butt corners": [["frame.member", { sketch: { $feature: 1 }, profile: { kind: "rect_tube", width: 40, height: 40, wall: 3 }, corner: "butt" }]],
      "a 4 mm wall": [["frame.member", { sketch: { $feature: 1 }, profile: { kind: "rect_tube", width: 40, height: 40, wall: 4 }, corner: "mitre" }]],
    },
  },
  "sketch-constraints": {
    open: otherPlanes("XY"),
    "base-lines": { "a rectangle": [rect(-10, 0, 10, 20)], "the two sides apart": [line([-11, 1], [10, 0]), line([14, 2], [15, 20])] },
    "top-arc": { "a line across the top": [line("l2.end", [-10, 21])], "a circle on top": [circle(0, 20, 10)] },
    outline: { "a line that misses the start": [line("a1.end", [-18, 4])] },
    "level-bottom": { "only the right side": [con("vertical", { line: "l2" })] },
    directions: { "the bottom once more": [con("horizontal", { points: ["l1.start", "l1.end"] })] },
    equal: { "the sides made parallel": [con("parallel", { a: "l2", b: "l3" })], "the left side made upright": [con("vertical", { line: "l3" })] },
    symmetry: { "the left side made upright": [con("vertical", { line: "l3" })] },
    tangent: { "made level, not tangent": [con("horizontal", { line: "l3" })] },
    place: { "not placed": [] },
    "bottom-size": { "20 on the right side instead": [size("l2", 20)], "30 for 20": [size("l1", 30)] },
    sizes: { "30 up the side": [size("l2", 30)] },
    finish: { "canceled instead of finished": [["sketch.cancel", {}]] },
    extrude: { "8 for 4": [extrude({ distance: 8 })] },
  },
  "threaded-holes": {
    clearance: {
      "Close fit": [["solid.hole", { position: [10, 10, 8], clearance: "M4", fit: "close" }]],
      M5: [["solid.hole", { position: [10, 10, 8], clearance: "M5", fit: "normal" }]],
      "tapped, not clearance": [["solid.hole", { position: [10, 10, 8], thread: "M4" }]],
    },
    "head-seat": {
      "no counterbore": [["solid.hole", { position: [10, 30, 8], clearance: "M4", fit: "normal" }]],
      "at (30, 10)": [["solid.hole", { position: [30, 10, 8], clearance: "M4", fit: "normal", type: "counterbore", cb_diameter: 8, cb_depth: 3 }]],
    },
    tap: {
      "clearance again": [["solid.hole", { position: [30, 10, 8], clearance: "M4", fit: "normal" }]],
      "M5 thread": [["solid.hole", { position: [30, 10, 8], thread: "M5" }]],
    },
    pattern: {
      "3 holes": [["solid.pattern.rectangular", { features: [{ $feature: "5" }], dir1: [1, 0, 0], count1: 3, spacing1: 10 }]],
      "along Y": [["solid.pattern.rectangular", { features: [{ $feature: "5" }], dir1: [0, 1, 0], count1: 2, spacing1: 20 }]],
      "the first hole": [["solid.pattern.rectangular", { features: [{ $feature: "3" }], dir1: [1, 0, 0], count1: 2, spacing1: 20 }]],
    },
  },
  "combine-bodies": {
    base: { "20 wide, 10 long": [block(0, 0, 0, 10, 20, 10)], "around the origin": [block(-10, -5, 0, 20, 10, 10)] },
    second: { "from (20, 0, 0)": [block(20, 0, 0, 20, 10, 10)], "joined at once": [block(10, 0, 0, 20, 10, 10, "join")] },
    join: { intersect: [combine("Body1", "Body2", "intersect")], cut: [combine("Body1", "Body2", "cut")] },
    cutter: { "from (10, 4, 0)": [block(10, 4, 0, 10, 2, 14)], "2 and 10 swapped": [block(10, 4, -2, 2, 10, 14)] },
    cut: { joined: [combine("Body1", "Body3", "join")], "the other way round": [combine("Body3", "Body1", "cut")] },
    mask: { "from (0, 0, 0)": [block(0, 0, 0, 15, 20, 10)], "20 long, 15 wide": [block(0, -5, 0, 20, 15, 10)] },
    intersect: { joined: [combine("Body1", "Body4", "join")], cut: [combine("Body1", "Body4", "cut")] },
  },  "guided-lofts": {
    "lower-start": otherPlanes("XY"),
    "upper-plane": { "40 above the front sheet": [["construct.plane", { refs: ["XZ"], with: { offset: 40 } }]], "40 down": [["construct.plane", { refs: ["XY"], with: { offset: -40 } }]] },
    "upper-start": { "on the lower sheet": [sketch("XY")], "on the front sheet": [sketch("XZ")] },
    "rail-start": otherPlanes("YZ"),
  },
  "config-suppression": {
    "single-row": { "called One": [["config.table", {}], row("One"), column("thickness")], "no column": [["config.table", {}], row("Single")] },
  },
  "capstone-stand": {
    "side-sketch": otherPlanes("XZ"),
    "foot-and-back": {
      "closed too early": [triangle([0, 0], [70, 0], [45, 90])],
      "the last click left out": [["sketch.line", { points: [[0, 0], [70, 0], [45, 90]] }]],
      "the top at 80": [["sketch.line", { points: [[0, 0], [70, 0], [45, 80], [39, 80]] }]],
    },
    profile: {
      "not closed": [["sketch.line", { points: ["l3.end", [15, 6], [6, 6], [6, 14], [0, 14]] }]],
      "the lip left out": [["sketch.line", { points: ["l3.end", [15, 6], [0, 6], "l1.start"] }]],
      "straight back to the start": [line("l3.end", "l1.start")],
    },
    repeat: { "the arrow not turned around": [["solid.pattern.rectangular", { features: [{ $feature: "7" }], dir1: [0, 1, 0], count1: 3, spacing1: 20 }]] },
  },
  "draft-and-split": {
    draft: {
      "only the two walls in front": [["solid.draft", { faces: [[0, -15, 10], [20, 0, 10]], angle: 3, neutral: "XY", pull: [0, 0, 1] }]],
      "5 degrees, as the box says at first": [["solid.draft", { faces: [[0, -15, 10], [20, 0, 10], [0, 15, 10], [-20, 0, 10]], angle: 5, neutral: "XY", pull: [0, 0, 1] }]],
    },
    split: { "with the other upright sheet": [["solid.split_body", { body: "Body1", plane: "XZ" }]] },
  },
  "move-copy-scale": {
    copy: { "moved, not copied": [["solid.move", { bodies: ["Body1"], translate: [0, 30, 0], copy: false }]] },
    rotate: {
      "around the copy's middle": [["solid.move", { bodies: ["Body1 (2)"], origin: [40, 35, 0], axis: [0, 0, 1], angle: 90, copy: false }]],
      "the first block instead": [["solid.move", { bodies: ["Body1"], origin: [30, 0, 0], axis: [0, 0, 1], angle: 90, copy: false }]],
    },
    scale: {
      "around another corner": [["solid.scale", { bodies: ["Body1 (2)"], factor: 0.5, origin: [20, 30, 0] }]],
      "the first block instead": [["solid.scale", { bodies: ["Body1"], factor: 0.5, origin: [30, 0, 0] }]],
    },
  },
  "ribs-and-webs": {
    "front-sketch": otherPlanes("XZ"),
    "outline-foot": {
      "to the left of the dot": [["sketch.line", { points: [[0, 0], [-40, 0], [-40, 4], [-4, 4]] }]],
      "closed at once": [["sketch.line", { points: [[0, 0], [40, 0], [40, 4], [4, 4]], closed: true }]],
      "the last spot left out": [["sketch.line", { points: [[0, 0], [40, 0], [40, 4]] }]],
    },
    outline: {
      "not back to the dot": [["sketch.line", { points: [[4, 4], [4, 40], [0, 40]] }]],
      "apart from the foot": [["sketch.line", { points: [[6, 4], [6, 40], [0, 40], [0, 0]] }]],
    },
  },
  gears: {
    support: { "on top of the sheet, not below it": [block(-15, -15, 0, 60, 30, 3)], "from the dot": [block(0, 0, -3, 60, 30, 3)] },
    "first-shaft": { "loose, not joined": [post(0, "new")], "at the other end": [post(30)] },
    shafts: { "20 away": [post(20)], "loose, not joined": [post(30, "new")] },
    large: { "module 2": [gear(40, 2)], "20 teeth": [gear(20)] },
    small: { "40 teeth again": [gear(40)], "module 2": [gear(20, 2)] },
    phase: { "the small gear turned": [["joint.drive", { joint: "Small pivot", value: 4.5 }]], "the other way": [["joint.drive", { joint: "Large pivot", value: -4.5 }]] },
    drive: { "the large gear driven": [["joint.drive", { joint: "Large pivot", value: 60 }]], "the other way": [["joint.drive", { joint: "Small pivot", value: -60 }]] },
  },
  "stitch-to-solid": {
    "open-sketch": otherPlanes("XY"),
    rectangle: { "20 by 30": [rect(0, 0, 20, 30)], "around the dot": [rect(-15, -10, 15, 10)] },
    finish: { "canceled instead of finished": [["sketch.cancel", {}]] },
    walls: { "a solid block": [extrude({ sketch: { $feature: 1 }, distance: 15 })] },
    "top-cap": { "the bottom again": [["surface.patch", { body: "Body1", edges: [[15, 0, 0], [30, 10, 0], [15, 20, 0]] }]] },
    stitch: { "the bottom lid left out": [["surface.stitch", { bodies: ["Body1", "Body3"] }]] },
  },
  "sheet-metal-flanges": {
    sketch: otherPlanes("XY"),
    outline: { "32 by 60": [rect(0, 0, 32, 60)], "around the dot": [rect(-30, -16, 30, 16)] },
    finish: { "canceled instead of finished": [["sketch.cancel", {}]] },
    stock: { "K Factor left as it was": [stock("Channel stock", { k_factor: 0.44 })], "another name": [stock("Stock")] },
    base: { "extruded, not a flange": [extrude({ sketch: { $feature: 1 }, distance: 2 })] },
    "inside-height": {
      "measured from the outside": [["sheet.flange", { body: "Body1", edges: [[30, 0, 2]], height: 16, radius: 3 }]],
      "the bend of the rule": [["sheet.flange", { body: "Body1", edges: [[30, 0, 2]], height: 16, height_from: "inner" }]],
      "the short side": [["sheet.flange", { body: "Body1", edges: [[60, 16, 2]], height: 16, height_from: "inner", radius: 3 }]],
    },
    "far-side": { "measured from the inside": [["sheet.flange", { body: "Body1", edges: [[30, 32, 2]], height: 12, height_from: "inner" }]] },
  },
  fasteners: {
    "lower-start": otherPlanes("XY"),
    "lower-draw": { "from the dot": [rect(0, 0, 30, 20)], "15 by 10": [rect(-7.5, -5, 7.5, 5)] },
    "lower-outline": { "canceled instead of finished": [["sketch.cancel", {}]] },
    "lower-hole": { "a hole as wide as the screw": [["solid.hole", { position: [0, 0, 3], diameter: 4, through_all: true }]] },
    "upper-start": { "on the sheet under the plate": [sketch("XY")] },
    "upper-draw": { "from the hole": [rect(0, 0, 15, 10)] },
    "upper-outline": { "canceled instead of finished": [["sketch.cancel", {}]] },
    "upper-plate": { "joined to the lower plate": [extrude({ sketch: { $feature: 4 }, distance: 3, operation: "join" })] },
  },
  "materials-and-mass": {
    "outline-1-start": otherPlanes("XY"),
    "outline-1-draw": { "10 by 20": [rect(0, 0, 10, 20)], "around the dot": [rect(-10, -5, 10, 5)] },
    "outline-1": { "canceled instead of finished": [["sketch.cancel", {}]] },
    aluminum: { steel: [made("Body1", "Steel")] },
    "outline-2-start": otherPlanes("XY"),
    "outline-2-draw": { "touching the block": [rect(20, 0, 40, 10)], "10 by 20": [rect(30, 0, 40, 20)] },
    "outline-2": { "canceled instead of finished": [["sketch.cancel", {}]] },
    steel: { "the second block": [made("Body2", "Steel")] },
    compare: { "the first block": [made("Body1", "Aluminum")], "steel, too": [made("Body2", "Steel")] },
    "remove-half": { "from the dot": [["solid.box", { corner: [30, 0, 0], length: 10, width: 10, height: 5, operation: "cut", targets: ["Body2"] }]] },
  },
  "hems-and-folds": {
    start: otherPlanes("XY"),
    outline: { "50 by 80": [rect(0, 0, 50, 80)], "around the dot": [rect(-40, -25, 40, 25)] },
    finish: { "canceled instead of finished": [["sketch.cancel", {}]] },
    stock: { "K Factor left as it was": [stock("Fold stock", { k_factor: 0.44 })], "another name": [stock("Stock")] },
    hem: { "the back edge": [["sheet.hem", { body: "Body1", edges: [[40, 50, 2]], length: 10, gap: 2 }]], "on top of the plate": [["sheet.hem", { body: "Body1", edges: [[40, 0, 2]], length: 10, gap: 2, flip: true }]] },
    "fold-line-start": { "on the sheet under the plate": [sketch("XY")] },
    "fold-line-draw": { "at 30": [line([0, 30], [80, 30])], "only halfway": [line([0, 35], [40, 35])] },
    "fold-line": { "canceled instead of finished": [["sketch.cancel", {}]] },
    fold: { "the far end kept still": [["sheet.fold", { body: "Body1", sketch: { $feature: 4 }, curve: "l1", angle: 90, fixed: [40, 45, 2] }]] },
    "path-start": otherPlanes("XZ"),
    "path-draw": { "only the upright line": [line([0, 2], [0, 14])], "to the right": [["sketch.line", { points: [[0, 2], [0, 14], [10, 14]] }]] },
    path: { "canceled instead of finished": [["sketch.cancel", {}]] },
  },
  "weldment-details": {
    "rail-start": otherPlanes("XY"),
    "rail-draw": { "200 long": [line([0, 0], [200, 0])], "at a slant": [line([0, 0], [220, 20])] },
    "rail-layout": { "canceled instead of finished": [["sketch.cancel", {}]] },
    "upright-start": otherPlanes("XZ"),
    "upright-draw": { "at the dot": [line([0, 0], [0, 160])], "100 tall": [line([200, 0], [200, 100])] },
    "upright-layout": { "canceled instead of finished": [["sketch.cancel", {}]] },
  },
  "assembly-patterns": {
    base: { "from the dot": [block(0, 0, 0, 80, 40, 3)], "on top of the sheet": [block(-10, -20, 0, 80, 40, 3)] },
    seed: { "at the dot": [block(0, 0, 0, 8, 8, 6)], "on the front half": [block(0, -14, 0, 8, 8, 6)] },
    row: { "along the short side": [["solid.pattern.rectangular", { components: ["Body2"], dir1: [0, 1, 0], count1: 3, spacing1: 24 }]], "to the left": [["solid.pattern.rectangular", { components: ["Body2"], dir1: [-1, 0, 0], count1: 3, spacing1: 24 }]] },
    mirror: { "in the sheet standing at the side": [["component.mirror", { components: ["Body2"], plane: "YZ", as: "instance", follow: true }]] },
  },
};
