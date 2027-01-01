// Lessons 51 to 70: right answers done another way than the demo, for tools/break-lessons.mjs, in the same shape as
// ../other-ways.mjs. Only steps that file leaves out are here. A right check accepts every one of these, and so do
// the steps after it. Some checks don't yet: tools/cases/known.mjs names them, with the reason.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const TURNED = { "turned around": [sketch("XY", { flip: true })] };
const FRONT_TURNED = { "with its own axes the other way": [sketch("XZ")] };
const ONE_WAY = "Only the button ends a sketch.";
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const centered = (x, y, cornerX, cornerY) => ["sketch.rectangle.center", { center: [x, y], corner: [cornerX, cornerY] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const wide = (x, y, diameter) => ["sketch.circle.center", { center: [x, y], diameter }];
const line = (...points) => ["sketch.line", { points }];
const joined = (...points) => ["sketch.line", { points, infer: true }];
const closed = (...points) => ["sketch.line", { points, closed: true, infer: true }];
const drag = (point, to) => ["sketch.move_point", { point, to }];
const size = (id, value, type) => ["sketch.dimension", { entities: [id], ...(type && { type }), value }];
const between = (a, b, type, value) => ["sketch.dimension", { entities: [a, b], type, value }];
const finish = ["sketch.finish", {}];
const undo = ["edit.undo", {}];
const block = (center, length, width, height, more = {}) => ["solid.box", { center, length, width, height, ...more }];
const post = (base, more) => ["solid.cylinder", { base, ...more }];
const extrude = (params) => ["solid.extrude", params];
const DOWN = { origin: [0, 0, 0], dir: [0, 0, -1] };
const revolve = (axis, more = {}) => ["solid.revolve", { axis, angle: 360, ...more }];
const fillet = (edges, radius) => ["solid.fillet", { edges, radius }];
const chamfer = (edges, distance) => ["solid.chamfer", { edges, distance }];
const shell = (faces, thickness) => ["solid.shell", { faces, thickness, direction: "inside" }];
const hole = (position, diameter, more = {}) => ["solid.hole", { position, diameter, ...more }];
const rib = (place, curve, more = {}) => ["solid.rib", { sketch: { $feature: place }, curves: [curve], thickness: 1, direction: "normal", depth: 8, flip: true, ...more }];
const row = (place, count1, spacing1) => ["solid.pattern.rectangular", { features: [{ $feature: place }], dir1: [1, 0, 0], count1, spacing1 }];
const ring = (place, axis, count, angle = 360, more = {}) => ["solid.pattern.circular", { features: [{ $feature: place }], axis, count, angle, ...more }];
const raised = (offset, from) => ["construct.plane", { refs: [from], with: { offset } }];
const rule = (name) => ["sheet.manage_rules", { name, thickness: "2 mm", bend_radius: "2 mm", k_factor: "0.5", active: true }];
const wall = (edge, height) => ["sheet.flange", { body: "Body1", edges: [edge], height, angle: 90, height_from: "outer", position: "inside" }];
const foot = (edge, height) => ["sheet.flange", { body: "Body1", edges: [edge], height, angle: 70, height_from: "outer", position: "inside", flip: true }];
const hem = (edge, length) => ["sheet.hem", { body: "Body1", edges: [edge], length, gap: 2 }];
const FOLDS = "One button, and only one sheet to use it on.";
const tube = (place, more = {}) => ["frame.member", { sketch: { $feature: place }, profile: { kind: "rect_tube", width: 40, height: 40, wall: 3 }, ...more }];
const LEGS = [[4, "l1"], [4, "l2"], [7, "l1"], [7, "l2"]];
const trim = (legs, face = [100, 0, -20]) => ["frame.trim", { members: legs.map(([place, name]) => ({ feature: { $feature: place }, line: name })), to: [{ plane: { face } }], end: "start" }];
const gusset = (...supports) => ["frame.gusset", { supports, leg1: 60, leg2: 60, thickness: 4 }];
const FEET = [[0, 18, 5], [400, 18, 6], [0, 258, 7], [400, 258, 8]].map(([x, y, n]) => ({ face: [x, y, -300], body: `Rect Tube 40x40x3 (${n})`, index: "$face" }));
const caps = (faces) => ["frame.end_cap", { faces, thickness: 3 }];
const TUBES = ["Rect Tube 40x40x3", ...[2, 3, 4, 5, 6, 7, 8].map((n) => `Rect Tube 40x40x3 (${n})`)];
const CAPS = [5, 6, 7, 8].map((n) => `Rect Tube 40x40x3 (${n}) End Cap`);
const made = (bodies, material) => ["material.assign", { bodies, material }];
const parts = (...bodies) => ["component.from_bodies", { bodies }];
const upright = (x, y, z) => ({ point: [x, y, z], z: [0, 0, 1], x: [1, 0, 0] });
const asBuilt = (type, a, b, more = {}) => ["joint.as_built", { type, a, b, ...more }];
const onto = (name, gear, x, more = {}) => ["joint.create", { type: "revolute", a: { occurrence: gear, ...upright(0, 0, 4) }, b: { occurrence: "Body1", ...upright(x, 0, 5) }, name, ...more }];
const gear = (teeth) => ["gear.insert", { module: 1, teeth, face_width: 4, bore_diameter: 4 }];
const drive = (joint, value) => ["joint.drive", { joint, value }];
const balloon = (point, part, at) => ["drawing.balloon.add", { view: { $view: "Front" }, edge: { point, path: [{ $part: part }] }, at }];
const across = (arrows, ...points) => ["drawing.view.section", { parent: { $view: "Front" }, line: { kind: "full", points, arrows } }];
const overall = (view, direction) => ["drawing.dimension.add", { view: { $view: view }, kind: { overall: { body: "Body1", direction } } }];
const named = (name, expression, unit = "mm") => ["parameters.add", { name, expression, unit }];
const config = (name, values = {}) => ["config.row", { name, values }];
const column = (param) => ["config.column", { param }];
const activate = (name) => ["config.activate", { row: name }];
const TABLE = ["config.table", {}];
const screw = (at, name) => ["parts.fastener", { family: "socket_head_cap_screw", at, length: 25, name }];
const patch = (...edges) => ["surface.patch", { body: "Body1", edges }];
const thread = (params) => ["solid.thread", { modeled: true, length: 10, hand: "right", ...params }];

export const OTHER_WAYS = {
  "capstone-hinge": {
    "leaf-1-plate": {
      "placed by its middle": [block([-13.5, 0, 4.5], 23, 3, 9, { operation: "new" })],
      "drawn, then extruded": [sketch("XY"), rect(-25, -1.5, -2, 1.5), finish, extrude({ sketch: { $feature: 1 }, distance: 9, operation: "new" })],
    },
    "leaf-1-barrel": { "by its radius": [post([0, 0, 0], { radius: 4, height: 9, operation: "join", targets: ["Body1"] })], "as sums": [post([0, 0, 0], { diameter: "4+4", height: "4+5", operation: "join", targets: ["Body1"] })] },
    "leaf-1": { "by its radius": [post([0, 0, 0], { radius: 2, height: 9, operation: "cut", targets: ["Body1"] })], "in centimeters": [post([0, 0, 0], { diameter: "0.4 cm", height: "0.9 cm", operation: "cut", targets: ["Body1"] })] },
    "leaf-2-plate": { "placed by its middle": [block([13.5, 0, 15.5], 23, 3, 9, { operation: "new" })] },
    "leaf-2-barrel": { "by its radius": [post([0, 0, 11], { radius: 4, height: 9, operation: "join", targets: ["Body2"] })] },
    "leaf-2": { "by its radius": [post([0, 0, 11], { radius: 2, height: 9, operation: "cut", targets: ["Body2"] })] },
    pin: {
      "by its radius": [post([0, 0, -1], { radius: 1.8, height: 22, operation: "new" })],
      "22 as a sum": [post([0, 0, -1], { diameter: 3.6, height: "20+2", operation: "new" })],
    },
    parts: { "one after the other": [parts("Body1"), parts("Body2"), parts("Body3")] },
    components: { "the wrong one first, then taken back": [["occurrence.ground", { occurrence: "Body2", grounded: true }], undo, ["occurrence.ground", { occurrence: "Body3", grounded: true }]] },
    joint: { "the upper half first": [asBuilt("revolute", "Body2", "Body1", { at: upright(0, 0, 11) })], "at the lower post's round edge": [asBuilt("revolute", "Body1", "Body2", { at: upright(0, 0, 9) })] },
    explode: { "a wrong number first, then taken back": [["explode.create", { name: "Hinge", scale: 2 }], undo, ["explode.create", { name: "Hinge", scale: 1 }]] },
    show: { "on, off and on again": [["explode.show", { view: "Hinge" }], ["explode.show", {}], ["explode.show", { view: "Hinge" }]] },
    assemble: { "clicked back and forth": [["explode.show", {}], ["explode.show", { view: "Hinge" }], ["explode.show", {}]] },
    sheet: { "with a name": [["drawing.create", { name: "Assembly sheet", standard_views: true }]] },
    list: "There is one kind of parts list. Where it lies on the sheet is free, and no check asks.",
    "balloon-1": { "at its lower corner": [balloon([-25, 0, 0], 1, [-65, -25])] },
    "balloon-2": { "at its lower corner": [balloon([25, 0, 11], 2, [65, -25])] },
    balloons: { "at its lower end": [balloon([1.8, 0, -1], 3, [20, -50])] },
  },
  "capstone-enclosure": {
    "start-outline": TURNED,
    outline: ONE_WAY,
    stock: { "with units": [rule("Cover stock")] },
    base: { "the rule in use already, so not chosen again": [["sheet.flange", { sketch: { $feature: 1 } }]] },
    "near-wall": { "clicked near its end": [wall([12, 0, 2], 16)], "16 as a sum": [wall([30, 0, 2], "8+8")] },
    "far-wall": { "clicked near its end": [wall([48, 40, 2], 16)], "16 as a sum": [wall([30, 40, 2], "8+8")] },
    hem: { "clicked near its end": [hem([12, 0, 16], 6)], "6 as a sum": [hem([30, 0, 16], "3+3")] },
    vent: { "two millimeters off": [hole([16, 18, 2], 4)], "through everything below": [hole([14, 20, 2], 4, { through_all: true })] },
    vents: { "5 and 8 as sums": [row("6", "3+2", "4+4")] },
    unfold: FOLDS,
    refold: FOLDS,
  },
  "capstone-frame": {
    "start-top": TURNED,
    "top-route": ONE_WAY,
    "top-members": "The size, the corners and All Lines are given, and one command does it.",
    "draw-left-leg": { "too short, then dragged to its place": [line([0, 0], [0, -200]), drag("l1.end", [0, -300])] },
    "draw-right-leg": { "too short, then dragged to its place": [line([400, 0], [400, -200]), drag("l2.end", [400, -300])] },
    "front-routes": ONE_WAY,
    "front-legs": "Corner Type makes no difference here, but another one numbers the faces anew, and the next steps' commands name them.",
    "back-sheet": { "in centimeters": [raised("24 cm", "XZ")], "as a sum": [raised("120+120", "XZ")] },
    "start-back": { "on the sheet in front, moved back by 240": [sketch("XZ", { offset: 240 })] },
    "draw-back-left": { "too short, then dragged to its place": [line([0, 0], [0, -200]), drag("l1.end", [0, -300])] },
    "draw-back-right": { "too short, then dragged to its place": [line([400, 0], [400, -200]), drag("l2.end", [400, -300])] },
    "back-routes": ONE_WAY,
    "back-legs": { "Corner Type left at Mitre, with no corner to use it on": [tube(6, { corner: "mitre" })] },
    trim: {
      "to the back tube's underside": [trim(LEGS, [100, 240, -20])],
      "the back legs first": [trim(LEGS.toReversed())],
      "the front legs, then the back ones": [trim(LEGS.slice(0, 2)), trim(LEGS.slice(2))],
    },
    "gusset-1": { "the leg first, then the tube": [gusset({ face: [20, 0, -100], body: "Rect Tube 40x40x3 (5)", index: "$face" }, { face: [100, 0, -20], body: "Rect Tube 40x40x3", index: "$face" })] },
    "gusset-2": { "the leg first, then the tube": [gusset({ face: [380, 0, -100], body: "Rect Tube 40x40x3 (6)", index: "$face" }, { face: [300, 0, -20], body: "Rect Tube 40x40x3", index: "$face" })] },
    caps: { "clicked in another order": [caps(FEET.toReversed())], "one leg forgotten, and capped on its own": [caps(FEET.slice(0, 3)), caps(FEET.slice(3))] },
    steel: { "in two goes": [made(TUBES, "Steel"), made(["Gusset", "Gusset (2)", ...CAPS], "Steel")] },
  },
  "capstone-molded-case": {
    blank: { "placed by its middle": [block([30, 20, 10], 60, 40, 20)], "as sums": [["solid.box", { length: "30+30", width: "20+20", height: "10+10" }]] },
    shell: { "clicked near a corner": [shell([[5, 5, 20]], 2)], "in centimeters": [shell([[30, 20, 20]], "0.2 cm")] },
    draft: { "clicked in another order, at other spots": [["solid.draft", { faces: [[60, 10, 5], [40, 40, 12], [0, 30, 8], [12, 0, 15]], angle: 2, neutral: "XY", pull: [0, 0, 1] }]] },
    "start-guides": { "clicked at another spot": [sketch({ face: [12, 30, 2] }, { project_edges: false })], "on the flat sheet, moved up by 2": [sketch("XY", { offset: 2 })] },
    "rib-guides": { "from right to left": [line([52, 24], [8, 24])] },
    "finish-guides": ONE_WAY,
    "first-rib": { "8 as a sum": [rib(4, "l1", { depth: "4+4" })] },
    "second-rib": { "8 as a sum": [rib(4, "l2", { depth: "4+4" })] },
    boss: { "a millimeter off": [["plastic.boss", { position: [11, 9, 2], diameter: 6, height: 12, hole_diameter: 3 }]] },
    lip: { "clicked at the front of the rim": [["plastic.lip", { face: [30, 1.3, 20], width: 1, height: 2 }]] },
  },
  "capstone-surface-scoop": {
    "start-outline": TURNED,
    outline: ONE_WAY,
    walls: { "the four lines, one by one": [["surface.extrude", { sketch: { $feature: 1 }, curves: ["l1", "l2", "l3", "l4"], distance: 20 }]], "20 as a sum": [["surface.extrude", { sketch: { $feature: 1 }, distance: "10+10" }]] },
    "cap-1": { "clicked in another order, at other spots": [patch([0, 10, 0], [20, 40, 0], [60, 30, 0], [45, 0, 0])] },
    "cap-2": { "clicked in another order, at other spots": [patch([0, 10, 20], [20, 40, 20], [60, 30, 20], [45, 0, 20])] },
    stitch: { "picked in another order": [["surface.stitch", { bodies: ["Body1", "Body3", "Body2"] }]] },
    shell: { "the side first, then the top": [shell([[30, 0, 10], [30, 20, 20]], 2)], "in centimeters": [shell([[30, 20, 20], [30, 0, 10]], "0.2 cm")] },
    "start-handle": TURNED,
    "handle-outline": ONE_WAY,
    handle: { "4 as a sum": [extrude({ sketch: { $feature: 7 }, distance: "2+2", operation: "join" })], "in centimeters": [extrude({ sketch: { $feature: 7 }, distance: "0.4 cm", operation: "join" })] },
    round: { "clicked near its end": [fillet([[26, 110, 4]], 0.8)], "in centimeters": [fillet([[30, 110, 4]], "0.08 cm")] },
  },
  "capstone-gear-pair": {
    support: { "placed by its middle": [block([20, 0, -1.5], 70, 50, 3)] },
    "first-shaft": { "by its radius": [post([0, 0, 0], { radius: 1.8, height: 5, operation: "join", targets: ["Body1"] })], "5 as a sum": [post([0, 0, 0], { diameter: 3.6, height: "2+3", operation: "join", targets: ["Body1"] })] },
    shafts: { "by its radius": [post([30, 0, 0], { radius: 1.8, height: 5, operation: "join", targets: ["Body1"] })] },
    component: "There is one body to click, and one command for it.",
    large: { "the small one first, then taken back": [gear(20), undo, gear(40)] },
    "large-pivot": { "without Flip, taken back, then with it": [onto("Large pivot", "Spur Gear M1 Z40", 30), undo, onto("Large pivot", "Spur Gear M1 Z40", 30, { flip: true })] },
    small: { "the large one first, then taken back": [gear(40), undo, gear(20)] },
    "small-pivot": { "without Flip, taken back, then with it": [onto("Small pivot", "Spur Gear M1 Z20", 0), undo, onto("Small pivot", "Spur Gear M1 Z20", 0, { flip: true })] },
    link: { "5 and 10, which is the same ratio": [["joint.gear", { a: "Small pivot", b: "Large pivot", ra: 5, rb: 10 }]] },
    phase: { "in two goes": [drive("Large pivot", 9), drive("Large pivot", 4.5)] },
    drive: { "in two goes": [drive("Small pivot", 30), drive("Small pivot", 60)] },
  },
  "capstone-jar-lid": {
    "start-outline": TURNED,
    "draw-outline": { "by its diameter": [wide(0, 0, 46)], "small first, then given its size": [circle(0, 0, 10), size("c1", 46, "diameter")] },
    outline: ONE_WAY,
    blank: { "14 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "7+7", operation: "new" })], "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "1.4 cm", operation: "new" })] },
    shell: { "clicked near the edge": [shell([[10, 5, 14]], 3)], "in centimeters": [shell([[0, 0, 14]], "0.3 cm")] },
    thread: { "clicked on the other side of the wall": [thread({ face: [-20, 0, 10], from: [0, 0, 14], designation: "M40x1.5", length: 8 })] },
    rim: { "clicked at the back": [fillet([[0, 23, 14]], 0.5)], "in centimeters": [fillet([[23, 0, 14]], "0.05 cm")] },
    "start-grip": TURNED,
    "rib-guide": ONE_WAY,
    rib: { "10 as a sum": [rib(6, "l1", { depth: "5+5", flip: false })] },
    grips: { "around the lid's round edge": [ring("7", { edge: [-23, 0, 0] }, 12, 360, { join: true })] },
    material: { "steel first, then aluminum": [made(["Body1"], "Steel"), made(["Body1"], "Aluminum")] },
  },
  "capstone-phone-stand": {
    sizes: { "60 as a sum": [named("angle", "30+30", "deg")] },
    "side-sketch": FRONT_TURNED,
    profile: { "line by line": [joined([0, 0], [60, 0]), joined("l1.end", [60, 104]), joined("l2.end", "l1.start")], "smaller than shown": [closed([0, 0], [52, 0], [52, 95])] },
    slope: { "the sloping line first": [between("l3", "l1", "angle", "angle")] },
    "finish-side": ONE_WAY,
    wedge: { "the name in a formula": [extrude({ sketch: { $feature: 1 }, distance: "width/2 + width/2", operation: "new" })] },
    "ledge-sketch": TURNED,
    "finish-ledge": ONE_WAY,
    ledge: { "10 as a sum": [extrude({ sketch: { $feature: 3 }, distance: "5+5", operation: "join" })], "in centimeters": [extrude({ sketch: { $feature: 3 }, distance: "1 cm", operation: "join" })] },
    cable: {
      "placed by its middle": [block([0, "-width/2", 6], 18, 10, 14, { operation: "cut" })],
      "Y written another way": [["solid.box", { corner: [-9, "-(width + 10)/2", -1], length: 18, width: 10, height: 14, operation: "cut" }]],
    },
    columns: { "the columns first": [TABLE, column("width"), column("angle"), config("Narrow")] },
    narrow: {
      "activated first, then filled in and activated again": [["config.column", { feature: { $feature: "5" } }], activate("Narrow"), config("Narrow", { "param:width": "55 mm", "param:angle": "55 deg", "suppress:$feature:5": true }), activate("Narrow")],
      "one cell after the other, in centimeters": [["config.column", { feature: { $feature: "5" } }], config("Narrow", { "suppress:$feature:5": true }), config("Narrow", { "param:angle": "55 deg" }), config("Narrow", { "param:width": "5.5 cm" }), activate("Narrow")],
    },
    wide: { "activated first, then filled in and activated again": [TABLE, config("Wide"), activate("Wide"), config("Wide", { "param:width": "85 mm", "param:angle": "65 deg", "suppress:$feature:5": false }), activate("Wide")] },
    return: { "Wide clicked once more first": [activate("Wide"), activate("Narrow")] },
  },
  "capstone-stepped-shaft": {
    "side-sketch": FRONT_TURNED,
    profile: { "from the dot, the other way around": [line([0, 0], [0, -50], [8, -50], [8, -20], [4, -20])] },
    "finish-half": ONE_WAY,
    revolve: { "the axis pointing down": [revolve(DOWN)], "a new body": [revolve({ type: "world", axis: "Z" }, { operation: "new" })] },
    chamfers: { "the bottom first, clicked at the back": [chamfer([[0, 8, -50], [0, 4, 0]], 0.5)], "one after the other": [chamfer([[4, 0, 0]], 0.5), chamfer([[8, 0, -50]], 0.5)] },
    thread: { "clicked at another spot": [thread({ face: [0, 4, -8], from: [0, 0, 0], designation: "M8x1.25" })] },
    "keyway-start": FRONT_TURNED,
    "keyway-sketch": { "from the lower right corner": [rect(2, -45, -2, -30)], "by its center": [centered(0, -37.5, 2, -45)] },
    "finish-keyway": ONE_WAY,
    views: { "with a name": [["drawing.create", { name: "Plate drawing", standard_views: true }]] },
    section: { "seen from the other side": [across("right", [-12, -37.5], [12, -37.5])], "a little lower, with longer ends": [across("left", [-20, -40], [20, -40])] },
    dimensions: { "the thickness first": [overall("Front", "horizontal"), overall("Front", "vertical")] },
    "section-size": { "from its top to its bottom": [overall("Section of Front", "vertical")] },
  },
  "capstone-tool-holder": {
    "outline-sketch": TURNED,
    "finish-base": ONE_WAY,
    block: { "25 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "20+5", operation: "new" })], "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "2.5 cm", operation: "new" })] },
    "pocket-sketch": { "clicked at another spot": [sketch({ face: [80, 20, 25] }, { project_edges: false })], "on the flat sheet, moved up by 25": [sketch("XY", { offset: 25 })] },
    "pocket-outline": { "by its diameter": [wide(10, 15, 8)], "a millimeter off": [circle(11, 14, 4)], "small first, then given its size": [circle(10, 15, 2), size("c1", 8, "diameter")] },
    "finish-pocket": ONE_WAY,
    pocket: { "in centimeters": [extrude({ sketch: { $feature: 3 }, distance: "2 cm", direction: "negative", operation: "cut" })], "the circle clicked": [extrude({ sketch: { $feature: 3 }, profiles: [{ point: [10, 15] }], distance: 20, direction: "negative", operation: "cut" })] },
    "slot-sketch": { "clicked at another spot": [sketch({ face: [20, 26, 25] }, { project_edges: false })], "on the flat sheet, moved up by 25": [sketch("XY", { offset: 25 })] },
    "slot-outline": { "from right to left": [["sketch.slot.center_to_center", { p0: [65, 5], p1: [25, 5], width: 4 }]], "a little to the right": [["sketch.slot.center_to_center", { p0: [27, 5], p1: [68, 5], width: 4 }]] },
    "finish-slot": ONE_WAY,
    "label-recess": { "in centimeters": [extrude({ sketch: { $feature: 6 }, distance: "0.1 cm", direction: "negative", operation: "cut" })] },
    text: { "a little to the left": [["sketch.text", { text: "KEYS", at: [22, 9], height: 6 }]] },
    "finish-text": ONE_WAY,
    raise: { "in centimeters": [extrude({ sketch: { $feature: 8 }, distance: "0.1 cm", operation: "join" })] },
    round: { "clicked in another order, near their ends": [fillet([[90, 30, 20], [0, 0, 3], [90, 0, 4]], 2)] },
    "last-corner": { "clicked near its end": [fillet([[0, 30, 3]], 2)], "in centimeters": [fillet([[0, 30, 12]], "0.2 cm")] },
  },
  "capstone-pipe-clamp": {
    "pipe-1": { "by its diameter": [["sketch.create", { plane: "XZ" }], ["sketch.circle.center", { center: [0, 0], diameter: 16 }]] },
    "passage-1": { "20 as a sum": [["sketch.finish", {}], ["solid.extrude", { distance: "10+10", direction: "symmetric", operation: "cut" }]] },
    "block-2": { "placed by its middle": [block([0, 0, 5.25], 50, 20, 9.5, { operation: "new" })] },
    "pipe-2": { "by its diameter": [["sketch.create", { plane: "XZ" }], ["sketch.circle.center", { center: [0, 0], diameter: 16 }]] },
    "passage-2": { "only the upper half picked": [["sketch.finish", {}], ["solid.extrude", { distance: 20, direction: "symmetric", operation: "cut", targets: ["Body2"] }]] },
    holes: { "clicked a tenth of a millimeter off": [["solid.hole", { position: [19, 0.1, 10], clearance: "M4", fit: "normal", targets: ["Body1", "Body2"] }]] },
    components: { "one after the other": [parts("Body1"), parts("Body2")] },
    joint: { "the upper half first": [asBuilt("rigid", "Body2", "Body1")] },
    "screw-1": { "the hole's edge clicked on its other side": [screw([-21.25, 0, 10], "Left screw")] },
    "screw-2": { "the hole's edge clicked on its other side": [screw([16.75, 0, 10], "Right screw")] },
  },
  "capstone-cable-clip": {
    "side-sketch": FRONT_TURNED,
    outline: { "in two goes": [joined([3, 3], [3, 13], [20, 13]), joined([20, 13], [20, 16], [0, 16], [0, 0])] },
    "bottom-length": { "in centimeters": [size("l1", "3.2 cm")], "between its two ends": [between("l1.start", "l1.end", "horizontal", 32)] },
    "top-length": { "in centimeters": [size("l7", "2 cm")], "between its two ends": [between("l7.start", "l7.end", "horizontal", 20)] },
    outside: { "as a sum": [size("l8", "10+6")], "between its two ends": [between("l8.start", "l8.end", "vertical", 16)] },
    "lower-tip": { "as a sum": [size("l2", "1+2")], "between its two ends": [between("l2.start", "l2.end", "vertical", 3)] },
    "upper-tip": { "as a sum": [size("l6", "1+2")], "between its two ends": [between("l6.start", "l6.end", "vertical", 3)] },
    walls: { "the two lines picked": [between("l8", "l4", "distance", 3)], "the inner line first": [between("l4", "l8", "distance", 3)] },
    "finish-side": ONE_WAY,
    "round-lower": { "clicked near its end": [fillet([[3, 6, 3]], 2)], "in centimeters": [fillet([[3, 0, 3]], "0.2 cm")] },
    round: { "clicked near its end": [fillet([[3, -6, 13]], 2)], "in centimeters": [fillet([[3, 0, 13]], "0.2 cm")] },
  },
  "capstone-shelf-bracket": {
    depth: { "30 as a sum": [named("shelf_depth", "15+15")], "in centimeters": [named("shelf_depth", "3 cm")] },
    "side-sketch": FRONT_TURNED,
    outline: { "in two goes": [line([14, 4], [14, 40]), line([14, 40], [10, 40], [10, 0])] },
    "finish-side": ONE_WAY,
    support: { "the name in a formula": [extrude({ sketch: { $feature: 1 }, distance: "shelf_depth/2 + shelf_depth/2", direction: "symmetric", operation: "new" })] },
    "brace-sketch": FRONT_TURNED,
    diagonal: { "a little smaller": [line([14, 21], [31, 4])] },
    "finish-brace": ONE_WAY,
    rib: { "3 as a sum": [["solid.rib", { sketch: { $feature: 3 }, curves: ["l1"], thickness: "1+2" }]] },
    "hole-2": { "two millimeters off": [hole([40, 9, 4], 4)] },
    mirror: "Only the sheet at the side puts the second one where it belongs, and one command does it.",
  },
  "capstone-drawer-handle": {
    "side-sketch": FRONT_TURNED,
    outline: { "in two goes": [joined([86, 24], [86, 0], [96, 0]), joined([96, 0], [96, 34], [0, 34], [0, 0])] },
    "right-width": { "as a sum": [size("l5", "5+5")], "between its two ends": [between("l5.start", "l5.end", "horizontal", 10)] },
    "left-height": { "as a sum": [size("l2", "20+4")], "between its two ends": [between("l2.start", "l2.end", "vertical", 24)] },
    "right-height": { "as a sum": [size("l4", "20+4")], "between its two ends": [between("l4.start", "l4.end", "vertical", 24)] },
    "top-length": { "in centimeters": [size("l7", "9.6 cm")], "between the two outer sides": [between("l8", "l6", "distance", 96)] },
    sizes: { "in centimeters": [size("l8", "3.4 cm")], "on the far right side": [size("l6", 34)] },
    "finish-side": ONE_WAY,
    extrude: { "12 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "6+6", direction: "symmetric", operation: "new" })] },
    "right-tap": {
      "one millimeter off": [["solid.hole", { position: [90.5, 1, 0], thread: "M4", depth: 12, tip_angle: "118 deg" }]],
      "with a flat end": [["solid.hole", { position: [91, 0, 0], thread: "M4", depth: 12 }]],
    },
  },
  "capstone-hose-adapter": {
    sketch: FRONT_TURNED,
    outline: { "from the dot, the other way around": [line([0, 0], [0, -40], [12, -40], [12, -20], [8, -20])] },
    finish: ONE_WAY,
    revolve: { "the axis pointing down": [revolve(DOWN)], "a new body": [revolve({ type: "world", axis: "Z" }, { operation: "new" })] },
    "large-bevel": { "clicked on the other side": [chamfer([[-12, 0, -40]], 0.5)], "in centimeters": [chamfer([[12, 0, -40]], "0.05 cm")] },
    thread: { "clicked at another spot": [thread({ face: [0, 8, -8], from: [0, 0, 0], designation: "M16x2" })] },
  },
  "capstone-control-knob": {
    "blank-start": TURNED,
    blank: { "by its diameter": [wide(0, 0, 24)], "small first, then given its size": [circle(0, 0, 5), size("c1", 24, "diameter")] },
    "blank-finish": ONE_WAY,
    body: { "16 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "8+8", operation: "new" })], "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "1.6 cm", operation: "new" })] },
    round: { "clicked at the back": [fillet([[0, 12, 16]], 1)], "in centimeters": [fillet([[12, 0, 16]], "0.1 cm")] },
    "groove-start": TURNED,
    "groove-circle": { "by its diameter": [wide(12, 0, 2)], "a tenth of a millimeter off": [circle(12.1, 0.1, 1)] },
    "groove-finish": ONE_WAY,
    groove: { "in centimeters": [extrude({ distance: "1.6 cm", operation: "cut" })], "the circle clicked outside the knob": [extrude({ distance: 16, operation: "cut", profiles: [{ point: [12.5, 0] }] })] },
    grip: { "around the round edge at the bottom": [ring("5", { edge: [-12, 0, 0] }, 12)], "the other way around": [ring("5", "Z", 12, -360)] },
    "bore-start": TURNED,
    "bore-arc": { "from its upper end down": [["sketch.arc.three_point", { start: [2, 2.2360679775], end: [2, -2.2360679775], through: [-3, 0] }]] },
    "bore-profile": { "from its lower end up": [line([2, -2.2360679775], [2, 2.2360679775])] },
    "bore-finish": ONE_WAY,
    bore: { "12 as a sum": [extrude({ distance: "6+6", operation: "cut" })], "in centimeters": [extrude({ distance: "1.2 cm", operation: "cut" })] },
    "mark-start": { "clicked at another spot": [sketch({ face: [-7, 3, 16] })], "on the flat sheet, moved up by 16": [sketch("XY", { offset: 16 })] },
    "mark-shape": { "from its far corner": [rect(10, 0.5, 6, -0.5)], "a little shorter": [rect(6.5, -0.4, 9.5, 0.6)] },
    "mark-finish": ONE_WAY,
    indicator: { "in centimeters": [extrude({ distance: "0.05 cm", direction: "negative", operation: "cut" })], "the mark clicked": [extrude({ distance: 0.5, direction: "negative", operation: "cut", profiles: [{ point: [8, 0] }] })] },
  },
  "capstone-spool-holder": {
    base: { "placed by its middle": [block([0, 0, 3], 80, 60, 6)] },
    upright: { "by its radius": [post([0, 0, 6], { radius: 10, height: 60, operation: "join", targets: ["Body1"] })], "60 as a sum": [post([0, 0, 6], { diameter: 20, height: "30+30", operation: "join", targets: ["Body1"] })] },
    pin: { "by its radius": [post([0, 0, 66], { radius: 4, height: 34, operation: "join", targets: ["Body1"] })] },
    "hub-start": FRONT_TURNED,
    "hub-profile": { "from its far corner": [rect(15, 98, 4.3, 68)], "with a thinner gap": [rect(4.3, 68, 15, 98)], "a little farther out and higher": [rect(4.5, 68.2, 15.2, 98.2)], "half a millimeter lower": [rect(5, 67.5, 15, 97.5)] },
    "hub-finish": ONE_WAY,
    hub: { "the axis pointing down": [revolve(DOWN, { operation: "new" })] },
    components: { "one after the other": [parts("Body1"), parts("Body2")] },
    pivot: { "at the hub's upper edge": [asBuilt("revolute", "Body1", "Body2", { at: upright(0, 0, 98), name: "Hub pivot" })] },
    turn: { "in two goes": [drive("Hub pivot", 45), drive("Hub pivot", 90)] },
    return: { "in two goes": [drive("Hub pivot", 45), drive("Hub pivot", 0)] },
  },
  "capstone-pegboard-hook": {
    plate: { "placed by its middle": [block([0, 0, -2], 40, 10, 4, { operation: "new" })] },
    "route-start": FRONT_TURNED,
    stem: { "too short, then dragged up": [line([0, 0], [0, 30]), drag("l1.end", [0, 40])] },
    bend: { "as an arc through three points": [["sketch.arc.three_point", { start: "l1.end", end: [20, 40], through: [10, 50] }]] },
    return: { "clicked by the numbers": [joined([20, 40], [20, 30])] },
    "route-finish": ONE_WAY,
    "section-start": TURNED,
    section: { "by its radius": [circle(0, 0, 2)], "small first, then given its size": [circle(0, 0, 1), size("c1", 4, "diameter")] },
    "section-finish": ONE_WAY,
    sweep: "One circle, one way for it to follow, and Sweep is the command that takes both.",
    tip: { "clicked on its other side": [fillet([[18, 0, 30]], 1)], "in centimeters": [fillet([[22, 0, 30]], "0.1 cm")] },
    "peg-start": TURNED,
    "peg-circles": { "the right one first": [wide(12.7, 0, 5), wide(-12.7, 0, 5)], "the second a little below the line": [circle(-12.7, 0, 2.5), circle(12.7, -0.6, 2.5)] },
    "peg-finish": ONE_WAY,
    pegs: { "in centimeters": [extrude({ distance: "1.2 cm", direction: "negative", operation: "join" })], "both circles clicked": [extrude({ distance: 12, direction: "negative", operation: "join", profiles: [{ point: [12.7, 0] }, { point: [-12.7, 0] }] })] },
  },
  "capstone-laptop-riser": {
    "outline-start": TURNED,
    outline: ONE_WAY,
    rule: { "with units": [rule("Riser stock")] },
    base: { "the rule in use already, so not chosen again": [["sheet.flange", { sketch: { $feature: 1 } }]] },
    "left-foot": { "clicked nearer the front": [foot([0, 60, 2], 45)], "45 as a sum": [foot([0, 100, 2], "40+5")] },
    "right-foot": { "clicked nearer the front": [foot([280, 60, 2], 45)], "45 as a sum": [foot([280, 100, 2], "40+5")] },
    hem: { "clicked nearer the left end": [hem([80, 0, 2], 10)], "10 as a sum": [hem([140, 0, 2], "5+5")] },
    vent: { "a few millimeters off": [hole([56, 96, 2], 10)], "through everything below": [hole([60, 100, 2], 10, { through_all: true })] },
    vents: { "7 and 25 as sums": [row("6", "3+4", "20+5")] },
    unfold: FOLDS,
    refold: FOLDS,
  },
  "capstone-planter": {
    sketch: FRONT_TURNED,
    profile: { "the other way around": [closed([0, 0], [0, 60], [50, 60], [30, 0])], "on the other side of the upright line": [closed([0, 0], [-30, 0], [-50, 60], [0, 60])] },
    finish: ONE_WAY,
    revolve: { "the axis pointing down": [revolve(DOWN)] },
    shell: { "clicked near the edge": [shell([[20, 10, 60]], 3)], "in centimeters": [shell([[0, 0, 60]], "0.3 cm")] },
    drain: { "two millimeters off": [hole([17, 1, 3], 4)], "all the way down": [hole([15, 0, 3], 4, { through_all: true })] },
    pattern: { "around the upright line": [ring("4", "Z", 4)], "the other way around": [ring("4", "Z", 4, -360)] },
    rim: { "clicked at the back": [fillet([[0, 50, 60]], 1)], "in centimeters": [fillet([[50, 0, 60]], "0.1 cm")] },
  },
};
