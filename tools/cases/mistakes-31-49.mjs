// What a beginner plausibly does instead, in lessons 31 to 49: the same shape as tools/mistakes.mjs, and only
// steps that file has no wrong answer for. Every one has to be refused. The ones today's checks let through are
// listed in LANE-NOTES.md, each with the smallest change that stops it. So are the steps left out here.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const line = (...points) => ["sketch.line", { points }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const tangentArc = (start, end) => ["sketch.arc.tangent", { start, end }];
const bent = (start, end, through) => ["sketch.arc.three_point", { start, end, through }];
const extrude = (params) => ["solid.extrude", params];
const fillet = (edges, more) => ["solid.fillet", { edges, ...more }];
const chamfer = (edges, more) => ["solid.chamfer", { edges, ...more }];
const block = (x, y, z, length, width, height, operation = "new") => ["solid.box", { corner: [x, y, z], length, width, height, operation }];
const cylinder = (base, more) => ["solid.cylinder", { base, axis: "Z", operation: "new", ...more }];
const hole = (position, more) => ["solid.hole", { position, ...more }];
const boss = (position) => ["plastic.boss", { position, diameter: 6, height: 12, hole_diameter: 3 }];
const lip = (face) => ["plastic.lip", { face, width: 1, height: 2 }];
const snap = (position, more = {}) => ["plastic.snap_fit", { position, direction: [0, 0, 1], hook: [0, -1, 0], length: 16, thickness: 1, width: 6, catch_depth: 1, catch_length: 2, ...more }];
const toPart = (...bodies) => ["component.from_bodies", { bodies }];
const ground = (occurrence, grounded) => ["occurrence.ground", { occurrence, grounded }];
const at = (occurrence, point) => ({ occurrence, point, z: [0, 0, 1], x: [1, 0, 0] });
const pivot = (type, onShaft, more = {}) => ["joint.create", { type, a: at("Spur Gear M1 Z40", [0, 0, 4]), b: at("Body1", onShaft), flip: true, name: "Large pivot", ...more }];
const asBuilt = (type, a, b, more = {}) => ["joint.as_built", { type, a, b, at: { point: [0, 0, 4], z: [0, 0, 1], x: [1, 0, 0] }, ...more }];
const screw = (more) => ["parts.fastener", { family: "socket_head_cap_screw", at: [2.25, 0, 6], length: 10, name: "Screw", ...more }];
const nut = (more) => ["parts.fastener", { family: "hex_nut", size: "M4", at: [-2.25, 0, 0], name: "Nut", ...more }];
const tube = (feature, more = {}) => ["frame.member", { sketch: { $feature: feature }, profile: { kind: "rect_tube", width: 40, height: 40, wall: 3, ...more } }];
const trim = (cut, to, end) => ["frame.trim", { members: [{ feature: { $feature: cut }, line: "l1" }], to: [{ member: { feature: { $feature: to }, line: "l1" } }], end }];
const LYING_END = { face: [0, 18, 0], body: "Rect Tube 40x40x3", index: 1 };
const STANDING_END = { face: [200, 18, 160], body: "Rect Tube 40x40x3 (2)", index: 0 };
const cap = (face) => ["frame.end_cap", { faces: [face], thickness: 3 }];
const redefine = (feature, command, params) => ["timeline.redefine", { feature: { $feature: feature }, command, params }];
const seed = (height, y = 6) => redefine(3, "solid.box", { corner: [0, y, 0], length: 8, width: 8, height, operation: "new" });
const row = (name, values = {}) => ["config.row", { name, values }];
const activate = (name) => ["config.activate", { row: name }];
const HOLES = "suppress:$feature:3";
const drawing = (name, views) => [["drawing.create", { name, standard_views: views }], ["drawing.open", { drawing: name }]];
const detail = (centre, radius) => ["drawing.view.detail", { parent: { $view: "Above Front" }, boundary: { circle: { centre, radius } }, scale: "4:1", place: { at: [90, 230] } }];
const titles = (title, identification_number) => ["drawing.sheet.set", { sheet: "Sheet 1", title_block_overrides: { title, identification_number } }];
const balloon = (part, point, spot) => ["drawing.balloon.add", { view: { $view: "Front" }, edge: { point, path: [{ $part: part }] }, at: spot }];
const explode = (name, scale) => ["explode.create", { name, scale }];
const show = (view) => ["explode.show", view ? { view } : {}];
const CANCELED = { "canceled instead of finished": [["sketch.cancel", {}]] };

