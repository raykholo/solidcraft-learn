// Lessons 51 to 70: what a beginner plausibly does instead, for tools/break-lessons.mjs, in the same shape as
// ../mistakes.mjs. Only steps that file leaves out are here. A right check refuses every one of these. Some checks
// don't yet: tools/cases/known.mjs names them, with the reason.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const line = (...points) => ["sketch.line", { points }];
const joined = (...points) => ["sketch.line", { points, infer: true }];
const closed = (...points) => ["sketch.line", { points, closed: true, infer: true }];
const slot = (p0, p1, width = 4) => ["sketch.slot.center_to_center", { p0, p1, width }];
const size = (id, value) => ["sketch.dimension", { entities: [id], value }];
const between = (a, b, type, value) => ["sketch.dimension", { entities: [a, b], type, value }];
const undo = ["edit.undo", {}];
const CANCELED = { "canceled instead of finished": [["sketch.cancel", {}]] };
const block = (corner, length, width, height, more = {}) => ["solid.box", { corner, length, width, height, ...more }];
const post = (base, diameter, height, operation, more = {}) => ["solid.cylinder", { base, diameter, height, operation, ...more }];
const extrude = (params) => ["solid.extrude", params];
const revolve = (angle, axis = "Z", more = {}) => ["solid.revolve", { axis: { type: "world", axis }, angle, ...more }];
const fillet = (edges, radius) => ["solid.fillet", { edges, radius }];
const chamfer = (edges, distance) => ["solid.chamfer", { edges, distance }];
const shell = (faces, thickness, direction = "inside") => ["solid.shell", { faces, thickness, direction }];
const hole = (position, diameter, more = {}) => ["solid.hole", { position, diameter, ...more }];
const draft = (faces, more = {}) => ["solid.draft", { faces, angle: 2, neutral: "XY", pull: [0, 0, 1], ...more }];
const rib = (place, curve, more = {}) => ["solid.rib", { sketch: { $feature: place }, curves: [curve], thickness: 1, direction: "normal", depth: 8, flip: true, ...more }];
const row = (place, dir1, count1, spacing1) => ["solid.pattern.rectangular", { features: [{ $feature: place }], dir1, count1, spacing1 }];
const ring = (place, axis, count, angle = 360, more = {}) => ["solid.pattern.circular", { features: [{ $feature: place }], axis, count, angle, ...more }];
const raised = (offset, from = "XY") => ["construct.plane", { refs: [from], with: { offset } }];
const rule = (name, more = {}) => ["sheet.manage_rules", { name, thickness: 2, bend_radius: 2, k_factor: 0.5, active: true, ...more }];
const wall = (edge, more = {}) => ["sheet.flange", { body: "Body1", edges: [edge], height: 16, angle: 90, height_from: "outer", position: "inside", ...more }];
const foot = (edge, more = {}) => ["sheet.flange", { body: "Body1", edges: [edge], height: 45, angle: 70, height_from: "outer", position: "inside", flip: true, ...more }];
const hem = (edge, length, more = {}) => ["sheet.hem", { body: "Body1", edges: [edge], length, gap: 2, ...more }];
const tube = (place, more = {}) => ["frame.member", { sketch: { $feature: place }, profile: { kind: "rect_tube", width: 40, height: 40, wall: 3 }, ...more }];
const LEGS = [[4, "l1"], [4, "l2"], [7, "l1"], [7, "l2"]];
const trim = (legs, face, end = "start") => ["frame.trim", { members: legs.map(([place, name]) => ({ feature: { $feature: place }, line: name })), to: [{ plane: { face } }], end }];
const SIDES = {
  left: [{ face: [100, 0, -20], body: "Rect Tube 40x40x3", index: "$face" }, { face: [20, 0, -100], body: "Rect Tube 40x40x3 (5)", index: "$face" }],
  right: [{ face: [300, 0, -20], body: "Rect Tube 40x40x3", index: "$face" }, { face: [380, 0, -100], body: "Rect Tube 40x40x3 (6)", index: "$face" }],
};
const gusset = (supports, more = {}) => ["frame.gusset", { supports, leg1: 60, leg2: 60, thickness: 4, ...more }];
const FEET = [[0, 18, 5], [400, 18, 6], [0, 258, 7], [400, 258, 8]].map(([x, y, n]) => ({ face: [x, y, -300], body: `Rect Tube 40x40x3 (${n})`, index: "$face" }));
const caps = (faces) => ["frame.end_cap", { faces, thickness: 3 }];
const TUBES = ["Rect Tube 40x40x3", ...[2, 3, 4, 5, 6, 7, 8].map((n) => `Rect Tube 40x40x3 (${n})`)];
const CAPS = [5, 6, 7, 8].map((n) => `Rect Tube 40x40x3 (${n}) End Cap`);
const made = (bodies, material) => ["material.assign", { bodies, material }];
const parts = (...bodies) => ["component.from_bodies", { bodies }];
const asBuilt = (type, a, b, at, more = {}) => ["joint.as_built", { type, a, b, at, ...more }];
const upright = (x, y, z) => ({ point: [x, y, z], z: [0, 0, 1], x: [1, 0, 0] });
const onto = (name, gear, z, x, more = {}) => ["joint.create", { type: "revolute", a: { occurrence: gear, ...upright(0, 0, z) }, b: { occurrence: "Body1", ...upright(x, 0, 5) }, flip: true, name, ...more }];
const gear = (teeth, module = 1) => ["gear.insert", { module, teeth, face_width: 4, bore_diameter: 4 }];
const drive = (joint, value) => ["joint.drive", { joint, value }];
const balloon = (point, part, at) => ["drawing.balloon.add", { view: { $view: "Front" }, edge: { point, path: [{ $part: part }] }, at }];
const partsList = ["drawing.table.add", { sheet: "Sheet 1", kind: "parts_list" }];
const across = (parent, ...points) => ["drawing.view.section", { parent: { $view: parent }, line: { kind: "full", points, arrows: "left" } }];
const overall = (view, direction) => ["drawing.dimension.add", { view: { $view: view }, kind: { overall: { body: "Body1", direction } } }];
const named = (name, expression, unit = "mm") => ["parameters.add", { name, expression, unit }];
const config = (name, values = {}) => ["config.row", { name, values }];
const column = (param) => ["config.column", { param }];
const activate = (name) => ["config.activate", { row: name }];
const screw = (at, name) => ["parts.fastener", { family: "socket_head_cap_screw", at, length: 25, name }];
const patch = (...edges) => ["surface.patch", { body: "Body1", edges }];
const thread = (params) => ["solid.thread", { modeled: true, length: 10, hand: "right", ...params }];
const otherPlanes = (right) => Object.fromEntries(["XY", "XZ", "YZ"].filter((p) => p !== right).map((p) => [`the sketch on ${p}`, [sketch(p)]]));

