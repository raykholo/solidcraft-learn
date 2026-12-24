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
    large: { "4 as a sum": [["gear.insert", { module: 1, teeth: 40, face_width: "2+2", bore_diameter: 5 }]] },
    "large-pivot": { "the lower rims of both": [["joint.create", { type: "revolute", a: { occurrence: "Spur Gear M1 Z40", point: [0, 0, 0], ...Z_UP }, b: { occurrence: "Body1", point: [30, 0, 0], ...Z_UP }, flip: true, name: "Large pivot" }]] },
    small: { "4 as a sum": [["gear.insert", { module: 1, teeth: 20, face_width: "2+2", bore_diameter: 5 }]] },
    "small-pivot": { "the lower rim of the hole": [["joint.as_built", { type: "revolute", a: "Spur Gear M1 Z20", b: "Body1", at: { point: [0, 0, 0], ...Z_UP }, name: "Small pivot" }]] },
    phase: { "9 first, then 4.5": [drive("Large pivot", 9), drive("Large pivot", 4.5)] },
    drive: { "90 first, then 60": [drive("Small pivot", 90), drive("Small pivot", 60)], "the large gear, turned until the small one says 60": [drive("Large pivot", -25.5)] },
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
    "sample-2": { "in centimeters": [extrude({ sketch: { $feature: 3 }, distance: "0.5 cm", operation: "new" })], "with Join, which leaves it apart from the first one": [extrude({ sketch: { $feature: 3 }, distance: 5, operation: "join" })] },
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
    rail: { "a corner type set, though one line has no corner": [["frame.member", { sketch: { $feature: 1 }, profile: TUBE, corner: "mitre" }]] },
    "upright-start": { "with its own axes the other way": [sketch("XZ")] },
    "upright-draw": { "drawn at a slant, then its end dragged into place": [line([200, 0], [190, 150]), moved("l1.end", [200, 160])] },
    "upright-layout": ONE_WAY,
    upright: { "a corner type set, though one line has no corner": [["frame.member", { sketch: { $feature: 3 }, profile: TUBE, corner: "mitre" }]] },
    trim: "Another cut may number the faces of the lying tube anew, and the next steps name them by number.",
    brace: { "the standing tube first": [["frame.gusset", { supports: [STANDING, LYING], leg1: 60, leg2: 60, thickness: 4 }]] },
    "upright-cap": { "3 as a sum": [["frame.end_cap", { faces: [{ face: [200, 18, 160], body: "Rect Tube 40x40x3 (2)", index: 0 }], thickness: "1+2" }]], "the rim clicked in front": [["frame.end_cap", { faces: [{ face: [200, -18, 160], body: "Rect Tube 40x40x3 (2)", index: 0 }], thickness: 3 }]] },
  },
};
