// Right answers done another way than the demo, step by step, for tools/break-lessons.mjs: every one must be
// accepted, and so must the rest of the lesson built on it. Someone who did it right and reads "Not quite" is
// worse off than with a check that is too kind. Every checked step of lessons 1 to 10 needs at least one, or a
// text saying why there is no other way.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const centered = (x, y, cornerX, cornerY) => ["sketch.rectangle.center", { center: [x, y], corner: [cornerX, cornerY] }];
const outline = (...points) => ["sketch.line", { points: [...points, points[0]] }];
const line = (a, b) => ["sketch.line", { points: [a, b] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const size = (id, value) => ["sketch.dimension", { entities: [id], value }];
const between = (a, b, type, value) => ["sketch.dimension", { entities: [a, b], type, value }];
const together = (a, b) => ["sketch.constraint.coincident", { a, b }];
const undo = ["edit.undo", {}];
const named = (name, expression) => ["parameters.add", { name, expression, unit: "mm" }];
const row = (name, values = {}) => ["config.row", { name, values }];
const column = (param) => ["config.column", { param }];
const extrude = (params) => ["solid.extrude", params];
const revolve = (axis, angle = 360, more = {}) => ["solid.revolve", { axis, angle, ...more }];
const fillet = (edges, radius = 2) => ["solid.fillet", { edges, radius }];
const chamfer = (edges, distance = 2) => ["solid.chamfer", { edges, distance }];
const hole = (position, more = {}) => ["solid.hole", { position, diameter: 6, type: "simple", ...more }];
const bore = { type: "counterbore", cb_diameter: 12, cb_depth: 2 };
const set = (feature, distance) => ["timeline.edit", { feature: { $feature: feature }, set: { extent: { distance } } }];
const small = { features: [{ $feature: "6" }] };
const Z = { type: "world", axis: "Z" };
const ONE_WAY = "Only the button ends a sketch.";

export const OTHER_WAYS = {
  "first-sketch": {
    "start-sketch": { "turned around": [sketch("XY", { flip: true })] },
    "draw-line": { "a slanted one": [line([0, 0], [30, 20])], "two of them": [line([0, 0], [30, 20]), line([40, 0], [40, 20])] },
    "draw-rectangle": { "from the top right corner": [rect(5, 15, -35, -15)], "by its center": [centered(-15, 0, 5, 15)], "across the first line": [rect(-35, -35, 5, 15)] },
    "draw-circle": { "on the left": [circle(-60, 0, 10)], "big, and across the first line": [circle(45, 0, 35)], "with a line drawn and undone": [line([50, 0], [60, 5]), undo, circle(22, 0, 10)] },
    "finish-sketch": ONE_WAY,
  },
  "pin-it-down": {
    "start-sketch": { "turned around": [sketch("XY", { flip: true })] },
    "pin-corner": { "drawn near it, then moved onto it": [rect(5, 5, 50, 30), together("origin", "p1")], "taller than wide": [rect(0, 0, 25, 45)] },
    "loose-corner": { "made smaller": [["sketch.move_point", { point: "l2.end", to: [30, 15] }]], "only wider": [["sketch.move_point", { point: "l2.end", to: [55, 24] }]] },
    width: { "on the top side": [size("l3", 60)], "between the upright sides": [between("l4", "l2", "distance", 60)], "in centimeters": [size("l1", "6 cm")], "the height first": [size("l2", 30), size("l1", 60)] },
    height: { "on the right side": [size("l2", 30)], "between the level sides": [between("l1", "l3", "distance", 30)], "in inches": [size("l2", "30/25.4 in")] },
    "add-hole": { "small, in a corner": [circle(8, 8, 3)], "bigger, to the right": [circle(42, 15, 9)] },
    "hole-across": { "from the left side": [between("l4", "c1.center", "distance", 30)], "from the right side": [between("l2", "c1.center", "distance", 30)] },
    "hole-place": { "from the bottom side": [between("l1", "c1.center", "distance", 15)], "from the top": [between("l3", "c1.center", "distance", 15)] },
    "hole-size": { "by its radius": [["sketch.dimension", { entities: ["c1"], type: "radius", value: 5 }]], "in centimeters": [["sketch.dimension", { entities: ["c1"], type: "diameter", value: "1 cm" }]] },
    finish: ONE_WAY,
  },
  extrude: {
    "extrude-plate": { "in inches": [extrude({ distance: "8/25.4 in", profiles: [{ point: [70, 40] }] })], "8 typed as 0.8 cm": [extrude({ distance: "0.8 cm", profiles: [{ point: [10, 10] }] })] },
    "sketch-on-face": { "clicked at another spot": [sketch({ face: [70, 40, 8] })] },
    "notch-rectangle": {
      "from below, right to left": [rect(72, -8, 56, 14)],
      "by its center": [centered(20, 0, 28, 12)],
      "with four lines": [outline([56, 14], [72, 14], [72, -8], [56, -8])],
      "wide, under the hole": [rect(10, 10, 70, -20)],
      "right at the plate's right edge": [rect(60, 14, 80, -8)],
    },
    "finish-notch-sketch": ONE_WAY,
    cut: {
      "20 mm deep, past the plate": [extrude({ operation: "cut", distance: 20, direction: "negative" })],
      "8 mm deep": [extrude({ operation: "cut", distance: 8, direction: "negative" })],
      "both ways": [extrude({ operation: "cut", distance: 40, direction: "symmetric" })],
      "only the part of it on the plate": [extrude({ operation: "cut", through_all: true, direction: "negative", profiles: [{ point: [64, 7] }] })],
    },
  },
  revolve: {
    "front-sketch": { "with its own axes the other way": [sketch("XZ")] },
    "half-section": {
      "from the top right corner": [rect(25, 40, 8, 5)],
      "by its center": [centered(20, 20, 28, 40)],
      "with four lines": [outline([10, 0], [20, 0], [20, 30], [10, 30])],
      "close to the axis": [rect(0.5, 0, 12, 30)],
      "partly below the dot": [rect(10, -10, 20, 25)],
    },
    "finish-bushing-sketch": ONE_WAY,
    "revolve-bushing": { "the axis pointing down": [revolve({ origin: [0, 0, 0], dir: [0, 0, -1] })], "a new body": [revolve(Z, 360, { operation: "new" })] },
    "flange-sketch": { "with its own axes the other way": [sketch("XZ")] },
    "flange-profile": {
      "from its far corner": [rect(32, 4, 20, 0)],
      "starting inside the wall": [rect(16, 0, 32, 4)],
      "halfway up": [rect(20, 12, 34, 18)],
      "at the top": [rect(20, 26, 32, 30)],
      "lower than the tube": [rect(18, -4, 32, 3)],
    },
    "finish-flange-sketch": ONE_WAY,
    "revolve-flange": { "the axis pointing down": [revolve({ origin: [0, 0, 0], dir: [0, 0, -1] }, 360, { operation: "join" })] },
  },
  "fillet-chamfer": {
    "round-one-edge": { "clicked near its end": [fillet([[0, 0, 19]])], "in centimeters": [fillet([[0, 0, 10]], "0.2 cm")] },
    "several-edges": { "the right one first": [fillet([[40, 30, 10], [40, 0, 10]])], "one after the other": [fillet([[40, 0, 10]]), fillet([[40, 30, 10]])] },
    "bevel-one-edge": { "in centimeters": [chamfer([[0, 30, 10]], "0.2 cm")] },
  },
  "edit-history": {
    "later-feature": { "clicked near its end": [chamfer([[0, 0, 9]])] },
    widen: { "in centimeters": [["parameters.change", { name: "d1", expression: "5 cm" }]] },
    thicker: { "without a unit": [set("2", "12")], "in centimeters": [set("2", "1.2 cm")] },
    "restore-width": { "with undo-like steps": [["parameters.change", { name: "d1", expression: "45 mm" }], ["parameters.change", { name: "d1", expression: "40" }]] },
    "roll-back": "The mark in History has one place just before the chamfer.",
    "roll-forward": { "onto the chamfer": [["timeline.roll_to", { feature: { $feature: 3 } }]] },
  },
  "first-part": {
    "base-sketch": { "turned around": [sketch("XY", { flip: true })] },
    footprint: { "the corner moved onto the origin": [rect(5, 5, 60, 45), together("origin", "p1")], "taller than wide": [rect(0, 0, 15, 50)] },
    "base-width": { "both sizes at once": [size("l2", 20), size("l1", 40)], "on the top side": [size("l3", 40)], "in centimeters": [size("l1", "4 cm")] },
    define: { "on the left side": [size("l4", 20)], "in centimeters": [size("l2", "2 cm")] },
    "finish-base": ONE_WAY,
    base: { "in inches": [extrude({ distance: "8/25.4 in" })] },
    "channel-start": { "clicked at another spot": [sketch({ face: [30, 15, 8] })] },
    "channel-rectangle": {
      "from below, to the right": [rect(33, -5, 28, 30)],
      "with four lines": [outline([12, -3], [22, -3], [22, 24], [12, 24])],
      "by its center": [centered(20, 10, 25, 25)],
    },
    "channel-sketch": { "size on the bottom side": [size("l7", 10)], "in centimeters": [size("l5", "1 cm")] },
    "finish-channel": ONE_WAY,
    "cut-channel": { "in centimeters": [extrude({ operation: "cut", distance: "0.4 cm", direction: "negative" })] },
    "round-corner": { "clicked near its end": [fillet([[0, 0, 7]])] },
  },
  "mirror-pattern": {
    "mirror-hole": { "toward the back": [["solid.mirror", { ...small, plane: "XZ" }]] },
    "pattern-row": { "to the left": [["solid.pattern.rectangular", { ...small, dir1: [-1, 0, 0], count1: 3, spacing1: 20 }]] },
    "pattern-ring": { "the other way around": [["solid.pattern.circular", { ...small, axis: "Z", count: 4, angle: -360 }]], "around the upright line": [["solid.pattern.circular", { ...small, axis: "Z", count: 4, angle: 360 }]] },
    "deeper-original": { "in centimeters": [["parameters.change", { name: "d3", expression: "0.8 cm" }]] },
  },
  "shell-hole": {
    "shell-block": { "clicked near a corner": [["solid.shell", { faces: [[5, 5, 20]], thickness: "0.4 cm", direction: "inside" }]] },
    "simple-hole": { "near the back": [hole([12, 28, 4])], "all the way down": [hole([18, 20, 4], { through_all: true })] },
    "counterbored-hole": { "near the front": [hole([46, 13, 4], bore)] },
  },
  "sketch-tools": {
    "start-practice": { "turned around": [sketch("XY", { flip: true })] },
    arc: { "from the right end": [["sketch.arc.three_point", { start: [20, 0], end: [0, 0], through: [10, 10] }]] },
    "cross-line": { "from the right": [line([25, 5], [-5, 5])] },
    plate: { "the other way around": [outline([0, 0], [-4, 17], [26, 22], [30, 4])] },
    "level-bottom": { "both sides at once": [["sketch.constraint.vertical", { line: "l2" }], ["sketch.constraint.horizontal", { line: "l1" }]] },
    "size-width": { "as a sum": [size("l1", "15*2")], "both sides at once": [size("l4", 20), size("l1", 30)] },
    size: { "as a sum": [size("l4", "10+10")] },
    offset: { "typed as a sum": [["sketch.offset", { curves: ["l1", "l2", "l3", "l4", "a1"], distance: "1+1", side: [5, 5] }]] },
  },
  "sweep-loft": {
    "square-draw": { "from the other corner": [rect(10, 10, -10, -10)], "by its center": [centered(0, 0, 10, 10)] },
    "path-draw": { "drawn from the top down": [line([40, 30], [40, 0])] },
  },
  parameters: {
    "name-width": { "all three at once": [named("height", 5), named("depth", 20), named("width", 40)] },
    "name-depth": { "as a sum": [named("depth", "10+10")] },
    outline: { "another size, up first": [rect(0, 0, 15, 55)] },
    width: { "on the top side": [size("l3", "width")] },
    depth: { "on the left side": [size("l4", "depth")] },
    resize: { "in centimeters": [["parameters.change", { name: "width", expression: "6 cm" }]] },
    "row-compact": { "both rows at once": [row("Compact"), row("Long")] },
    "column-width": { "Compact set to 30 at once": [column("width"), row("Compact", { "param:width": "30 mm" })] },
    "column-height": { "Long set to 8 at once": [column("height"), row("Long", { "param:height": "8 mm" })] },
  },
  "components-joints": {
    "base-draw": { "from the other corner": [rect(20, 20, -20, -20)] },
    base: { "4 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "2+2", operation: "new" })] },
    arm: { "3 as a sum": [extrude({ sketch: { $feature: 3 }, distance: "1+2", operation: "new", profiles: [{ point: [8, 2] }] })] },
  },
  "sheet-metal": {
    "outline-draw": { "from the other corner": [rect(40, 24, 0, 0)] },
    "ear-draw": { "from the other corner": [rect(50, 16, 40, 8)] },
    "first-bend": { "14 as a sum": [["sheet.flange", { edges: [[10, 0, 2]], height: "7+7", body: "Bracket", name: "First bend" }]] },
  },
  surfaces: {
    line: { "from the right end": [line([30, 0], [0, 0])] },
    thicken: { "2 as a sum": [["surface.thicken", { bodies: ["Skin"], thickness: "1+1", symmetric: true, body_name: "Panel" }]] },
  },
  weldments: {
    layout: { "from the other corner": [rect(400, 240, 0, 0)] },
  },
  "sketch-constraints": {
    "level-bottom": { "with the Horizontal/Vertical button, both sides at once": [["sketch.constraint.horizontal_vertical", { line: "l1" }], ["sketch.constraint.horizontal_vertical", { line: "l2" }]] },
    directions: { "with the Horizontal/Vertical button": [["sketch.constraint.horizontal_vertical", { line: "l2" }]] },
    equal: { "the left side picked first": [["sketch.constraint.equal", { a: "l3", b: "l2" }]] },
    "bottom-size": { "as a sum": [size("l1", "10+10")] },
    sizes: { "the left side instead, as a sum": [size("l3", "10+10")] },
    tangent: { "on the left side, the same shape": [["sketch.constraint.tangent", { a: "l3", b: "a1" }]] },
  },
  "threaded-holes": {
    clearance: { "4.5 typed as a diameter": [["solid.hole", { position: [10, 10, 8], diameter: 4.5, through_all: true }]] },
  },
  "combine-bodies": {
    base: { "as sums": [["solid.box", { corner: [0, 0, 0], length: "10+10", width: "5+5", height: 10, operation: "new" }]] },
  },  "guided-lofts": {
    "lower-start": { "turned around": [sketch("XY", { flip: true })] },
  },
  "config-suppression": {
    "single-row": { "the column first": [["config.table", {}], column("thickness"), row("Single")] },
  },
  "capstone-stand": {
    "foot-and-back": { "line by line": [line([0, 0], [70, 0]), line("l1.end", [45, 90]), line("l2.end", [39, 90])] },
    profile: { "from the start, the other way around": [["sketch.line", { points: ["l1.start", [0, 14], [6, 14], [6, 6], [15, 6], "l3.end"] }]] },
  },
  "ribs-and-webs": {
    "outline-foot": {
      "from the other end": [["sketch.line", { points: [[4, 4], [40, 4], [40, 0], [0, 0]] }]],
      "line by line": [line([0, 0], [40, 0]), line([40, 0], [40, 4]), line([40, 4], [4, 4])],
    },
    outline: { "from the dot up": [["sketch.line", { points: [[0, 0], [0, 40], [4, 40], [4, 4]] }]] },
  },
  gears: {
    support: { "placed by its middle": [["solid.box", { center: [15, 0, -1.5], length: 60, width: 30, height: 3 }]] },
    shafts: { "4 as a sum": [["solid.cylinder", { diameter: "2+2", height: 4, base: [30, 0, 0], operation: "join" }]] },
  },
  "stitch-to-solid": {
    rectangle: { "from the other corner": [rect(30, 20, 0, 0)] },
    stitch: { "picked in another order": [["surface.stitch", { bodies: ["Body1", "Body3", "Body2"] }]] },
  },
  "sheet-metal-flanges": {
    outline: { "from the other corner": [rect(60, 32, 0, 0)] },
    "far-side": { "12 as a sum": [["sheet.flange", { body: "Body1", edges: [[20, 32, 2]], height: "6+6" }]] },
  },
  fasteners: {
    "lower-draw": { "from the other corner": [rect(15, 10, -15, -10)], "from the middle": [centered(0, 0, 15, 10)] },
    "upper-draw": { "from the other corner": [rect(15, 10, -15, -10)] },
    "lower-hole": { "4.5 typed as a diameter": [["solid.hole", { position: [0, 0, 3], diameter: 4.5, through_all: true, targets: ["Body1"] }]] },
  },
  "materials-and-mass": {
    "outline-1-draw": { "from the other corner": [rect(20, 10, 0, 0)] },
    "outline-2-draw": { "from the other corner": [rect(50, 10, 30, 0)] },
  },
  "hems-and-folds": {
    outline: { "from the other corner": [rect(80, 50, 0, 0)] },
    hem: { "10 as a sum": [["sheet.hem", { body: "Body1", edges: [[30, 0, 2]], length: "5+5", gap: 2 }]] },
    "fold-line-draw": { "from the right end": [line([80, 35], [0, 35])] },
  },
  "weldment-details": {
    "rail-cap": { "3 as a sum": [["frame.end_cap", { faces: [{ face: [0, 18, 0], body: "Rect Tube 40x40x3", index: "$face" }], thickness: "1+2" }]] },
  },
  "assembly-patterns": {
    base: { "placed by its middle": [["solid.box", { center: [30, 0, -1.5], length: 80, width: 40, height: 3 }]] },
    seed: { "placed by its middle": [["solid.box", { center: [4, 10, 3], length: 8, width: 8, height: 6, operation: "new" }]], "with Join, which leaves it apart from the base, a part of its own": [["solid.box", { corner: [0, 6, 0], length: 8, width: 8, height: 6, operation: "join" }]] },
  },
  "capstone-phone-stand": {
    "name-width": { "both names at once": [named("width", 60), ["parameters.add", { name: "angle", expression: 60, unit: "deg" }]] },
    "bottom-size": { "as a sum": [size("l1", "30+30")] },
    "ledge-outline": { "from the far corner": [["sketch.rectangle.two_point", { p0: [4, "-width"], p1: [-8, 0] }], ["sketch.constraint.horizontal", { points: ["origin", "l4.start"] }]] },
  },
  "capstone-stepped-shaft": {
    "thin-half": { "in two goes": [line([0, 0], [4, 0]), line([4, 0], [4, -20])] },
    keyway: { "toward the back": [extrude({ distance: 10, operation: "cut", direction: "negative" })] },
  },
  "capstone-tool-holder": {
    outline: { "by its center": [centered(45, 15, 90, 30)] },
    row: { "8 typed as a sum": [["solid.pattern.rectangular", { features: [{ $feature: "4" }], dir1: [1, 0, 0], count1: "3+3", spacing1: "7+7" }]] },
    "text-sketch": { "on the sheet in front": [sketch("XZ", { flip: true })], "on the front itself, with its edges": [sketch({ face: [45, 0, 12] }, { project_edges: true })] },
  },
  "capstone-pipe-clamp": {
    "block-1": { "9.5 as a sum": [["solid.box", { corner: [-25, -10, -10], length: 50, width: 20, height: "9+0.5", operation: "new" }]] },
    "hole-left": { "clicked a tenth of a millimeter off": [["solid.hole", { position: [-19, 0.1, 10], clearance: "M4", fit: "normal", targets: ["Body1", "Body2"] }]] },
  },
  "capstone-cable-clip": {
    "lower-arm": { "in two goes": [["sketch.line", { points: [[0, 0], [32, 0], [32, 3]], infer: true }], ["sketch.line", { points: [[32, 3], [3, 3]], infer: true }]] },
    extrude: { "16 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "8+8", direction: "symmetric" })] },
    hole: { "one millimeter off": [["solid.hole", { position: [25, 1, 3], diameter: 4 }]] },
  },
  "capstone-shelf-bracket": {
    foot: { "in two goes": [["sketch.line", { points: [[10, 0], [50, 0], [50, 4]] }], line([50, 4], [14, 4])] },
    "hole-1": { "two millimeters off": [["solid.hole", { position: [40, -9, 4], diameter: 4 }]] },
    resize: { "in centimeters": [["parameters.change", { name: "shelf_depth", expression: "3.6 cm" }]] },
  },
  "capstone-drawer-handle": {
    "left-foot": { "in two goes": [["sketch.line", { points: [[0, 0], [10, 0], [10, 24]], infer: true }], ["sketch.line", { points: [[10, 24], [86, 24]], infer: true }]] },
    "left-width": { "as a sum": [size("l1", "5+5")] },
    fillets: { "the right one first": [fillet([[86, 0, 24], [10, 0, 24]], 3)] },
    "left-tap": {
      "one millimeter off": [["solid.hole", { position: [5.5, 1, 0], thread: "M4", depth: 12, tip_angle: "118 deg" }]],
      "with a flat end": [["solid.hole", { position: [5, 0, 0], thread: "M4", depth: 12 }]],
    },
  },
  "capstone-hose-adapter": {
    "thin-half": { "in two goes": [line([0, 0], [8, 0]), line([8, 0], [8, -20])] },
    shell: { "the bottom first": [["solid.shell", { faces: [[0, 0, -40], [0, 0, 0]], thickness: 2, direction: "inside" }]] },
    "small-bevel": { "clicked on the other side": [chamfer([[-8, 0, 0]], 0.5)] },
  },
  "capstone-laptop-riser": {
    "outline-shape": { "from the far corner back to the dot": [rect(280, 200, 0, 0)] },
  },
  "capstone-bookend": {
    "outline-foot": { "the three lines one by one": [["sketch.line", { points: [[0, 0], [60, 0]], infer: true }], ["sketch.line", { points: ["l1.end", [60, 5]], infer: true }], ["sketch.line", { points: ["l2.end", [5, 5]], infer: true }]] },
  },
  "capstone-door-wedge": {
    "side-sheet": { "turned around": [sketch("XZ")] },
    "ridge-section": { "from the other corner": [rect(26, 8, 24, 6)] },
  },
  "capstone-cookie-cutter": {
    "left-half": { "from the bottom up": [["sketch.line", { points: [[0, -30], [-8, -8], [-30, 0], [-8, 8], [0, 30]] }]] },
    outline: { "from the top down": [["sketch.line", { points: [[0, 30], [8, 8], [30, 0], [8, -8], [0, -30]] }]] },
    "rim-plane": { "18 as a sum": [["construct.plane", { refs: ["XY"], with: { offset: "9+9" } }]] },
    "rim-star": { "from the top down": [["sketch.line", { points: [[0, 30], [8, 8], [30, 0], [8, -8], [0, -30]] }]] },
  },
  "capstone-hook-rail": {
    "plate-outline": { "from the other corner": [rect(220, 32, 0, 0), ["sketch.finish", {}]] },
    "hook-outline": { "the other way around": [["sketch.line", { points: [[12, 6], [12, 12], [38, 12], [38, 28], [44, 28], [44, 6]], closed: true, infer: true }]] },
  },
  "capstone-key-holder": {
    outline: { "from the other corner": [rect(180, 70, 0, 0)] },
    "shelf-outline": { "from the other corner": [rect(170, 66, 10, 60)] },
  },
  "capstone-pen-cup": {
    sketch: { "turned around": [sketch("XZ")] },
    profile: { "from the other corner": [rect(30, 90, 0, 0)] },
  },
  "capstone-coaster": {
    outline: { "a small circle": [circle(0, 0, 20)] },
    "seat-circle": { "a small circle": [circle(0, 0, 12)] },
  },
  "capstone-curtain-bracket": {
    "plate-outline": { "from the other corner": [rect(30, 60, 0, 0)] },
    "arm-outline": { "from the other corner": [rect(34, 55, 26, 6)] },
    "cradle-right": { "from the inside corner back": [["sketch.line", { points: [[26, 53], [26, 73], [30, 73], [30, 49], [0, 49]], infer: true }]] },
  },
  "capstone-plant-label": {
    outline: { "the other way around": [outline([0, 0], [-15, 20], [-15, 120], [15, 120], [15, 20])] },
    panel: { "from the other corner": [rect(11, 100, -11, 55)] },
    "tie-circle": { "a bigger circle": [circle(0, 111, 3)] },
  },
  "capstone-bottle-cap": {
    profile: { "from the far corner": [rect(16, 24, 0, 0)] },
    "ridge-section": { "from the outside in": [rect(17, 0.6, 15, -0.6)] },
  },
  "capstone-headphone-hanger": { "plate-draw": { "from the upper right": [rect(15, 25, -15, -25)] } },
  "capstone-wall-vent-cover": { slot: { "from right to left": [["sketch.slot.center_to_center", { p0: [25, -24], p1: [-25, -24], width: 4 }]] } },
  "capstone-tape-dispenser": {
    "pocket-sketch": { "from the upper right": [rect(58, 12, 5, -12)] },
    "blade-sketch": { "a little farther back": [rect(104, -12, 106, 12)] },
  },
  "capstone-picture-frame-corner": {
    "rabbet-outline": { "from the upper right": [rect(85, 25, 15, 15)] },
    "slot-outline": { "from right to left": [["sketch.slot.center_to_center", { p0: [46, 7], p1: [38, 7], width: 4 }]] },
  },
  "capstone-bracket": {
    "start-outline": { "turned around": [sketch("XZ")] },
    "finish-outline": ONE_WAY,
  },
  "capstone-enclosure": {
    "draw-outline": { "from the far corner": [rect(60, 40, 0, 0)] },
  },
  "capstone-frame": {
    "start-front": { "turned around": [sketch("XZ")] },
    "draw-top": { "as a rectangle": [rect(0, 0, 400, 240)] },
  },
  "capstone-molded-case": {
    "first-guide": { "from right to left": [line([52, 16], [8, 16])] },
  },
  "capstone-surface-scoop": {
    "draw-outline": { "from the far corner": [rect(60, 40, 0, 0)] },
    "draw-handle": { "a little to the left": [rect(22, 38, 34, 110)] },
  },
  "capstone-jar-lid": {
    "draw-grip": { "from outside in, a little longer": [line([25.5, 0], [21.5, 0])] },
  },
};
