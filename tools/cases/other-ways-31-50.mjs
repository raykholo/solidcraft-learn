// Right answers done another way than the demo in lessons 31 to 50, step by step, for tools/break-lessons.mjs, in
// the same shape as ../other-ways.mjs: only steps that file doesn't have. Every one must be accepted, and so must
// the rest of the lesson built on it. A text says why there is no other way.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const line = (...points) => ["sketch.line", { points }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const moved = (point, to) => ["sketch.move_point", { point, to }];
const centered = (center, length, width, height, more = {}) => ["solid.box", { center, length, width, height, ...more }];
const cylinder = (base, diameter, height, operation = "new", more = {}) => ["solid.cylinder", { base, diameter, height, operation, ...more }];
const extrude = (params) => ["solid.extrude", params];
const hole = (position, diameter, more = {}) => ["solid.hole", { position, diameter, ...more }];
const parts = (...bodies) => ["component.from_bodies", { bodies }];
const ONE_WAY = "Only the button ends a sketch.";
const ONE_PART = "There is one body to click and nothing to set.";
const turned = { "turned around": [sketch("XY", { flip: true })] };

// Lesson 33
const boss = (position) => ["plastic.boss", { position, diameter: 6, height: 12, hole_diameter: 3 }];
const snap = (position, more = {}) => ["plastic.snap_fit", { position, direction: [0, 0, 1], hook: [0, -1, 0], length: 16, thickness: 1, width: 6, catch_depth: 1, catch_length: 2, ...more }];
// Lesson 34
const Z_UP = { z: [0, 0, 1], x: [1, 0, 0] };
const drive = (joint, value) => ["joint.drive", { joint, value }];
// These sizes are plain numbers: the command takes no text such as "2+2" for them.
const gear = (teeth, module = 1) => ["gear.insert", { module, teeth, face_width: 4, bore_diameter: 5 }];
const undo = ["edit.undo", {}];
// Lesson 36
const rule = (name) => ["sheet.manage_rules", { name, thickness: "0.2 cm", bend_radius: "0.2 cm", k_factor: "0.5", active: true }];
const flange = (edge, height, more = {}) => ["sheet.flange", { body: "Body1", edges: [edge], height, ...more }];
// Lesson 37
const fastener = (family, at, more = {}) => ["parts.fastener", { family, at, ...more }];
const M4 = { clearance: "M4", fit: "normal" };
// Lesson 38
const made = (body, material) => ["material.assign", { bodies: [body], material }];
// Lesson 40
const TUBE = { kind: "rect_tube", width: 40, height: 40, wall: 3 };
const LYING = { face: [100, 0, 20], body: "Rect Tube 40x40x3", index: 17 };
const STANDING = { face: [180, 0, 80], body: "Rect Tube 40x40x3 (2)", index: 17 };
// Lesson 42
const arc = (start, end, through) => ["sketch.arc.three_point", { start, end, through }];
const LOWER = { sketch: { $feature: 1 } };
const UPPER = { sketch: { $feature: 3 } };
// Lesson 43
const fillet = (edge, params) => ["solid.fillet", { edges: [edge], ...params }];
const chamfer = (edge, params) => ["solid.chamfer", { edges: [edge], ...params }];
// Lesson 44
const measure = (view, direction) => ["drawing.dimension.add", { view: { $view: view }, kind: { overall: { body: "Body1", direction } } }];
const across = (...points) => ["drawing.view.section", { parent: { $view: "Above Front" }, line: { kind: "full", points, arrows: "left" } }];
const title = (title_block_overrides) => ["drawing.sheet.set", { sheet: "Sheet 1", title_block_overrides }];
const typed = (name, number) => ({ "one box after the other": [title({ title: name }), title({ title: name, identification_number: number })], "a slip put right": [title({ title: number, identification_number: name }), title({ title: name, identification_number: number })] });
const standardViews = { "the name left as it was": [["drawing.create", { standard_views: true }]] };
// Lesson 45
const row = (name, thickness, suppressed) => ["config.row", { name, values: { "param:thickness": thickness, "suppress:$feature:3": suppressed } }];
const activate = (name) => ["config.activate", { row: name }];
// Lesson 46
const pin = (params) => ["timeline.redefine", { feature: { $feature: 4 }, command: "solid.cylinder", params: { base: [0, 0, -2], height: 12, operation: "new", ...params } }];
// Lesson 47
const show = (view) => ["explode.show", view ? { view } : {}];
// Lesson 48
const balloon = (point, part, spot) => ["drawing.balloon.add", { view: { $view: "Front" }, edge: { point, path: [{ $part: part }] }, at: spot }];
// Lesson 49
const detail = (radius, spot) => ["drawing.view.detail", { parent: { $view: "Above Front" }, boundary: { circle: { centre: [12, 8], radius } }, scale: "4:1", place: { at: spot } }];
// Lesson 50
const between = (a, b, value) => ["sketch.dimension", { entities: [a, b], type: "distance", value }];