export const MISTAKES = {
  "direct-edits": {
    box: { "40 and 20 swapped": [block(0, 0, 0, 20, 40, 10)], "around the dot": [block(-20, -10, 0, 40, 20, 10)] },
    hole: {
      "15 and 10 swapped": [hole([10, 15, 10], { diameter: 6 })],
      "15 from the right end": [hole([25, 10, 10], { diameter: 6 })],
      "in the front side": [hole([15, 0, 5], { diameter: 6 })],
      "not all the way through": [hole([15, 10, 10], { diameter: 6, depth: 5 })],
    },
    lengthen: {
      "the short end on the left": [["solid.press_pull", { face: [0, 10, 5], distance: 10 }]],
      "the top": [["solid.press_pull", { face: [5, 5, 10], distance: 10 }]],
      "shorter, not longer": [["solid.press_pull", { face: [40, 10, 5], distance: -10 }]],
    },
    thicken: {
      "the long side at the back": [["solid.offset_face", { faces: [[25, 20, 5]], distance: 2 }]],
      "the short end on the right": [["solid.offset_face", { faces: [[50, 10, 5]], distance: 2 }]],
      "thinner, not thicker": [["solid.offset_face", { faces: [[25, 0, 5]], distance: -2 }]],
    },
    heal: {
      "Heal off": [["face.delete", { faces: [[18, 10, 5]], heal: false }]],
      "the long side facing you": [["face.delete", { faces: [[25, -2, 5]], heal: true }]],
    },
  },
  "pattern-on-path": {
    plate: { "Z left at 0": [block(0, 0, 0, 40, 25, 3)], "40 and 25 swapped": [block(0, 0, -3, 25, 40, 3)] },
    "route-sketch": { "the sheet standing up in front": [sketch("XZ")], "a side of the plate": [sketch({ face: [20, 0, -1.5] })], "the bottom of the plate": [sketch({ face: [20, 12, -3] })] },
    line: { "from the dot": [line([0, 0], [20, 0])], "up, not to the right": [line([5, 5], [5, 25])], "at a slant": [line([5, 5], [25, 15])] },
    bend: {
      "from the left end of the line": [tangentArc("l1.start", [35, 15])],
      "a straight line": [line("l1.end", [35, 15])],
      "35 and 15 swapped": [tangentArc("l1.end", [15, 35])],
    },
    finish: CANCELED,
    stud: {
      "joined to the plate": [cylinder([5, 5, 0], { diameter: 2, height: 4, operation: "join" })],
      "X and Y left at 0": [cylinder([0, 0, 0], { diameter: 2, height: 4 })],
      "2 for the radius": [cylinder([5, 5, 0], { radius: 2, height: 4 })],
    },
    pattern: {
      "only along the line": [["solid.pattern.path", { bodies: ["Body2"], path_sketch: { $feature: 2 }, path: ["l1"], count: 5, orientation: "identical", spacing: 8 }]],
      "the plate, not the post": [["solid.pattern.path", { bodies: ["Body1"], path_sketch: { $feature: 2 }, path: ["l1", "a1"], count: 5, orientation: "identical", spacing: 8 }]],
      "in a straight row": [["solid.pattern.rectangular", { bodies: ["Body2"], dir1: [1, 0, 0], count1: 5, spacing1: 8 }]],
    },
  },
  "molded-part-features": {
    box: { "60 and 40 swapped": [block(0, 0, 0, 40, 60, 20)], "around the dot": [block(-30, -20, 0, 60, 40, 20)] },
    shell: {
      "open at the bottom": [["solid.shell", { faces: [[30, 20, 0]], thickness: 2 }]],
      "open at the front": [["solid.shell", { faces: [[30, 0, 10]], thickness: 2 }]],
      "walls outward": [["solid.shell", { faces: [[30, 20, 20]], thickness: 2, direction: "outside" }]],
    },
    "first-post": { "on the rim": [boss([1, 20, 20])], "against the corner": [boss([3, 3, 2])], "a solid cylinder": [cylinder([10, 10, 2], { diameter: 6, height: 12, operation: "join" })] },
    "second-post": { "the first post's place again": [boss([10, 10, 2])], "on the rim": [boss([59, 20, 20])], "against the corner": [boss([57, 37, 2])] },
    lip: { "the floor": [lip([30, 5, 2])], "the outside of a wall": [lip([0, 20, 10])] },
    snap: { "on the rim": [snap([30, 1, 20])], "Length and Width swapped": [snap([30, 5, 2], { length: 6, width: 16 })] },
  },
  gears: {
    component: { "let loose afterward": [toPart("Body1"), ground("Body1", false)] },
    "large-pivot": {
      "on the wrong shaft": [pivot("revolute", [0, 0, 4])],
      "a rigid joint": [pivot("rigid", [30, 0, 4])],
      "Flip left off": [pivot("revolute", [30, 0, 4], { flip: false })],
      "another name": [pivot("revolute", [30, 0, 4], { name: "Pivot" })],
    },
    "small-pivot": {
      "a rigid joint": [asBuilt("rigid", "Spur Gear M1 Z20", "Body1", { name: "Small pivot" })],
      "another name": [asBuilt("revolute", "Spur Gear M1 Z20", "Body1", { name: "Pivot" })],
      "the large gear instead": [asBuilt("revolute", "Spur Gear M1 Z40", "Body1", { name: "Small pivot" })],
    },
  },
  "stitch-to-solid": {
    "bottom-cap": {
      "only three of the four edges": [["surface.patch", { body: "Body1", edges: [[15, 0, 0], [30, 10, 0], [15, 20, 0]] }]],
      "the rectangle extruded, not a patch": [extrude({ sketch: { $feature: 1 }, distance: 1, operation: "new" })],
    },
  },
  "sheet-metal-flanges": {
    unfold: { "Refold instead": [["sheet.refold", { body: "Body1" }]] },
    refold: { "Unfold once more": [["sheet.unfold", { body: "Body1" }]] },
  },
  fasteners: {
    "lower-plate": {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 3, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 3, direction: "symmetric", operation: "new" })],
    },
    "upper-hole": {
      "15 and 10 swapped": [hole([-5, 5, 6], { clearance: "M4", fit: "normal", targets: ["Body2"] })],
      "the lower plate again": [hole([0, 0, 3], { clearance: "M4", fit: "normal", targets: ["Body1"] })],
      "as wide as the screw": [hole([0, 0, 6], { diameter: 4, through_all: true, targets: ["Body2"] })],
    },
    screw: { "from below": [screw({ at: [-2.25, 0, 0] })], "another name": [screw({ name: "Bolt" })] },
    nut: { "on the head's side": [nut({ at: [2.25, 0, 6] })], "another name": [nut({ name: "Hex nut" })] },
    resize: { "the nut, not the screw": [["parts.resize", { component: "Nut", length: 12 }]], "10 again": [["parts.resize", { component: "Screw", length: 10 }]] },
  },
  "materials-and-mass": {
    "sample-1": {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 5, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 5, direction: "symmetric", operation: "new" })],
    },
    "sample-2": {
      "the first rectangle once more": [extrude({ sketch: { $feature: 1 }, distance: 5, operation: "new" })],
      downward: [extrude({ sketch: { $feature: 3 }, distance: 5, direction: "negative", operation: "new" })],
    },
  },
  "hems-and-folds": {
    base: { "extruded, not a flange": [extrude({ sketch: { $feature: 1 }, distance: 2 })] },
    "path-flange": {
      "the edge on the right": [["sheet.path_flange", { body: "Body1", edge: [80, 15, 2], sketch: { $feature: 6 }, curves: ["l1", "l2"] }]],
      "only the upright line": [["sheet.path_flange", { body: "Body1", edge: [0, 15, 2], sketch: { $feature: 6 }, curves: ["l1"] }]],
    },
  },
  "weldment-details": {
    rail: { "a 4 mm wall": [tube(1, { wall: 4 })], "40 by 20": [tube(1, { height: 20 })] },
    upright: { "the lying line again": [tube(1)], "a 4 mm wall": [tube(3, { wall: 4 })] },
    trim: { "the standing tube cut instead": [trim(4, 2, "start")], "the lying tube's other end": [trim(2, 4, "start")] },
    brace: { "only one of the two tubes": [["frame.gusset", { supports: [{ face: [100, 0, 20], body: "Rect Tube 40x40x3", index: 17 }], leg1: 60, leg2: 60, thickness: 4 }]] },
    "rail-cap": { "the standing tube instead": [cap(STANDING_END)] },
    "upright-cap": { "the lying tube once more": [cap(LYING_END)] },
  },
  "assembly-patterns": {
    "base-component": { "let loose afterward": [toPart("Body1"), ground("Body1", false)] },
    "seed-component": { "held still, too": [toPart("Body2"), ground("Body2", true)], "the base once more": [toPart("Body1")] },
    joint: { "one that turns": [asBuilt("revolute", "Body2", "Body1", { at: { point: [0, 6, 0], z: [0, 0, 1], x: [1, 0, 0] } })] },
    change: { "the base, not the block": [redefine(1, "solid.box", { corner: [-10, -20, -3], length: 80, width: 40, height: 10 })], "10 for Y": [seed(6, 10)] },
  },
  "guided-lofts": {
    lower: { "20 for the radius": [circle(0, 0, 20)], "beside the dot": [circle(5, 5, 10)] },
    "finish-lower": CANCELED,
    upper: { "20 for the radius": [circle(0, 0, 20)], "beside the dot": [circle(5, 5, 10)] },
    "finish-upper": CANCELED,
    rail: {
      "a straight line": [line([10, 0], [10, 40])],
      "from the middle": [bent([0, 0], [0, 40], [10, 20])],
      "bent toward the middle": [bent([10, 0], [10, 40], [5, 20])],
    },
    "finish-rail": CANCELED,
    plain: { "extruded instead": [extrude({ sketch: { $feature: 1 }, distance: 40, operation: "new" })] },
    guided: { "OK without the rail": [redefine(5, "solid.loft", { sections: [{ sketch: { $feature: 1 } }, { sketch: { $feature: 3 } }], operation: "new" })] },
  },
  "variable-fillets": {
    "first-block": { "40 and 30 swapped": [block(0, 0, 0, 30, 40, 20)], "around the dot": [block(-20, -15, 0, 40, 30, 20)] },
    "variable-round": {
      "the big round at the left end": [fillet([[20, 0, 20]], { type: "variable", radius: 2, radius2: 6, start: [40, 0, 20] })],
      "the top edge at the back": [fillet([[20, 30, 20]], { type: "variable", radius: 2, radius2: 6, start: [0, 30, 20] })],
      "the bottom edge in front": [fillet([[20, 0, 0]], { type: "variable", radius: 2, radius2: 6, start: [0, 0, 0] })],
      "2 all along": [fillet([[20, 0, 20]], { radius: 2 })],
    },
    "second-block": { "X left at 0": [block(0, 0, 0, 40, 30, 20)], "60 typed for Y": [block(0, 60, 0, 40, 30, 20)] },
    "face-setbacks": {
      "the first block's back edge": [fillet([[20, 30, 20]], { type: "two_distance", distance: 3, distance2: 6 })],
      "the top edge at the back": [fillet([[80, 30, 20]], { type: "two_distance", distance: 3, distance2: 6 })],
      "one radius": [fillet([[80, 0, 20]], { radius: 3 })],
    },
    "third-block": { "60 for X again": [block(60, 0, 0, 40, 30, 20)], "120 typed for Y": [block(0, 120, 0, 40, 30, 20)] },
    "unequal-bevel": {
      "the top edge at the back": [chamfer([[140, 30, 20]], { distance: 3, distance2: 6 })],
      "one distance": [chamfer([[140, 0, 20]], { distance: 3 })],
      "rounded, not cut flat": [fillet([[140, 0, 20]], { type: "two_distance", distance: 3, distance2: 6 })],
    },
  },
  "first-drawing": {
    plate: { "60 and 40 swapped": [block(0, 0, 0, 40, 60, 6)], "around the dot": [block(-30, -20, 0, 60, 40, 6)] },
    hole: { "30 and 20 swapped": [hole([20, 30, 6], { diameter: 12 })], "12 for the depth": [hole([30, 20, 6], { diameter: 12, depth: 3 })] },
    views: { "an empty drawing": drawing("Plate drawing", false) },
    section: { "a detail view instead": [detail([30, 20], 10)] },
    title: { "the two boxes swapped": [titles("PL-001", "Plate")], "in small letters": [titles("plate", "PL-001")], "one zero left out": [titles("Plate", "PL-01")] },
  },
  "config-suppression": {
    hole: {
      "at the right end": [hole([50, 15, "thickness"], { diameter: 4 })],
      "in the front side": [hole([10, 0, 3], { diameter: 4 })],
      "not all the way through": [hole([10, 15, "thickness"], { diameter: 4, depth: 3 })],
    },
    pattern: {
      "along the short side": [["solid.pattern.rectangular", { features: [{ $feature: "2" }], dir1: [0, 1, 0], count1: 3, spacing1: 20 }]],
      "to the left, into the air": [["solid.pattern.rectangular", { features: [{ $feature: "2" }], dir1: [-1, 0, 0], count1: 3, spacing1: 20 }]],
    },
    round: { "a long edge of the top": [fillet([[30, 0, 6]], { radius: 2 })], "cut flat, not round": [chamfer([[0, 0, 3]], { distance: 2 })] },
    single: {
      "not activated": [["config.column", { feature: { $feature: 3 } }], row("Single", { "param:thickness": "6 mm", [HOLES]: true })],
      "not ticked": [["config.column", { feature: { $feature: 3 } }], row("Single", { "param:thickness": "6 mm", [HOLES]: false }), activate("Single")],
      "the round ticked, not the pattern": [["config.column", { feature: { $feature: 4 } }], row("Single", { "param:thickness": "6 mm", "suppress:$feature:4": true }), activate("Single")],
    },
    thick: {
      "10 typed in Single's row": [row("Single", { "param:thickness": "10 mm" }), activate("Single")],
      "the tick left in": [row("Thick", { "param:thickness": "10 mm", [HOLES]: true }), activate("Thick")],
      "Single activated again": [row("Thick", { "param:thickness": "10 mm", [HOLES]: false }), activate("Single")],
    },
    standard: {
      "the tick left in": [row("Standard", { "param:thickness": "6 mm", [HOLES]: true }), activate("Standard")],
      "Thick activated again": [row("Standard", { "param:thickness": "6 mm", [HOLES]: false }), activate("Thick")],
    },
    "switch-single": { "Thick, not Single": [activate("Thick")] },
    "switch-thick": { "Standard, not Thick": [activate("Standard")] },
  },
  interference: {
    plate: { "X and Y left at 0": [block(0, 0, 0, 30, 30, 8)], "Y left at 0": [block(-15, 0, 0, 30, 30, 8)] },
    hole: {
      "a body of its own": [cylinder([0, 0, 0], { diameter: 10, height: 8 })],
      "joined, not cut": [cylinder([0, 0, 0], { diameter: 10, height: 8, operation: "join" })],
      "10 for the radius": [cylinder([0, 0, 0], { radius: 10, height: 8, operation: "cut" })],
    },
    "plate-component": { "let loose afterward": [toPart("Body1"), ground("Body1", false)] },
    pin: {
      "Z left at 0": [cylinder([0, 0, 0], { diameter: 10.4, height: 12 })],
      "joined to the plate": [cylinder([0, 0, -2], { diameter: 10.4, height: 12, operation: "join" })],
      "2 for Z, without the minus": [cylinder([0, 0, 2], { diameter: 10.4, height: 12 })],
    },
    "pin-component": { "held still, too": [toPart("Body2"), ground("Body2", true)] },
    resize: {
      "9.6 for the height": [redefine(4, "solid.cylinder", { base: [0, 0, -2], diameter: 10.4, height: 9.6, operation: "new" })],
      "the hole, not the pin": [redefine(2, "solid.cylinder", { base: [0, 0, 0], diameter: 9.6, height: 8, operation: "cut", targets: ["Body1"] })],
    },
  },
  "exploded-view": {
    lift: { "another name": [explode("Up", 1)], "2 beside Explode": [explode("Lift", 2)] },
    "show-lift": { "Assembled instead": [show()] },
    "hide-lift": { "Lift once more": [show("Lift")] },
    spread: { "1 beside Explode": [explode("Spread", 1)], "called Lift again": [explode("Lift", 2)] },
    "show-spread": { "Lift instead": [show("Lift")], "Assembled instead": [show()] },
    "hide-spread": { "Spread once more": [show("Spread")], "Lift instead": [show("Lift")] },
  },
  "assembly-drawing": {
    base: { "40 and 30 swapped": [block(0, 0, 0, 30, 40, 4)], "around the dot": [block(-20, -15, 0, 40, 30, 4)] },
    block: { "Z left at 0": [block(10, 8, 0, 20, 14, 8)], "joined to the base": [block(10, 8, 4, 20, 14, 8, "join")], "10 and 8 swapped": [block(8, 10, 4, 20, 14, 8)] },
    components: { "only the base": [toPart("Body1")], "the block first, so that it is the one held still": [toPart("Body2"), toPart("Body1")] },
    sheet: { "an empty drawing": drawing("Assembly sheet", false) },
    list: { "a balloon instead": [balloon(1, [20, 0, 0], [-65, 10])] },
    "balloon-base": { "clicked twice, so two of them": [balloon(1, [20, 0, 0], [-65, 10]), balloon(1, [20, 0, 0], [-65, 20])] },
    balloons: { "clicked twice, so one too many": [balloon(2, [20, 8, 12], [65, 25]), balloon(2, [20, 8, 12], [65, 35])] },
  },
  "detail-break-views": {
    bar: { "240 and 16 swapped": [block(0, 0, 0, 16, 240, 4)], "around the dot": [block(-120, -8, 0, 240, 16, 4)] },
    hole: { "12 and 8 swapped": [hole([8, 12, 4], { diameter: 3 })], "12 from the right end": [hole([228, 8, 4], { diameter: 3 })] },
    sheet: { "an empty drawing": [["drawing.create", { standard_views: false }]] },
    detail: { "a section view instead": [["drawing.view.section", { parent: { $view: "Above Front" }, line: { kind: "full", points: [[-10, 8], [250, 8]], arrows: "left" } }]] },
    break: { "a second detail view": [detail([12, 8], 6)] },
    title: { "the two boxes swapped": [titles("BAR-049", "Long bar")], "a capital B": [titles("Long Bar", "BAR-049")], "one zero left out": [titles("Long bar", "BAR-49")] },
  },
};
