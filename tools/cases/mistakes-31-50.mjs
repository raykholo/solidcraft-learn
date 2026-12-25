// What a beginner plausibly does instead in lessons 31 to 50, step by step, for tools/break-lessons.mjs, in the
// same shape as ../mistakes.mjs: only steps that file doesn't have. Every one must be refused. Some are not yet:
// tools/cases/known.mjs lists the checks that by their code would accept one, and what would cure them.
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
// Lesson 36
const flange = (edge, height, more = {}) => ["sheet.flange", { body: "Body1", edges: [edge], height, ...more }];
// Lesson 37
const fastener = (family, at, more = {}) => ["parts.fastener", { family, at, ...more }];
const M4 = { clearance: "M4", fit: "normal" };
// Lesson 40
const TUBE = { kind: "rect_tube", width: 40, height: 40, wall: 3 };
const member = (place, profile = TUBE) => ["frame.member", { sketch: { $feature: place }, profile }];
const trim = (cut, at, end) => ["frame.trim", { members: [{ feature: { $feature: cut }, line: "l1" }], to: [{ member: { feature: { $feature: at }, line: "l1" } }], end }];
const LYING = { face: [100, 0, 20], body: "Rect Tube 40x40x3", index: 17 };
const STANDING = { face: [180, 0, 80], body: "Rect Tube 40x40x3 (2)", index: 17 };
const cap = (face) => ["frame.end_cap", { faces: [face], thickness: 3 }];
// Lesson 41
const at = (occurrence, point) => ({ occurrence, point, ...Z_UP });
const redefine = (place, command, params) => ["timeline.redefine", { feature: { $feature: place }, command, params }];
// Lesson 42
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const arc = (start, end, through) => ["sketch.arc.three_point", { start, end, through }];
const LOWER = { sketch: { $feature: 1 } };
const UPPER = { sketch: { $feature: 3 } };
const RAIL = { rails: [{ sketch: { $feature: 4 }, curves: ["a1"] }], rail_fit: "scale" };
// Lesson 43
const fillet = (edge, params) => ["solid.fillet", { edges: [edge], ...params }];
const chamfer = (edge, params) => ["solid.chamfer", { edges: [edge], ...params }];
const variable = (edge, start) => fillet(edge, { type: "variable", radius: 2, radius2: 6, start });
const uneven = (edge, distance = 3, distance2 = 6) => fillet(edge, { type: "two_distance", distance, distance2 });
// Lesson 44
const emptySheet = (name) => ({ "a sheet without views": [["drawing.create", { name, standard_views: false }], ["drawing.open", { drawing: name }]] });
const measure = (view, direction) => ["drawing.dimension.add", { view: { $view: view }, kind: { overall: { body: "Body1", direction } } }];
const cutLine = (view, ...points) => ["drawing.view.section", { parent: { $view: view }, line: { kind: "full", points, arrows: "left" } }];
const title = (title_block_overrides) => ["drawing.sheet.set", { sheet: "Sheet 1", title_block_overrides }];
// Lesson 45
const row = (name, thickness, suppressed) => ["config.row", { name, values: { "param:thickness": thickness, "suppress:$feature:3": suppressed } }];
const activate = (name) => ["config.activate", { row: name }];
const repeat = (dir1, more = {}) => ["solid.pattern.rectangular", { features: [{ $feature: "2" }], dir1, count1: 3, spacing1: 20, ...more }];
// Lesson 47
const explode = (name, scale) => ["explode.create", { name, scale }];
const show = (view) => ["explode.show", view ? { view } : {}];
// Lesson 48
const balloon = (point, part, spot, view = "Front") => ["drawing.balloon.add", { view: { $view: view }, edge: { point, path: [{ $part: part }] }, at: spot }];
// Lesson 49
const detail = (parent, centre, scale = "4:1") => ["drawing.view.detail", { parent: { $view: parent }, boundary: { circle: { centre, radius: 6 } }, scale, place: { at: [90, 230] } }];
const breakOut = (view, angle_rad = 1.5707963267948966) => ["drawing.view.break", { view: { $view: view }, angle_rad, breaks: [{ start: -200, end: -40, gap_mm: 8 }] }];
// Lesson 50
const called = (name, expression) => ["parameters.add", { name, expression, unit: "mm" }];
const size = (id, value) => ["sketch.dimension", { entities: [id], value }];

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
      "on the rim of the wall": [snap([30, 1.5, 22])],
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
    "gear-link": {
      "both the same size": [["joint.gear", { a: "Small pivot", b: "Large pivot", ra: 10, rb: 10 }]],
      "10 and 20 swapped": [["joint.gear", { a: "Small pivot", b: "Large pivot", ra: 20, rb: 10 }]],
    },
  },
  "stitch-to-solid": {
    "bottom-cap": {
      "the four top edges": [["surface.patch", { body: "Body1", edges: [[15, 0, 15], [30, 10, 15], [15, 20, 15], [0, 10, 15]] }]],
      "the four edges of the front wall": [["surface.patch", { body: "Body1", edges: [[15, 0, 0], [30, 0, 7.5], [15, 0, 15], [0, 0, 7.5]] }]],
      "the two bottom edges in front only": [["surface.patch", { body: "Body1", edges: [[15, 0, 0], [30, 10, 0]] }]],
    },
  },
  "sheet-metal-flanges": {
    unfold: { "folded back at once": [["sheet.unfold", { body: "Body1" }], ["sheet.refold", { body: "Body1" }]], "one more bend at the end": [flange([60, 16, 2], 12)] },
    refold: { "Unfold once more": [["sheet.unfold", { body: "Body1" }]], "Undo instead of Refold": [undo] },
  },
  fasteners: {
    "lower-plate": { downward: [extrude({ sketch: { $feature: 1 }, distance: 3, operation: "new", direction: "negative" })], "half of it to each side": [extrude({ sketch: { $feature: 1 }, distance: 3, operation: "new", direction: "symmetric" })] },
    "upper-hole": {
      "near a corner, not over the first one": [["solid.hole", { position: [-10, -6, 6], ...M4, targets: ["Body2"] }]],
      "4 wide, as wide as the screw": [hole([0, 0, 6], 4, { through_all: true, targets: ["Body2"] })],
      "a hole with a thread": [["solid.hole", { position: [0, 0, 6], thread: "M4", targets: ["Body2"] }]],
      "only in the lower plate": [["solid.hole", { position: [0, 0, 3], ...M4, targets: ["Body1"] }]],
    },
    screw: {
      "from below": [fastener("socket_head_cap_screw", [2.25, 0, 0], { length: 10, name: "Screw" })],
      "at a corner of the plate": [fastener("socket_head_cap_screw", [15, 10, 6], { length: 10, name: "Screw" })],
      "a nut": [fastener("hex_nut", [2.25, 0, 6], { size: "M4", name: "Screw" })],
      "the name left as it was": [fastener("socket_head_cap_screw", [2.25, 0, 6], { length: 10 })],
    },
    nut: {
      "on top, where the head is": [fastener("hex_nut", [-2.25, 0, 6], { size: "M4", name: "Nut" })],
      "the name left as it was": [fastener("hex_nut", [-2.25, 0, 0], { size: "M4" })],
      "a second screw": [fastener("socket_head_cap_screw", [-2.25, 0, 0], { length: 10, name: "Nut" })],
    },
    resize: {
      "the nut": [["parts.resize", { component: "Nut", length: 12 }]],
      "a second, longer screw": [fastener("socket_head_cap_screw", [2.25, 0, 6], { length: 12, name: "Long screw" })],
      "shorter, not longer": [["parts.resize", { component: "Screw", length: 8 }]],
    },
  },
  "materials-and-mass": {
    "sample-1": { downward: [extrude({ sketch: { $feature: 1 }, distance: 5, operation: "new", direction: "negative" })], "half of it to each side": [extrude({ sketch: { $feature: 1 }, distance: 5, operation: "new", direction: "symmetric" })] },
    "sample-2": {
      "the first rectangle once more": [extrude({ sketch: { $feature: 1 }, distance: 5, operation: "new" })],
      downward: [extrude({ sketch: { $feature: 3 }, distance: 5, operation: "new", direction: "negative" })],
      "the first rectangle, joined to its own block": [extrude({ sketch: { $feature: 1 }, distance: 5, operation: "join" })],
      // A Join keeps pieces that touch nothing in one body, so the two blocks would be one part of one material.
      "Operation left at Join": [extrude({ sketch: { $feature: 3 }, distance: 5, operation: "join" })],
    },
  },
  "hems-and-folds": {
    base: { "extruded, not a flange": [extrude({ sketch: { $feature: 1 }, distance: 2 })] },
    "path-flange": {
      "the edge at the right end": [["sheet.path_flange", { body: "Body1", edge: [80, 15, 2], sketch: { $feature: 6 }, curves: ["l1", "l2"] }]],
      "only the upright line": [["sheet.path_flange", { body: "Body1", edge: [0, 15, 2], sketch: { $feature: 6 }, curves: ["l1"] }]],
      "a plain flange on that edge": [flange([0, 15, 2], 14)],
    },
  },
  "weldment-details": {
    rail: { "a solid bar": [box(0, -20, -20, 220, 40, 40)], "a flat tube, 20 high": [member(1, { kind: "rect_tube", width: 40, height: 20, wall: 3 })] },
    upright: { "the lying line again": [member(1)], "a solid bar": [box(180, -20, 0, 40, 40, 160, { operation: "new" })] },
    trim: { "the two tubes the other way round": [trim(4, 2, "start")], "the far end of the lying tube": [trim(2, 4, "start")] },
    brace: {
      "the lying tube clicked twice": [["frame.gusset", { supports: [LYING, LYING], leg1: 60, leg2: 60, thickness: 4 }]],
      "4 long and 60 thick": [["frame.gusset", { supports: [LYING, STANDING], leg1: 4, leg2: 60, thickness: 60 }]],
    },
    "rail-cap": { "the top of the standing tube": [cap({ face: [200, 18, 160], body: "Rect Tube 40x40x3 (2)", index: 0 })] },
    "upright-cap": { "the lying tube again": [cap({ face: [0, 18, 0], body: "Rect Tube 40x40x3", index: 1 })], "the lower end of the standing tube": [cap({ face: [200, 18, 0], body: "Rect Tube 40x40x3 (2)", index: 1 })] },
  },
  "assembly-patterns": {
    "base-component": { "set free afterwards": [parts("Body1"), held("Body1", false)] },
    "seed-component": { "held still, like the base": [parts("Body2"), held("Body2", true)], "the base once more": [parts("Body1")] },
    joint: {
      "one that turns": [["joint.as_built", { type: "revolute", a: "Body2", b: "Body1", at: { point: [0, 6, 0], ...Z_UP } }]],
      "Joint instead of As-Built, so that the block jumps away": [["joint.create", { type: "rigid", a: at("Body1", [0, 6, 0]), b: at("Body2", [8, 14, 0]), flip: true }]],
    },
    change: {
      "the base, not the block": [redefine(1, "solid.box", { corner: [-10, -20, -3], length: 80, width: 40, height: 10 })],
      "10 long, not 10 high": [redefine(3, "solid.box", { corner: [0, 6, 0], length: 10, width: 8, height: 6, operation: "new" })],
      "growing downward": [redefine(3, "solid.box", { corner: [0, 6, -4], length: 8, width: 8, height: 10, operation: "new" })],
    },
  },
  "guided-lofts": {
    lower: { "20 for the radius": [circle(0, 0, 20)], "beside the dot": [circle(5, 0, 10)], "a square": [rect(-10, -10, 10, 10)] },
    "finish-lower": canceled,
    upper: { "20 for the radius": [circle(0, 0, 20)], "beside the dot": [circle(0, 5, 10)], "a square": [rect(-10, -10, 10, 10)] },
    "finish-upper": canceled,
    rail: {
      "a straight line": [line([10, 0], [10, 40])],
      "to the left of the bar in the middle": [arc([-10, 0], [-10, 40], [-20, 20])],
      "from the dot": [arc([0, 0], [0, 40], [10, 20])],
      "bent inward, not outward": [arc([10, 0], [10, 40], [4, 20])],
    },
    "finish-rail": canceled,
    plain: { "the lower circle extruded": [extrude({ sketch: { $feature: 1 }, distance: 40, operation: "new" })], "the lower circle clicked twice": [["solid.loft", { sections: [LOWER, LOWER], operation: "new" }]] },
    guided: {
      "a second loft beside the first": [["solid.loft", { sections: [LOWER, UPPER], ...RAIL, operation: "new" }]],
      "the curved line as a third section": [redefine(5, "solid.loft", { sections: [LOWER, UPPER, { sketch: { $feature: 4 } }], operation: "new" })],
      "OK without the curved line": [redefine(5, "solid.loft", { sections: [LOWER, UPPER], operation: "new" })],
    },
  },
  "variable-fillets": {
    "first-block": { "30 long, 40 wide": [box(0, 0, 0, 30, 40, 20)], "around the dot": [box(-20, -15, 0, 40, 30, 20)] },
    "variable-round": {
      "the big round at the left end": [variable([20, 0, 20], [40, 0, 20])],
      "the long edge at the back": [variable([20, 30, 20], [0, 30, 20])],
      "the bottom edge in front": [variable([20, 0, 0], [0, 0, 0])],
      "the short edge at the left": [variable([0, 15, 20], [0, 0, 20])],
      "the same radius all along": [fillet([20, 0, 20], { radius: 2 })],
    },
    "second-block": { "60 in Y, not in X": [box(0, 60, 0, 40, 30, 20)], "right against the first": [box(40, 0, 0, 40, 30, 20)] },
    "face-setbacks": {
      "3 down the front and 6 across the top": [uneven([80, 0, 20], 6, 3)],
      "the long edge at the back": [uneven([80, 30, 20])],
      "the short edge at the left": [uneven([60, 15, 20])],
      "the first block": [uneven([20, 30, 20])],
      "cut flat, not round": [chamfer([80, 0, 20], { distance: 3, distance2: 6 })],
    },
    "third-block": { "120 in Y, not in X": [box(0, 120, 0, 40, 30, 20)], "right against the second": [box(100, 0, 0, 40, 30, 20)] },
    "unequal-bevel": {
      "3 down the front and 6 across the top": [chamfer([140, 0, 20], { distance: 6, distance2: 3 })],
      "the long edge at the back": [chamfer([140, 30, 20], { distance: 3, distance2: 6 })],
      "the short edge at the left": [chamfer([120, 15, 20], { distance: 3, distance2: 6 })],
      "3 on both sides": [chamfer([140, 0, 20], { distance: 3 })],
      "rounded, not cut flat": [uneven([140, 0, 20])],
    },
  },
  "first-drawing": {
    plate: { "40 long, 60 wide": [box(0, 0, 0, 40, 60, 6)], "6 wide, 40 high": [box(0, 0, 0, 60, 6, 40)], "around the dot": [box(-30, -20, 0, 60, 40, 6)] },
    hole: { "30 and 20 the other way round": [hole([20, 30, 6], 12)], "12 for the radius": [hole([30, 20, 6], 24)], "only 3 mm deep": [hole([30, 20, 6], 12, { depth: 3 })] },
    views: emptySheet("Plate drawing"),
    section: {
      "beside the hole": [cutLine("Above Front", [-10, 5], [70, 5])],
      "up and down, not across": [cutLine("Above Front", [30, -10], [30, 50])],
      "through the lower left view": [cutLine("Front", [-10, 3], [70, 3])],
    },
    length: { "the width": [measure("Above Front", "vertical")], "the thickness": [measure("Front", "vertical")] },
    width: { "the length again": [measure("Above Front", "horizontal")] },
    dimensions: { "the radius": [["drawing.dimension.add", { view: { $view: "Above Front" }, kind: { radial: { edge: [36, 20, 6], diameter: false } } }]], "the width again": [measure("Above Front", "vertical")] },
    thickness: { "the length of that view": [measure("Front", "horizontal")] },
    title: {
      "the two boxes swapped": [title({ title: "PL-001", identification_number: "Plate" })],
      "a slip in the number": [title({ title: "Plate", identification_number: "PL-01" })],
      "only the title": [title({ title: "Plate" })],
    },
  },
  "config-suppression": {
    hole: { "in the middle of the plate": [hole([30, 15, "thickness"], 4)], "4 for the radius": [hole([10, 15, "thickness"], 8)], "only 3 mm deep": [hole([10, 15, "thickness"], 4, { depth: 3 })], "in the side facing you": [hole([10, 0, 3], 4)] },
    pattern: { "along the short side": [repeat([0, 1, 0])], "to the left, off the plate": [repeat([-1, 0, 0])], "the plate, not the hole": [["solid.pattern.rectangular", { bodies: ["Body1"], dir1: [1, 0, 0], count1: 3, spacing1: 20 }]] },
    round: { "an edge of the top": [fillet([30, 0, 6], { radius: 2 })], "cut flat, not round": [chamfer([0, 0, 3], { distance: 2 })] },
    single: {
      "the round left out, not the copied holes": [["config.column", { feature: { $feature: 4 } }], ["config.row", { name: "Single", values: { "param:thickness": "6 mm", "suppress:$feature:4": true } }], activate("Single")],
      "the first hole left out": [["config.column", { feature: { $feature: 2 } }], ["config.row", { name: "Single", values: { "param:thickness": "6 mm", "suppress:$feature:2": true } }], activate("Single")],
      "no tick": [["config.column", { feature: { $feature: 3 } }], row("Single", "6 mm", false), activate("Single")],
    },
    thick: {
      "the tick left in": [row("Thick", "10 mm", true), activate("Thick")],
      "10 in Single's row": [row("Thick", "6 mm", false), row("Single", "10 mm", true), activate("Thick")],
      "Single activated": [row("Thick", "10 mm", false), activate("Single")],
    },
    standard: {
      "the tick left in": [row("Standard", "6 mm", true), activate("Standard")],
      "10 left in its row": [row("Standard", "10 mm", false), activate("Standard")],
      "Thick activated": [row("Standard", "6 mm", false), activate("Thick")],
      "called Normal": [row("Normal", "6 mm", false), activate("Normal")],
    },
    "switch-single": { Thick: [activate("Thick")], "Standard once more": [activate("Standard")] },
    "switch-thick": { Standard: [activate("Standard")], "Single once more": [activate("Single")] },
  },
  interference: {
    plate: { "from the dot": [box(0, 0, 0, 30, 30, 8)], "only X set, not Y": [box(-15, 0, 0, 30, 30, 8)], "below the sheet": [box(-15, -15, -8, 30, 30, 8)] },
    hole: {
      "a new body, not a cut": [cylinder([0, 0, 0], 10, 8)],
      "joined, so nothing changes": [cylinder([0, 0, 0], 10, 8, "join")],
      "10 for the radius": [["solid.cylinder", { radius: 10, height: 8, base: [0, 0, 0], operation: "cut", targets: ["Body1"] }]],
      "beside the middle": [cylinder([5, 5, 0], 10, 8, "cut", { targets: ["Body1"] })],
    },
    "plate-component": { "set free afterwards": [parts("Body1"), held("Body1", false)] },
    pin: {
      "from the sheet, not 2 below it": [cylinder([0, 0, 0], 10.4, 12)],
      "cut out of the plate": [cylinder([0, 0, -2], 10.4, 12, "cut")],
      "2 above the sheet, not below": [cylinder([0, 0, 2], 10.4, 12)],
    },
    "pin-component": { "held still, like the plate": [parts("Body2"), held("Body2", true)], "the plate once more": [parts("Body1")] },
    resize: {
      "9.6 high, not 9.6 wide": [redefine(4, "solid.cylinder", { base: [0, 0, -2], diameter: 10.4, height: 9.6, operation: "new" })],
      "the hole made wider": [redefine(2, "solid.cylinder", { base: [0, 0, 0], diameter: 11, height: 8, operation: "cut", targets: ["Body1"] })],
      "the pin moved above the plate": [redefine(4, "solid.cylinder", { base: [0, 0, 8], diameter: 10.4, height: 12, operation: "new" })],
    },
  },
  "exploded-view": {
    lift: { "called Left": [explode("Left", 1)], "the name left as it was": [["explode.create", { scale: 1 }]] },
    "show-lift": { "the circle beside Assembled": [show()] },
    "hide-lift": { "the circle beside Lift": [show("Lift")] },
    spread: { "called Lift again": [explode("Lift", 2)], "the name left as it was": [["explode.create", { scale: 2 }]], "Explode left at 1": [explode("Spread", 1)] },
    "show-spread": { "the circle beside Lift": [show("Lift")], "the circle beside Assembled": [show()] },
    "hide-spread": { "the circle beside Lift": [show("Lift")], "the circle beside Spread": [show("Spread")] },
  },
  "assembly-drawing": {
    base: { "30 long, 40 wide": [box(0, 0, 0, 30, 40, 4)], "around the dot": [box(-20, -15, 0, 40, 30, 4)] },
    block: { "inside the base, Z left at 0": [box(10, 8, 0, 20, 14, 8)], "at the corner of the base": [box(0, 0, 4, 20, 14, 8)], "joined to the base": [box(10, 8, 4, 20, 14, 8, { operation: "join" })] },
    components: { "only the base": [parts("Body1")], "only the block": [parts("Body2")], "the block held still, too": [parts("Body1", "Body2"), held("Body2", true)] },
    sheet: emptySheet("Assembly sheet"),
    list: { "a number on the base instead of the list": [balloon([20, 0, 0], 1, [-65, 10])] },
    "balloon-base": { "the block, not the base": [balloon([20, 8, 12], 2, [65, 25])] },
    balloons: { "the base once more": [balloon([20, 0, 0], 1, [65, 10])] },
  },
  "detail-break-views": {
    bar: { "16 long, 240 wide": [box(0, 0, 0, 16, 240, 4)], "standing on its long side": [box(0, 0, 0, 240, 4, 16)], "around the dot": [box(-120, -8, 0, 240, 16, 4)] },
    hole: { "12 and 8 the other way round": [hole([8, 12, 4], 3)], "at the right end": [hole([228, 8, 4], 3)], "3 for the radius": [hole([12, 8, 4], 6)], "only 2 mm deep": [hole([12, 8, 4], 3, { depth: 2 })] },
    sheet: emptySheet("Bar drawing"),
    detail: { "the middle of the bar, where nothing is": [detail("Above Front", [120, 8])], "the thin view": [detail("Front", [12, 2])], "as big as before": [detail("Above Front", [12, 8], "1:1")] },
    break: { "the view with the hole": [breakOut("Above Front")], "along the bar, not across it": [breakOut("Front", 0)] },
    title: {
      "the two boxes swapped": [title({ title: "BAR-049", identification_number: "Long bar" })],
      "a slip in the number": [title({ title: "Long bar", identification_number: "BAR-49" })],
      "only the title": [title({ title: "Long bar" })],
    },
  },
  "capstone-bracket": {
    thickness: { "called thicknes": [called("thicknes", 4)], "called Thickness, with a capital": [called("Thickness", 4)], "40 for 4": [called("thickness", 40)] },
    outline: {
      "not closed": [line([0, 0], [40, 0], [40, 4], [4, 4], [4, 40], [0, 40])],
      "to the left of the dot": [["sketch.line", { points: [[0, 0], [-40, 0], [-40, 4], [-4, 4], [-4, 40], [0, 40]], closed: true, infer: true }]],
      "a rectangle": [rect(0, 0, 40, 40)],
      "the inside corner left out": [["sketch.line", { points: [[0, 0], [40, 0], [40, 4], [4, 40], [0, 40]], closed: true, infer: true }]],
    },
    size: { "the number instead of the name": [size("l5", 4)], "the long side at the left": [size("l6", "thickness")], "the right end once more": [size("l2", "thickness")] },
    "finish-outline": canceled,
    extrude: {
      "all of it to one side": [extrude({ sketch: { $feature: 1 }, distance: 30, operation: "new" })],
      "30 to each side": [extrude({ sketch: { $feature: 1 }, distance: 60, direction: "symmetric", operation: "new" })],
    },
    round: { "the outside edge": [fillet([0, 0, 0], { radius: 2 })], "the top end of the upright leg": [fillet([4, 0, 40], { radius: 2 })], "cut flat, not round": [chamfer([4, 0, 4], { distance: 2 })] },
    holes: { "on the first one again": [hole([25, -8, 4], 5)], "in the upright leg": [hole([4, 8, 25], 5)], "in line with the first one": [hole([33, -8, 4], 5)] },
    views: emptySheet("Bracket drawing"),
    length: { "the height": [measure("Front", "vertical")], "the width of the leg": [measure("Above Front", "vertical")] },
    height: { "the length again": [measure("Front", "horizontal")] },
    dimensions: { "the length again": [measure("Above Front", "horizontal")] },
    title: {
      "the two boxes swapped": [title({ title: "WB-001", identification_number: "Wall bracket" })],
      "a slip in the number": [title({ title: "Wall bracket", identification_number: "WB-01" })],
      "only the title": [title({ title: "Wall bracket" })],
    },
  },
};