export const OTHER_WAYS = {
  "direct-edits": {
    box: { "placed by its middle": [centered([20, 10, 5], 40, 20, 10, { operation: "new" })] },
    hole: { "Extents set to All": [hole([15, 10, 10], 6, { through_all: true })], "from below": [hole([15, 10, 0], 6, { through_all: true })] },
    lengthen: { "clicked near a corner": [["solid.press_pull", { face: [40, 3, 2], distance: 10 }]], "10 as a sum": [["solid.press_pull", { face: [40, 10, 5], distance: "5+5" }]] },
    thicken: { "clicked near its end": [["solid.offset_face", { faces: [[45, 0, 2]], distance: 2 }]], "in centimeters": [["solid.offset_face", { faces: [[25, 0, 5]], distance: "0.2 cm" }]] },
    heal: { "clicked on the other side of the wall": [["face.delete", { faces: [[12, 10, 5]], heal: true }]], "clicked at the back, near the top": [["face.delete", { faces: [[15, 13, 8]], heal: true }]] },
  },
  "pattern-on-path": {
    plate: { "placed by its middle": [centered([20, 12.5, -1.5], 40, 25, 3, { operation: "new" })] },
    "route-sketch": { "clicked at another spot": [sketch({ face: [5, 20, 0] }, { project_edges: false })], "the flat sheet, which lies in the top of the plate": [sketch("XY")] },
    line: { "drawn too long, then its end dragged into place": [line([5, 5], [30, 8]), moved("l1.end", [25, 5])] },
    // The tangent arc's middle is (25, 15) and its radius 10; this is the point halfway along it.
    bend: { "the same arc by three points": [["sketch.arc.three_point", { start: "l1.end", end: [35, 15], through: [32.071067811865476, 7.928932188134524] }]] },
    finish: ONE_WAY,
    stud: { "by its radius": [["solid.cylinder", { radius: 1, height: 4, base: [5, 5, 0], axis: "Z", operation: "new" }]], "2 as a sum": [cylinder([5, 5, 0], "1+1", 4, "new", { axis: "Z" })] },
    pattern: { "8 as a sum": [["solid.pattern.path", { bodies: ["Body2"], path_sketch: { $feature: 2 }, path: ["l1", "a1"], count: 5, orientation: "identical", spacing: "4+4" }]] },
  },
  "molded-part-features": {
    box: { "placed by its middle": [centered([30, 20, 10], 60, 40, 20)] },
    shell: { "clicked near a corner": [["solid.shell", { faces: [[3, 3, 20]], thickness: 2 }]], "in centimeters": [["solid.shell", { faces: [[30, 20, 20]], thickness: "0.2 cm" }]] },
    "first-post": { "a little farther from the walls": [boss([12, 11, 2])], "a little closer to the walls": [boss([8, 8, 2])] },
    "second-post": { "a little farther from the walls": [boss([48, 28, 2])], "a little closer to the walls": [boss([52, 32, 2])] },
    lip: { "clicked on the front wall": [["plastic.lip", { face: [30, 1, 20], width: 1, height: 2 }]], "clicked on the right wall": [["plastic.lip", { face: [59, 20, 20], width: 1, height: 2 }]] },
    snap: { "a little to the left": [snap([26, 5, 2])], "a little farther from the wall": [snap([30, 6, 2])], "16 as a sum": [snap([30, 5, 2], { length: "8+8" })] },
  },
  gears: {
    "first-shaft": { "by its radius": [["solid.cylinder", { radius: 2, height: 4, base: [0, 0, 0], operation: "join" }]], "starting inside the base": [cylinder([0, 0, -3], 4, 7, "join")] },
    component: ONE_PART,
    large: { "module 2 first, taken back with Undo": [gear(40, 2), undo, gear(40)] },
    "large-pivot": { "the lower rims of both": [["joint.create", { type: "revolute", a: { occurrence: "Spur Gear M1 Z40", point: [0, 0, 0], ...Z_UP }, b: { occurrence: "Body1", point: [30, 0, 0], ...Z_UP }, flip: true, name: "Large pivot" }]] },
    small: { "40 teeth first, taken back with Undo": [gear(40), undo, gear(20)] },
    "small-pivot": { "the lower rim of the hole": [["joint.as_built", { type: "revolute", a: "Spur Gear M1 Z20", b: "Body1", at: { point: [0, 0, 0], ...Z_UP }, name: "Small pivot" }]] },
    "gear-link": { "5 and 10, which is the same ratio": [["joint.gear", { a: "Small pivot", b: "Large pivot", ra: 5, rb: 10 }]] },
    phase: { "9 first, then 4.5": [drive("Large pivot", 9), drive("Large pivot", 4.5)] },
    // Not by the large gear: the link lets the small one drive the large one, never the other way.
    drive: { "90 first, then 60": [drive("Small pivot", 90), drive("Small pivot", 60)] },
  },
  "stitch-to-solid": {
    "open-sketch": turned,
    finish: ONE_WAY,
    walls: { "in centimeters": [["surface.extrude", { sketch: { $feature: 1 }, distance: "1.5 cm" }]], "the four sides picked one by one": [["surface.extrude", { sketch: { $feature: 1 }, curves: ["l1", "l2", "l3", "l4"], distance: 15 }]] },
    "bottom-cap": { "the edges at the back first": [["surface.patch", { body: "Body1", edges: [[0, 10, 0], [15, 20, 0], [30, 10, 0], [15, 0, 0]] }]], "clicked near their ends": [["surface.patch", { body: "Body1", edges: [[5, 0, 0], [30, 5, 0], [25, 20, 0], [0, 15, 0]] }]] },
    "top-cap": { "the edges at the back first": [["surface.patch", { body: "Body1", edges: [[0, 10, 15], [15, 20, 15], [30, 10, 15], [15, 0, 15]] }]], "clicked near their ends": [["surface.patch", { body: "Body1", edges: [[5, 0, 15], [30, 5, 15], [25, 20, 15], [0, 15, 15]] }]] },
  },
  "sheet-metal-flanges": {
    sketch: turned,
    finish: ONE_WAY,
    stock: { "in centimeters": [rule("Channel stock")] },
    base: { "the rule as it is already chosen": [["sheet.flange", { sketch: { $feature: 1 } }]] },
    "inside-height": { "clicked near its end": [flange([5, 0, 2], 16, { height_from: "inner", radius: 3 })], "18 measured from the outside": [flange([30, 0, 2], 18, { height_from: "outer", radius: 3 })], "16 as a sum": [flange([30, 0, 2], "8+8", { height_from: "inner", radius: 3 })] },
    unfold: ONE_PART,
    refold: "The button folds the only part back, and there is nothing to set.",
  },
  fasteners: {
    "lower-start": turned,
    "lower-outline": ONE_WAY,
    "lower-plate": { "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "0.3 cm", operation: "new" })], "clicked near a corner": [extrude({ sketch: { $feature: 1 }, distance: 3, operation: "new", profiles: [{ point: [12, 8] }] })] },
    "upper-start": { "clicked on the top of the plate": [sketch({ face: [10, 6, 3] }, { project_edges: false })], "turned around": [sketch("XY", { offset: 3, flip: true })] },
    "upper-outline": ONE_WAY,
    "upper-plate": { "in centimeters": [extrude({ sketch: { $feature: 4 }, distance: "0.3 cm", operation: "new" })], "clicked near a corner": [extrude({ sketch: { $feature: 4 }, distance: 3, operation: "new", profiles: [{ point: [12, 8] }] })] },
    "upper-hole": { "4.5 typed as a diameter": [hole([0, 0, 6], 4.5, { through_all: true, targets: ["Body2"] })], "through both plates, where the lower one is open already": [["solid.hole", { position: [0, 0, 6], ...M4, targets: ["Body1", "Body2"] }]] },
    screw: { "the rim clicked at the left": [fastener("socket_head_cap_screw", [-2.25, 0, 6], { length: 10, name: "Screw" })], "M4 chosen by hand": [fastener("socket_head_cap_screw", [2.25, 0, 6], { size: "M4", length: 10, name: "Screw" })] },
    nut: { "the rim clicked at the right": [fastener("hex_nut", [2.25, 0, 0], { size: "M4", name: "Nut" })] },
    resize: { "16 first, then 12": [["parts.resize", { component: "Screw", length: 16 }], ["parts.resize", { component: "Screw", length: 12 }]] },
  },
  "materials-and-mass": {
    "outline-1-start": turned,
    "outline-1": ONE_WAY,
    "sample-1": { "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "0.5 cm", operation: "new" })], "clicked near a corner": [extrude({ sketch: { $feature: 1 }, distance: 5, operation: "new", profiles: [{ point: [18, 8] }] })] },
    aluminum: { "steel first, then aluminum": [made("Body1", "Steel"), made("Body1", "Aluminum")] },
    "outline-2-start": turned,
    "outline-2": ONE_WAY,
    "sample-2": { "in centimeters": [extrude({ sketch: { $feature: 3 }, distance: "0.5 cm", operation: "new" })], "clicked near a corner": [extrude({ sketch: { $feature: 3 }, distance: 5, operation: "new", profiles: [{ point: [48, 8] }] })] },
    steel: { "aluminum once more, then steel": [made("Body1", "Aluminum"), made("Body1", "Steel")] },
    compare: { "steel first, then aluminum": [made("Body2", "Steel"), made("Body2", "Aluminum")] },
    "remove-half": { "the cutting box placed by its middle": [centered([15, 5, 2.5], 10, 10, 5, { operation: "cut", targets: ["Body1"] })], "a cutting box that reaches past the end": [["solid.box", { corner: [10, -2, -1], length: 14, width: 14, height: 7, operation: "cut", targets: ["Body1"] }]] },
  },
  "hems-and-folds": {
    start: turned,
    finish: ONE_WAY,
    stock: { "in centimeters": [rule("Fold stock")] },
    base: { "the rule as it is already chosen": [["sheet.flange", { sketch: { $feature: 1 } }]] },
    "fold-line-start": { "clicked on the top of the plate": [sketch({ face: [60, 40, 2] }, { project_edges: false })], "turned around": [sketch("XY", { offset: 2, flip: true })] },
    "fold-line": ONE_WAY,
    fold: { "the large piece clicked at another spot": [["sheet.fold", { body: "Body1", sketch: { $feature: 4 }, curve: "l1", angle: 90, fixed: [60, 10, 2] }]] },
    "path-start": { "with its own axes the other way": [sketch("XZ")] },
    "path-draw": { "in two goes": [line([0, 2], [0, 14]), line("l1.end", [-10, 14])] },
    path: ONE_WAY,
    "path-flange": { "the edge clicked nearer to the front": [["sheet.path_flange", { body: "Body1", edge: [0, 6, 2], sketch: { $feature: 6 }, curves: ["l1", "l2"] }]] },
  },
  "weldment-details": {
    "rail-start": turned,
    "rail-draw": { "drawn at a slant, then its end dragged into place": [line([0, 0], [210, 12]), moved("l1.end", [220, 0])] },
    "rail-layout": ONE_WAY,
    rail: "Corner Type makes no difference here, but another one numbers the faces anew, and the next steps' commands name them.",
    "upright-start": { "with its own axes the other way": [sketch("XZ")] },
    "upright-draw": { "drawn at a slant, then its end dragged into place": [line([200, 0], [190, 150]), moved("l1.end", [200, 160])] },
    "upright-layout": ONE_WAY,
    upright: { "a corner type set, though one line has no corner": [["frame.member", { sketch: { $feature: 3 }, profile: TUBE, corner: "mitre" }]] },
    trim: "Another cut may number the faces of the lying tube anew, and the next steps name them by number.",
    brace: { "the standing tube first": [["frame.gusset", { supports: [STANDING, LYING], leg1: 60, leg2: 60, thickness: 4 }]] },
    "upright-cap": { "3 as a sum": [["frame.end_cap", { faces: [{ face: [200, 18, 160], body: "Rect Tube 40x40x3 (2)", index: 0 }], thickness: "1+2" }]], "the rim clicked in front": [["frame.end_cap", { faces: [{ face: [200, -18, 160], body: "Rect Tube 40x40x3 (2)", index: 0 }], thickness: 3 }]] },
  },
  "assembly-patterns": {
    "base-component": ONE_PART,
    "seed-component": ONE_PART,
    joint: { "with As-Built, as the step says": [["joint.as_built", { type: "rigid", a: "Body2", b: "Body1", at: { point: [0, 6, 0], ...Z_UP } }]], "with As-Built, the base first": [["joint.as_built", { type: "rigid", a: "Body1", b: "Body2", at: { point: [0, 6, 0], ...Z_UP } }]] },
    row: { "24 as a sum": [["solid.pattern.rectangular", { components: ["Body2"], dir1: [1, 0, 0], count1: 3, spacing1: "12+12" }]] },
    mirror: "One block and one sheet to click, and the next step needs a copy that follows it.",
    change: { "placed by its middle": [["timeline.redefine", { feature: { $feature: 3 }, command: "solid.box", params: { center: [4, 10, 5], length: 8, width: 8, height: 10, operation: "new" } }]], "10 as a sum": [["timeline.redefine", { feature: { $feature: 3 }, command: "solid.box", params: { corner: [0, 6, 0], length: 8, width: 8, height: "5+5", operation: "new" } }]] },
  },
  "guided-lofts": {
    lower: { "by its radius": [circle(0, 0, 10)], "drawn too small, then sized": [circle(0, 0, 7), ["sketch.dimension", { entities: ["c1"], type: "diameter", value: 20 }]] },
    "finish-lower": ONE_WAY,
    "upper-plane": { "in centimeters": [["construct.plane", { refs: ["XY"], with: { offset: "4 cm" } }]], "40 as a sum": [["construct.plane", { refs: ["XY"], with: { offset: "20+20" } }]] },
    "upper-start": { "turned around": [sketch({ $feature: 2 }, { flip: true })], "on the flat sheet, 40 higher": [sketch("XY", { offset: 40 })] },
    upper: { "by its radius": [circle(0, 0, 10)], "drawn too small, then sized": [circle(0, 0, 7), ["sketch.dimension", { entities: ["c1"], type: "diameter", value: 20 }]] },
    "finish-upper": ONE_WAY,
    "rail-start": { "turned around": [sketch("YZ", { flip: true })] },
    rail: { "from the top down": [arc([10, 40], [10, 0], [20, 20])], "bent a little farther out": [arc([10, 0], [10, 40], [21, 19])] },
    "finish-rail": ONE_WAY,
    plain: { "the upper circle first": [["solid.loft", { sections: [UPPER, LOWER], operation: "new" }]] },
    guided: { "the upper circle first": [["timeline.redefine", { feature: { $feature: 5 }, command: "solid.loft", params: { sections: [UPPER, LOWER], rails: [{ sketch: { $feature: 4 }, curves: ["a1"] }], rail_fit: "scale", operation: "new" } }]] },
  },
  "variable-fillets": {
    "first-block": { "placed by its middle": [centered([20, 15, 10], 40, 30, 20)] },
    "variable-round": { "clicked near its end": [fillet([5, 0, 20], { type: "variable", radius: 2, radius2: 6, start: [0, 0, 20] })], "in centimeters": [fillet([20, 0, 20], { type: "variable", radius: "0.2 cm", radius2: "0.6 cm", start: [0, 0, 20] })], "6 and 2, then the ends swapped": [fillet([20, 0, 20], { type: "variable", radius: 6, radius2: 2, start: [40, 0, 20] })] },
    "second-block": { "placed by its middle": [centered([80, 15, 10], 40, 30, 20, { operation: "new" })] },
    "face-setbacks": { "clicked near its end": [fillet([95, 0, 20], { type: "two_distance", distance: 3, distance2: 6 })], "as sums": [fillet([80, 0, 20], { type: "two_distance", distance: "1+2", distance2: "3+3" })] },
    "third-block": { "placed by its middle": [centered([140, 15, 10], 40, 30, 20, { operation: "new" })] },
    "unequal-bevel": { "clicked near its end": [chamfer([155, 0, 20], { distance: 3, distance2: 6 })], "as sums": [chamfer([140, 0, 20], { distance: "1+2", distance2: "3+3" })] },
  },
  "first-drawing": {
    plate: { "placed by its middle": [centered([30, 20, 3], 60, 40, 6)] },
    hole: { "Extents set to All": [hole([30, 20, 6], 12, { through_all: true })], "from below": [hole([30, 20, 0], 12, { through_all: true })] },
    views: standardViews,
    section: { "from right to left": [across([70, 20], [-10, 20])], "a longer line": [across([-20, 20], [80, 20])] },
    length: { "in the lower left view": [measure("Front", "horizontal")] },
    width: { "in the lower right view": [measure("Right of Front", "horizontal")] },
    dimensions: { "the circle clicked at the left": [["drawing.dimension.add", { view: { $view: "Above Front" }, kind: { radial: { edge: [24, 20, 6], diameter: true } } }]] },
    thickness: { "in the lower right view": [measure("Right of Front", "vertical")] },
    title: typed("Plate", "PL-001"),
  },
  "config-suppression": {
    hole: { "a little to the right": [hole([12, 15, "thickness"], 4)], "a little toward the front": [hole([10, 13, "thickness"], 4, { through_all: true })] },
    pattern: { "20 as a sum": [["solid.pattern.rectangular", { features: [{ $feature: "2" }], dir1: [1, 0, 0], count1: 3, spacing1: "10+10" }]] },
    round: { "clicked near its end": [fillet([0, 0, 5], { radius: 2 })], "in centimeters": [fillet([0, 0, 3], { radius: "0.2 cm" })] },
    single: { "activated first, then ticked": [["config.column", { feature: { $feature: 3 } }], activate("Single"), row("Single", "6 mm", true), activate("Single")] },
    thick: { "in centimeters": [row("Thick", "1 cm", false), activate("Thick")], "the tick cleared last": [row("Thick", "10 mm", true), row("Thick", "10 mm", false), activate("Thick")] },
    standard: { "in centimeters": [row("Standard", "0.6 cm", false), activate("Standard")], "the tick cleared last": [row("Standard", "6 mm", true), row("Standard", "6 mm", false), activate("Standard")] },
    "switch-single": { "by way of Thick": [activate("Thick"), activate("Single")] },
    "switch-thick": { "by way of Standard": [activate("Standard"), activate("Thick")] },
  },
  interference: {
    plate: { "placed by its middle": [centered([0, 0, 4], 30, 30, 8)] },
    hole: { "by its radius": [["solid.cylinder", { radius: 5, height: 8, base: [0, 0, 0], operation: "cut", targets: ["Body1"] }]], "with Hole instead": [hole([0, 0, 8], 10, { through_all: true })], "starting below the plate": [cylinder([0, 0, -2], 10, 12, "cut", { targets: ["Body1"] })] },
    "plate-component": ONE_PART,
    pin: { "by its radius": [["solid.cylinder", { radius: 5.2, height: 12, base: [0, 0, -2], operation: "new" }]], "10.4 as a sum": [cylinder([0, 0, -2], "10+0.4", 12)], "with Join, which leaves it apart from the plate, a part of its own": [cylinder([0, 0, -2], 10.4, 12, "join")] },
    "pin-component": ONE_PART,
    resize: { "by its radius": [pin({ radius: 4.8 })], "in centimeters": [pin({ diameter: "0.96 cm" })] },
  },
  "exploded-view": {
    lift: { "Explode not touched at all": [["explode.create", { name: "Lift" }]] },
    "show-lift": { "off once, then on again": [show(), show("Lift")] },
    "hide-lift": { "on once more, then off": [show("Lift"), show()] },
    spread: { "while Lift is on": [show("Lift"), ["explode.create", { name: "Spread", scale: 2 }]] },
    "show-spread": { "Lift first, to compare": [show("Lift"), show("Spread")] },
    "hide-spread": { "Lift first, to compare": [show("Lift"), show()] },
  },
  "assembly-drawing": {
    base: { "placed by its middle": [centered([20, 15, 2], 40, 30, 4)] },
    block: { "placed by its middle": [centered([20, 15, 8], 20, 14, 8, { operation: "new" })] },
    components: { "one after the other": [parts("Body1"), parts("Body2")] },
    sheet: standardViews,
    list: "The command names no place on the sheet, so every free spot is the same answer.",
    "balloon-base": { "the short left side of the base": [balloon([0, 0, 2], 1, [-65, 20])], "the number lower down": [balloon([20, 0, 0], 1, [-60, -15])] },
    balloons: { "the right side of the block": [balloon([30, 8, 8], 2, [65, 15])], "the number higher up": [balloon([20, 8, 12], 2, [60, 45])] },
  },
  "detail-break-views": {
    bar: { "placed by its middle": [centered([120, 8, 2], 240, 16, 4)] },
    hole: { "Extents set to All": [hole([12, 8, 4], 3, { through_all: true })], "from below": [hole([12, 8, 0], 3, { through_all: true })] },
    sheet: { "with a name, then opened": [["drawing.create", { name: "Bar drawing", standard_views: true }], ["drawing.open", { drawing: "Bar drawing" }]] },
    detail: { "a little less around it": [detail(5, [90, 230])], "on another free spot": [detail(6, [120, 235])] },
    break: { "a shorter piece left out": [["drawing.view.break", { view: { $view: "Front" }, angle_rad: 1.5707963267948966, breaks: [{ start: -180, end: -60, gap_mm: 8 }] }]] },
    title: typed("Long bar", "BAR-049"),
  },
  "capstone-bracket": {
    thickness: { "with its unit": [["parameters.add", { name: "thickness", expression: "4 mm", unit: "mm" }]], "as a sum": [["parameters.add", { name: "thickness", expression: "2+2", unit: "mm" }]] },
    // Its second side is the top end and its fifth the right end, so the next two steps still set both.
    outline: { "the other way around": [["sketch.line", { points: [[0, 0], [0, 40], [4, 40], [4, 4], [40, 4], [40, 0]], closed: true, infer: true }]] },
    "size-foot": { "between the top and the bottom of the foot": [between("l1", "l3", "thickness")] },
    size: { "between the two upright sides": [between("l4", "l6", "thickness")] },
    extrude: { "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "3 cm", direction: "symmetric", operation: "new" })], "clicked in the upright leg": [extrude({ sketch: { $feature: 1 }, distance: 30, direction: "symmetric", operation: "new", profiles: [{ point: [2, 30] }] })] },
    round: { "clicked near its end": [fillet([4, 12, 4], { radius: 2 })], "in centimeters": [fillet([4, 0, 4], { radius: "0.2 cm" })] },
    "first-hole": { "a little farther out": [hole([26, -9, 4], 5)], "a little closer to the middle": [hole([24, -7, 4], 5, { through_all: true })] },
    holes: { "a little farther out": [hole([26, 9, 4], 5)], "a little closer to the middle": [hole([24, 7, 4], 5, { through_all: true })] },
    views: standardViews,
    length: { "in the view from above": [measure("Above Front", "horizontal")] },
    height: { "in the view from the right": [measure("Right of Front", "vertical")] },
    dimensions: { "in the view from the right": [measure("Right of Front", "horizontal")] },
    title: typed("Wall bracket", "WB-001"),
  },
};
