// Lessons 51 to 70: right answers done another way than the demo, for tools/break-lessons.mjs, in the same shape as
// ../other-ways.mjs. Only steps that file leaves out are here. A right check accepts every one of these, and so do
// the steps after it. Some checks don't yet: LANE-NOTES.md names them, with the change that cures each.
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
const FEET = [[0, 18, 5], [400, 18, 6], [0, 258, 7], [400, 258, 8]].map(([x, y, n]) => ({ face: [x, y, -300], body: `Rect Tube 40x40x3 (${n})`, index: 0 }));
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
    "front-routes": { "drawn on the sheet turned around": [["sketch.cancel", {}], sketch("XZ"), line([0, 0], [0, 300]), line([400, 0], [400, 300]), finish] },
    "front-legs": { "Corner Type left at Mitre, with no corner to use it on": [tube(3, { corner: "mitre" })] },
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
    "gusset-1": { "the leg first, then the tube": [gusset({ face: [20, 0, -100], body: "Rect Tube 40x40x3 (5)", index: 13 }, { face: [100, 0, -20], body: "Rect Tube 40x40x3", index: 14 })] },
    "gusset-2": { "the leg first, then the tube": [gusset({ face: [380, 0, -100], body: "Rect Tube 40x40x3 (6)", index: 17 }, { face: [300, 0, -20], body: "Rect Tube 40x40x3", index: 14 })] },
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
};