export const MISTAKES = {
  "capstone-hinge": {
    "leaf-1-barrel": {
      "a body of its own": [post([0, 0, 0], 8, 9, "new")],
      "at the far end of the plate": [post([-25, 0, 0], 8, 9, "join", { targets: ["Body1"] })],
      "lying down": [post([0, 0, 0], 8, 9, "join", { axis: "Y", targets: ["Body1"] })],
    },
    "leaf-1": {
      "joined, not cut": [post([0, 0, 0], 4, 9, "join", { targets: ["Body1"] })],
      "a body of its own": [post([0, 0, 0], 4, 9, "new")],
      "through the plate": [post([-13, 0, 0], 4, 9, "cut", { targets: ["Body1"] })],
    },
    "leaf-2-barrel": {
      "Z left at 0": [post([0, 0, 0], 8, 9, "join")],
      "a body of its own": [post([0, 0, 11], 8, 9, "new")],
      "at the far end of the plate": [post([25, 0, 11], 8, 9, "join", { targets: ["Body2"] })],
    },
    "leaf-2": {
      "Z left at 0": [post([0, 0, 0], 4, 9, "cut")],
      "joined, not cut": [post([0, 0, 11], 4, 9, "join", { targets: ["Body2"] })],
    },
    pin: {
      "joined to the hinge": [post([0, 0, -1], 3.6, 22, "join")],
      "Z left at 0": [post([0, 0, 0], 3.6, 22, "new")],
      "lying down": [post([0, 0, -1], 3.6, 22, "new", { axis: "X" })],
    },
    joint: {
      "one that can't turn": [asBuilt("rigid", "Body1", "Body2", upright(0, 0, 11))],
      "the pin instead of the upper half": [asBuilt("revolute", "Body1", "Body3", upright(0, 0, 11))],
      "a straight edge of the plate instead of the round one": [asBuilt("revolute", "Body1", "Body2", { point: [-13, -1.5, 9], z: [1, 0, 0], x: [0, 1, 0] })],
    },
    explode: { "called hinge": [["explode.create", { name: "hinge", scale: 1 }]], "no name typed": [["explode.create", { scale: 1 }]] },
    show: { "the circle of the whole hinge": [["explode.show", {}]] },
    assemble: { "Hinge clicked again": [["explode.show", { view: "Hinge" }]] },
    sheet: { "an empty sheet": [["drawing.create", {}]] },
    list: { "the list placed twice": [partsList, partsList], "a balloon first": [balloon([-25, 0, 9], 1, [-65, 25])] },
    "balloon-1": { "the upper half": [balloon([25, 0, 20], 2, [65, 25])] },
    "balloon-2": { "the lower half a second time": [balloon([-25, 0, 0], 1, [-65, -25])] },
    balloons: { "the upper half once more": [balloon([25, 0, 11], 2, [65, -25])] },
  },
  "capstone-enclosure": {
    outline: CANCELED,
    stock: { "K Factor left as it was": [rule("Cover stock", { k_factor: 0.44 })], "another name": [rule("Cover")] },
    base: {
      "extruded, not a flange": [extrude({ sketch: { $feature: 1 }, distance: 2 })],
      downward: [["sheet.flange", { sketch: { $feature: 1 }, rule: "Cover stock", flip: true }]],
    },
    "near-wall": {
      "the long side at the back": [wall([30, 40, 2])],
      "a short side": [wall([60, 20, 2])],
      "measured from the inside": [wall([30, 0, 2], { height_from: "inner" })],
      downward: [wall([30, 0, 2], { flip: true })],
    },
    "far-wall": {
      "a short side": [wall([60, 20, 2])],
      "on top of the first wall": [wall([30, 0, 16])],
      "measured from the inside": [wall([30, 40, 2], { height_from: "inner" })],
    },
    hem: {
      "the wall at the back": [hem([30, 40, 16], 6)],
      "folded to the other side": [hem([30, 0, 16], 6, { flip: true })],
      "a short side of the floor": [hem([60, 20, 2], 6)],
    },
    vent: { "near the right end": [hole([46, 20, 2], 4)], "in the middle": [hole([30, 20, 2], 4)], "in the wall": [hole([14, 0, 10], 4)] },
    vents: { "across the cover": [row("6", [0, 1, 0], 5, 8)], "the other way, off the end": [row("6", [-1, 0, 0], 5, 8)] },
    unfold: { "the button beside it": [["sheet.refold", { body: "Body1" }]] },
    refold: { "Unfold once more": [["sheet.unfold", { body: "Body1" }]], "taken back with Undo instead": [undo] },
  },
  "capstone-frame": {
    "top-route": CANCELED,
    "top-members": { "butt corners": [tube(1, { corner: "butt" })], "Corner Type left at None": [tube(1)] },
    "front-routes": CANCELED,
    "front-legs": { "the lines of the top again": [tube(1)], "a 4 mm wall": [tube(3, { profile: { kind: "rect_tube", width: 40, height: 40, wall: 4 } })] },
    "back-sheet": { "240 to the front": [raised(-240, "XZ")], "from the sheet that lies flat": [raised(240)], "from the sheet at the side": [raised(240, "YZ")] },
    "back-routes": CANCELED,
    "back-legs": { "the front lines again": [tube(3)], "the lines of the top again": [tube(1)] },
    trim: {
      "only the front legs": [trim(LEGS.slice(0, 2), [100, 0, -20])],
      "to the front of the tube": [trim(LEGS, [100, -20, 0])],
      "to the top of the tube": [trim(LEGS, [100, 0, 20])],
      "the lower ends": [trim(LEGS, [100, 0, -20], "end")],
    },
    "gusset-1": { "at the right leg": [gusset(SIDES.right)] },
    "gusset-2": { "at the left leg again": [gusset(SIDES.left)] },
    caps: { "one leg left out": [caps(FEET.slice(0, 3))], "only the front legs": [caps(FEET.slice(0, 2))] },
    steel: {
      "the caps left out": [made([...TUBES, "Gusset", "Gusset (2)"], "Steel")],
      "the plates left out": [made([...TUBES, ...CAPS], "Steel")],
      aluminum: [made([...TUBES, "Gusset", "Gusset (2)", ...CAPS], "Aluminum")],
    },
  },
  "capstone-molded-case": {
    blank: { "length and width swapped": [block([0, 0, 0], 40, 60, 20)], "around the dot": [["solid.box", { center: [0, 0, 10], length: 60, width: 40, height: 20 }]] },
    shell: { "open at the bottom": [shell([[30, 20, 0]], 2)], "open at the front": [shell([[30, 0, 10]], 2)], "walls outward": [shell([[30, 20, 20]], 2, "outside")] },
    draft: {
      "only the two walls in front": [draft([[30, 0, 10], [60, 20, 10]])],
      "one wall left out": [draft([[30, 0, 10], [60, 20, 10], [30, 40, 10]])],
      "leaning the other way": [draft([[30, 0, 10], [60, 20, 10], [30, 40, 10], [0, 20, 10]], { pull: [0, 0, -1] })],
    },
    "rib-guides": { "the first line once more": [line([8, 16], [52, 16])], "upright, from the first line": [line([52, 16], [52, 24])] },
    "finish-guides": CANCELED,
    "first-rib": { "downward, out of the case": [rib(4, "l1", { flip: false })], "the upper line": [rib(4, "l2")] },
    "second-rib": { "the first line again": [rib(4, "l1")], "downward, out of the case": [rib(4, "l2", { flip: false })] },
    boss: {
      "at the upper right": [["plastic.boss", { position: [50, 32, 2], diameter: 6, height: 12, hole_diameter: 3 }]],
      "on top of a wall": [["plastic.boss", { position: [30, 16, 10], diameter: 6, height: 12, hole_diameter: 3 }]],
    },
    lip: { "on the floor": [["plastic.lip", { face: [30, 30, 2], width: 1, height: 2 }]], "1 and 2 swapped": [["plastic.lip", { face: [1.3, 20, 20], width: 2, height: 1 }]] },
  },
  "capstone-surface-scoop": {
    outline: CANCELED,
    walls: {
      "a solid block": [extrude({ sketch: { $feature: 1 }, distance: 20 })],
      "one side only": [["surface.extrude", { sketch: { $feature: 1 }, curves: ["l1"], distance: 20 }]],
      downward: [["surface.extrude", { sketch: { $feature: 1 }, distance: -20 }]],
    },
    "cap-1": { "the four top edges": [patch([30, 0, 20], [60, 20, 20], [30, 40, 20], [0, 20, 20])], "one edge left out": [patch([30, 0, 0], [60, 20, 0], [30, 40, 0])] },
    "cap-2": { "the bottom again": [patch([30, 0, 0], [60, 20, 0], [30, 40, 0], [0, 20, 0])], "one edge left out": [patch([30, 0, 20], [60, 20, 20], [30, 40, 20])] },
    stitch: { "the top left out": [["surface.stitch", { bodies: ["Body1", "Body2"] }]], "the bottom left out": [["surface.stitch", { bodies: ["Body1", "Body3"] }]] },
    shell: {
      "only the top": [shell([[30, 20, 20]], 2)],
      "the top and the back": [shell([[30, 20, 20], [30, 40, 10]], 2)],
      "the top and a short side": [shell([[30, 20, 20], [60, 20, 10]], 2)],
    },
    "handle-outline": CANCELED,
    handle: {
      "a body of its own": [extrude({ sketch: { $feature: 7 }, distance: 4, operation: "new" })],
      downward: [extrude({ sketch: { $feature: 7 }, distance: 4, direction: "negative", operation: "join" })],
      "half up, half down": [extrude({ sketch: { $feature: 7 }, distance: 4, direction: "symmetric", operation: "join" })],
    },
    round: { "the lower edge": [fillet([[30, 110, 0]], 0.8)], "an upright edge at the end": [fillet([[24, 110, 2]], 0.8)], "cut flat, not round": [chamfer([[30, 110, 4]], 0.8)] },
  },
  "capstone-gear-pair": {
    support: {
      "from the dot": [block([0, 0, 0], 70, 50, 3)],
      "on top of the sheet, not below it": [block([-15, -25, 0], 70, 50, 3)],
      "the minus signs left out": [block([15, 25, 3], 70, 50, 3)],
      "70 and 50 swapped": [block([-15, -25, -3], 50, 70, 3)],
    },
    shafts: {
      "20 away": [post([20, 0, 0], 3.6, 5, "join", { targets: ["Body1"] })],
      "30 to the back": [post([0, 30, 0], 3.6, 5, "join", { targets: ["Body1"] })],
      "loose, not joined": [post([30, 0, 0], 3.6, 5, "new")],
    },
    component: { "set free again": [parts("Body1"), ["occurrence.ground", { occurrence: "Body1", grounded: false }]] },
    large: { "20 teeth": [gear(20)], "module 2": [gear(40, 2)] },
    "large-pivot": {
      "on the first post": [onto("Large pivot", "Spur Gear M1 Z40", 4, 0)],
      "Flip left off": [["joint.create", { type: "revolute", a: { occurrence: "Spur Gear M1 Z40", ...upright(0, 0, 4) }, b: { occurrence: "Body1", ...upright(30, 0, 5) }, name: "Large pivot" }]],
      "one that can't turn": [onto("Large pivot", "Spur Gear M1 Z40", 4, 30, { type: "rigid" })],
      "the gear's lower edge": [onto("Large pivot", "Spur Gear M1 Z40", 0, 30)],
    },
    small: { "40 teeth again": [gear(40)], "module 2": [gear(20, 2)] },
    "small-pivot": {
      "on the large gear's post": [onto("Small pivot", "Spur Gear M1 Z20", 4, 30)],
      "one that can't turn": [onto("Small pivot", "Spur Gear M1 Z20", 4, 0, { type: "rigid" })],
      "the gear's lower edge": [onto("Small pivot", "Spur Gear M1 Z20", 0, 0)],
    },
    link: {
      "both the same size": [["joint.gear", { a: "Small pivot", b: "Large pivot", ra: 10, rb: 10 }]],
      "10 and 20 swapped": [["joint.gear", { a: "Small pivot", b: "Large pivot", ra: 20, rb: 10 }]],
    },
    phase: { "the small gear turned": [drive("Small pivot", 4.5)], "the other way": [drive("Large pivot", -4.5)] },
    drive: { "the large gear driven": [drive("Large pivot", 60)], "the other way": [drive("Small pivot", -60)] },
  },
  "capstone-jar-lid": {
    outline: CANCELED,
    blank: {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 14, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 14, direction: "symmetric", operation: "new" })],
    },
    shell: { "open at the bottom": [shell([[0, 0, 0]], 3)], "the round wall": [shell([[23, 0, 7]], 3)], "walls outward": [shell([[0, 0, 14]], 3, "outside")] },
    thread: {
      "along the whole wall": [["solid.thread", { face: [20, 0, 12], from: [0, 0, 14], designation: "M40x1.5", modeled: true, hand: "right" }]],
      "the wall outside": [thread({ face: [23, 0, 7], from: [0, 0, 14], designation: "M40x1.5", length: 8 })],
      "Modeled left off": [thread({ face: [20, 0, 12], from: [0, 0, 14], designation: "M40x1.5", length: 8, modeled: false })],
    },
    rim: { "the inner edge": [fillet([[20, 0, 14]], 0.5)], "the edge at the bottom": [fillet([[23, 0, 0]], 0.5)], "cut flat, not round": [chamfer([[23, 0, 14]], 0.5)] },
    "rib-guide": CANCELED,
    rib: { "downward, off the lid": [rib(6, "l1", { depth: 10 })], "1 and 10 swapped": [rib(6, "l1", { thickness: 10, depth: 1, flip: false })] },
    grips: {
      "half a turn": [ring("7", "Z", 12, 180, { join: true })],
      "around the bar's own edge": [ring("7", { edge: [25, 0.5, 5] }, 12, 360, { join: true })],
      "around the red line": [ring("7", "X", 12, 360, { join: true })],
    },
    material: { steel: [made(["Body1"], "Steel")] },
  },
  "capstone-phone-stand": {
    "name-width": { misspelled: [named("widht", 60)], "called Width": [named("Width", 60)], "called angle": [named("angle", 60, "deg")] },
    sizes: { "the unit left at mm": [named("angle", 60)], misspelled: [named("angel", 60, "deg")] },
    profile: {
      "the upright side at the dot": [closed([0, 0], [60, 0], [0, 104])],
      "to the left of the dot": [closed([0, 0], [-60, 0], [-60, 104])],
      "down instead of up": [closed([0, 0], [60, 0], [60, -104])],
      "not closed": [joined([0, 0], [60, 0], [60, 104])],
    },
    wedge: {
      "60 typed as a number": [extrude({ sketch: { $feature: 1 }, distance: 60, operation: "new" })],
      "to the back": [extrude({ sketch: { $feature: 1 }, distance: "width", direction: "negative", operation: "new" })],
      "half to each side": [extrude({ sketch: { $feature: 1 }, distance: "width", direction: "symmetric", operation: "new" })],
    },
    "finish-ledge": CANCELED,
    cable: {
      "Y left at 0": [block([-9, 0, -1], 18, 10, 14, { operation: "cut" })],
      "the first minus left out": [block([-9, "width/2 - 5", -1], 18, 10, 14, { operation: "cut" })],
      "Y typed as a number": [block([-9, -35, -1], 18, 10, 14, { operation: "cut" })],
      "joined, not cut": [block([-9, "-width/2 - 5", -1], 18, 10, 14, { operation: "join" })],
    },
    columns: {
      "called narrow": [["config.table", {}], config("narrow"), column("width"), column("angle")],
      "called Row 1": [["config.table", {}], config("Row 1"), column("width"), column("angle")],
    },
    narrow: {
      "the ledge suppressed, not the gap": [["config.column", { feature: { $feature: "4" } }], config("Narrow", { "param:width": "55 mm", "param:angle": "55 deg", "suppress:$feature:4": true }), activate("Narrow")],
      "only the width set": [["config.column", { feature: { $feature: "5" } }], config("Narrow", { "param:width": "55 mm", "suppress:$feature:5": true }), activate("Narrow")],
      "the box not ticked": [["config.column", { feature: { $feature: "5" } }], config("Narrow", { "param:width": "55 mm", "param:angle": "55 deg" }), activate("Narrow")],
    },
    wide: {
      "85 and 65 swapped": [["config.table", {}], config("Wide", { "param:width": "65 mm", "param:angle": "85 deg", "suppress:$feature:5": false }), activate("Wide")],
      "the box still ticked": [["config.table", {}], config("Wide", { "param:width": "85 mm", "param:angle": "65 deg", "suppress:$feature:5": true }), activate("Wide")],
      "Narrow activated again": [["config.table", {}], config("Wide", { "param:width": "85 mm", "param:angle": "65 deg", "suppress:$feature:5": false }), activate("Narrow")],
    },
  },
  "capstone-stepped-shaft": {
    chamfers: {
      "only the top edge": [chamfer([[4, 0, 0]], 0.5)],
      "the edge of the step for the lowest one": [chamfer([[4, 0, 0], [8, 0, -20]], 0.5)],
      "rounded, not cut flat": [fillet([[4, 0, 0], [8, 0, -50]], 0.5)],
    },
    thread: {
      "from the step up": [thread({ face: [4, 0, -2], from: [0, 0, -20], designation: "M8x1.25" })],
      "Modeled left off": [thread({ face: [4, 0, -2], from: [0, 0, 0], designation: "M8x1.25", modeled: false })],
      "the thick part": [thread({ face: [8, 0, -35], from: [0, 0, -20], designation: "M8x1.25" })],
    },
    "keyway-sketch": { "on the thin part": [rect(-2, 0, 2, -15)], "15 wide, 4 high": [rect(-7.5, -30, 7.5, -34)], "beside the middle": [rect(0, -30, 4, -45)], "up instead of down": [rect(-2, -30, 2, -15)] },
    views: { "an empty sheet": [["drawing.create", {}]] },
    section: {
      "through the thin part, above the slot": [across("Front", [-12, -10], [12, -10])],
      "along the shaft instead of across": [across("Front", [0, 5], [0, -55])],
      "in the view from above": [across("Above Front", [-12, 0], [12, 0])],
    },
    dimensions: { "the height twice": [overall("Front", "vertical"), overall("Front", "vertical")] },
    "section-size": { "in the front view again": [overall("Front", "horizontal")] },
  },
  "capstone-tool-holder": {
    block: {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 25, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 25, direction: "symmetric", operation: "new" })],
    },
    "pocket-outline": { "in the middle of the block": [circle(45, 15, 4)], "10 and 15 swapped": [circle(15, 10, 4)], "at the right end": [circle(80, 15, 4)] },
    "finish-pocket": CANCELED,
    "slot-sketch": { "on the front": [sketch({ face: [45, 0, 12] }, { project_edges: false })], "the flat sheet at the bottom": [sketch("XY")] },
    "slot-outline": { "across the holes": [slot([25, 15], [65, 15])], "from the front to the back": [slot([45, 5], [45, 25])], "a rectangle": [rect(25, 3, 65, 7)] },
    "finish-slot": CANCELED,
    "label-recess": {
      "added, not cut": [extrude({ sketch: { $feature: 6 }, distance: 1, operation: "join" })],
      "upward, into the air": [extrude({ sketch: { $feature: 6 }, distance: 1, direction: "positive", operation: "cut" })],
    },
    "finish-text": CANCELED,
    "last-corner": { "an edge of the top": [fillet([[45, 30, 25]], 2)], "cut flat, not round": [chamfer([[0, 30, 12]], 2)] },
  },
  "capstone-pipe-clamp": {
    "pipe-1": { "on the flat sheet": [sketch("XY"), circle(0, 0, 8)], "16 for the radius": [sketch("XZ"), circle(0, 0, 16)], "beside the dot": [sketch("XZ"), circle(5, 0, 8)] },
    "pipe-2": { "on the flat sheet": [sketch("XY"), circle(0, 0, 8)], "beside the dot": [sketch("XZ"), circle(0, 5, 8)] },
    components: { "the upper half left out": [parts("Body1")], "the lower half left out": [parts("Body2")], "the upper half first, so that it is the one held still": [parts("Body2", "Body1")] },
    "screw-2": {
      "in the left hole again": [screw([-16.75, 0, 10], "Right screw")],
      "from below": [screw([21.25, 0, -10], "Right screw")],
      "called Left screw again": [screw([21.25, 0, 10], "Left screw")],
    },
  },
  "capstone-cable-clip": {
    "upper-tip": { "3 on the inner back": [size("l4", 3)], "the lower tip again": [size("l2", 3)] },
    walls: { "the length of one line": [size("l4", 10)], "3 up instead of across": [between("l8.start", "l4.start", "vertical", 3)] },
  },
  "capstone-shelf-bracket": {
    support: {
      "30 typed as a number": [extrude({ sketch: { $feature: 1 }, distance: 30, direction: "symmetric", operation: "new" })],
      "to one side only": [extrude({ sketch: { $feature: 1 }, distance: "shelf_depth", operation: "new" })],
    },
    rib: {
      "away from the corner": [["solid.rib", { sketch: { $feature: 3 }, curves: ["l1"], thickness: 3, flip: true }]],
      "sideways instead of into the corner": [rib(3, "l1", { thickness: 3, depth: 10, flip: false })],
    },
    resize: { "a second parameter": [named("shelf_depth2", 36)], "typed into the block instead": [["timeline.edit", { feature: { $feature: "2" }, set: { extent: { distance: "36 mm" } } }]] },
  },
  "capstone-drawer-handle": {
    "right-height": { "24 on the outer side": [size("l6", 24)], "the left foot again": [size("l2", 24)] },
    sizes: { "24 for 34": [size("l8", 24)], "34 on the inner side": [size("l2", 34)] },
  },
  "capstone-hose-adapter": {
    "large-bevel": { "the edge of the step": [chamfer([[12, 0, -20]], 0.5)], "the edge of the hole": [chamfer([[10, 0, -40]], 0.5)], "rounded, not cut flat": [fillet([[12, 0, -40]], 0.5)] },
    thread: {
      "from the step up": [thread({ face: [8, 0, -2], from: [0, 0, -20], designation: "M16x2" })],
      "Modeled left off": [thread({ face: [8, 0, -2], from: [0, 0, 0], designation: "M16x2", modeled: false })],
      "the wall of the hole": [thread({ face: [6, 0, -2], from: [0, 0, 0], designation: "M16x2" })],
    },
  },
  "capstone-control-knob": {
    blank: { "beside the dot": [circle(5, 0, 12)], "24 for the radius": [circle(0, 0, 24)] },
    "blank-finish": CANCELED,
    body: {
      downward: [extrude({ sketch: { $feature: 1 }, distance: 16, direction: "negative", operation: "new" })],
      "half up, half down": [extrude({ sketch: { $feature: 1 }, distance: 16, direction: "symmetric", operation: "new" })],
    },
    round: { "the edge at the bottom": [fillet([[12, 0, 0]], 1)], "cut flat, not round": [chamfer([[12, 0, 16]], 1)] },
    "groove-start": { ...otherPlanes("XY"), "the top of the knob": [sketch({ face: [0, 0, 16] })] },
    "groove-circle": { "around the dot": [circle(0, 0, 1)], "inside the knob, clear of its edge": [circle(9, 0, 1)], "2 for the radius": [circle(12, 0, 2)] },
    "groove-finish": CANCELED,
    groove: { "added, not cut": [extrude({ distance: 16, operation: "join" })], "downward, away from the knob": [extrude({ distance: 16, direction: "negative", operation: "cut" })] },
    grip: {
      "half a turn": [ring("5", "Z", 12, 180)],
      "around the red line": [ring("5", "X", 12)],
      "the rounding, not the groove": [ring("3", "Z", 12)],
    },
    "bore-start": { ...otherPlanes("XY"), "the top of the knob": [sketch({ face: [0, 0, 16] })] },
    "bore-profile": { "from the arc's end to the dot": [line([2, -2.2360679775], [0, 0])], "beside the arc's ends": [line([3, -2.2360679775], [3, 2.2360679775])] },
    "bore-finish": CANCELED,
    bore: { "added, not cut": [extrude({ distance: 12, operation: "join" })], "downward, away from the knob": [extrude({ distance: 12, direction: "negative", operation: "cut" })] },
    "mark-shape": { "beside the knob": [rect(14, -0.5, 18, 0.5)], "a line": [line([6, 0], [10, 0])], "a circle": [circle(8, 0, 1)] },
    "mark-finish": CANCELED,
    indicator: {
      "added, not cut": [extrude({ distance: 0.5, operation: "join" })],
      "upward, into the air": [extrude({ distance: 0.5, direction: "positive", operation: "cut" })],
      "the whole top instead of the mark": [extrude({ distance: 0.5, direction: "negative", operation: "cut", profiles: [{ point: [-7, 0] }] })],
    },
  },
  "capstone-spool-holder": {
    base: { "from the dot": [block([0, 0, 0], 80, 60, 6)], "the minus signs left out": [block([40, 30, 0], 80, 60, 6)], "80 and 60 swapped": [block([-40, -30, 0], 60, 80, 6)] },
    upright: {
      "Z left at 0": [post([0, 0, 0], 20, 60, "join", { targets: ["Body1"] })],
      "a body of its own": [post([0, 0, 6], 20, 60, "new")],
      "at the corner of the plate": [post([-40, -30, 6], 20, 60, "join", { targets: ["Body1"] })],
    },
    pin: {
      "Z left at 6": [post([0, 0, 6], 8, 34, "join", { targets: ["Body1"] })],
      "a body of its own": [post([0, 0, 66], 8, 34, "new")],
      "cut, not joined": [post([0, 0, 66], 8, 34, "cut", { targets: ["Body1"] })],
    },
    "hub-profile": { "from the middle of the pin": [rect(0, 68, 15, 98)], "down beside the thick post": [rect(4.3, 20, 15, 50)], "a circle": [circle(10, 83, 5)], "touching the pin": [rect(4, 68, 15, 98)] },
    "hub-finish": CANCELED,
    hub: { "joined to the stand": [revolve(360, "Z", { operation: "join" })], "half a turn": [revolve(180, "Z", { operation: "new" })], "around the red line": [revolve(360, "X", { operation: "new" })] },
    components: { "the hub first, so it is held still": [parts("Body2", "Body1")], "only the stand": [parts("Body1")] },
    pivot: {
      "one that can't turn": [asBuilt("rigid", "Body1", "Body2", upright(0, 0, 68), { name: "Hub pivot" })],
      "a straight edge of the plate instead of the round one": [asBuilt("revolute", "Body1", "Body2", { point: [40, 0, 6], z: [0, 1, 0], x: [1, 0, 0] }, { name: "Hub pivot" })],
    },
    turn: { "the other way": [drive("Hub pivot", -90)], "half a turn": [drive("Hub pivot", 180)] },
    return: { "90 again": [drive("Hub pivot", 90)], "the same way once more": [drive("Hub pivot", 180)] },
  },
  "capstone-pegboard-hook": {
    plate: { "on top of the sheet": [block([-20, -5, 0], 40, 10, 4, { operation: "new" })], "from the dot": [block([0, 0, -4], 40, 10, 4, { operation: "new" })], "40 and 10 swapped": [block([-20, -5, -4], 10, 40, 4, { operation: "new" })] },
    stem: { "to the side": [line([0, 0], [40, 0])], "down instead of up": [line([0, 0], [0, -40])], "beside the dot": [line([10, 0], [10, 40])] },
    bend: {
      "to the left": [["sketch.arc.tangent", { start: "l1.end", end: [-20, 40] }]],
      "from the lower end of the line": [["sketch.arc.tangent", { start: "l1.start", end: [20, 0] }]],
      "a straight line": [line("l1.end", [20, 40])],
    },
    return: { "up instead of down": [joined("a1.end", [20, 50])], "beside the end of the curve": [joined([23, 40], [23, 30])], "from the start of the curve": [joined("a1.start", [0, 50])] },
    "route-finish": CANCELED,
    section: { "beside the dot": [["sketch.circle.center", { center: [5, 0], diameter: 4 }]], "4 for the radius": [circle(0, 0, 4)] },
    "section-finish": CANCELED,
    sweep: {
      "only the first line": [["solid.sweep", { sketch: { $feature: 3 }, path_sketch: { $feature: 2 }, path: ["l1"], operation: "join" }]],
      "the last line left out": [["solid.sweep", { sketch: { $feature: 3 }, path_sketch: { $feature: 2 }, path: ["l1", "a1"], operation: "join" }]],
      "a body of its own": [["solid.sweep", { sketch: { $feature: 3 }, path_sketch: { $feature: 2 }, path: ["l1", "a1", "l2"], operation: "new" }]],
    },
    tip: { "an edge of the plate": [fillet([[-20, -5, -2]], 1)], "where the rod meets the plate": [fillet([[2, 0, 0]], 1)], "cut flat, not round": [chamfer([[22, 0, 30]], 1)] },
    "peg-start": { ...otherPlanes("XY"), "the underside of the plate": [sketch({ face: [15, 0, -4] })] },
    "peg-circles": {
      "10 from the middle": [["sketch.circle.center", { center: [-10, 0], diameter: 5 }], ["sketch.circle.center", { center: [10, 0], diameter: 5 }]],
      "in front and behind": [["sketch.circle.center", { center: [0, -12.7], diameter: 5 }], ["sketch.circle.center", { center: [0, 12.7], diameter: 5 }]],
      "5 for the radius": [circle(-12.7, 0, 5), circle(12.7, 0, 5)],
    },
    "peg-finish": CANCELED,
    pegs: {
      upward: [extrude({ distance: 12, operation: "join" })],
      "only one of the two": [extrude({ distance: 12, direction: "negative", operation: "join", profiles: [{ point: [-12.7, 0] }] })],
      "bodies of their own": [extrude({ distance: 12, direction: "negative", operation: "new" })],
    },
  },
  "capstone-laptop-riser": {
    "outline-start": otherPlanes("XY"),
    outline: CANCELED,
    rule: { "K Factor left as it was": [rule("Riser stock", { k_factor: 0.44 })], "another name": [rule("Riser")] },
    base: { "extruded, not a flange": [extrude({ sketch: { $feature: 1 }, distance: 2 })], downward: [["sheet.flange", { sketch: { $feature: 1 }, rule: "Riser stock", flip: true }]] },
    "left-foot": { "up instead of down": [foot([0, 100, 2], { flip: false })], "the right side": [foot([280, 100, 2])], "the front": [foot([140, 0, 2])], "straight down": [foot([0, 100, 2], { angle: 90 })] },
    "right-foot": { "up instead of down": [foot([280, 100, 2], { flip: false })], "the front": [foot([140, 0, 2])], "measured from the inside": [foot([280, 100, 2], { height_from: "inner" })] },
    hem: { "the back": [hem([140, 200, 2], 10)], "folded to the other side": [hem([140, 0, 2], 10, { flip: true })] },
    vent: { "near the right end": [hole([220, 100, 2], 10)], "in the middle": [hole([140, 100, 2], 10)] },
    vents: { "from front to back": [row("6", [0, 1, 0], 7, 25)], "the other way, off the end": [row("6", [-1, 0, 0], 7, 25)] },
    unfold: { "the button beside it": [["sheet.refold", { body: "Body1" }]] },
    refold: { "Unfold once more": [["sheet.unfold", { body: "Body1" }]], "taken back with Undo instead": [undo] },
  },
  "capstone-planter": {
    sketch: otherPlanes("XZ"),
    profile: {
      "beside the upright line": [closed([10, 0], [40, 0], [60, 60], [10, 60])],
      "down instead of up": [closed([0, 0], [30, 0], [50, -60], [0, -60])],
      "30 and 50 swapped, so the top is the narrow end": [closed([0, 0], [50, 0], [30, 60], [0, 60])],
      "the third corner left out": [closed([0, 0], [30, 0], [0, 60])],
    },
    finish: CANCELED,
    revolve: { "half a turn": [revolve(180)], "around the red line": [revolve(360, "X")] },
    shell: { "open at the bottom": [shell([[0, 0, 0]], 3)], "the slanted side": [shell([[40, 0, 30]], 3)], "walls outward": [shell([[0, 0, 60]], 3, "outside")] },
    drain: { "in the middle": [hole([0, 0, 3], 4)], "behind the middle": [hole([0, 15, 3], 4)], "in the rim": [hole([48.5, 0, 60], 4)] },
    pattern: { "half a turn": [ring("4", { edge: [50, 0, 60] }, 4, 180)], "around the hole's own edge": [ring("4", { edge: [17, 0, 3] }, 4)], "around the red line": [ring("4", "X", 4)] },
    rim: { "the inner edge": [fillet([[46.8377, 0, 60]], 1)], "the edge at the bottom": [fillet([[30, 0, 0]], 1)], "cut flat, not round": [chamfer([[50, 0, 60]], 1)] },
  },
};
