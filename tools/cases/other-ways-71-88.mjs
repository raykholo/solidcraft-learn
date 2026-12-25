// Right answers done another way than the demo, for the checked steps of lessons 71 to 88 that
// tools/other-ways.mjs doesn't have: every one must be accepted, and so must the rest of the lesson built on it.
// Same shape as there: lesson id, step id, then label and commands, or a text saying why there is no other way.
// A case the check still refuses stands in tools/cases/known.mjs with the reason.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const centered = (x, y, cornerX, cornerY) => ["sketch.rectangle.center", { center: [x, y], corner: [cornerX, cornerY] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const slot = (x0, y0, x1, y1, width) => ["sketch.slot.center_to_center", { p0: [x0, y0], p1: [x1, y1], width }];
const path = (...points) => ["sketch.line", { points, infer: true }];
const shape = (...points) => ["sketch.line", { points, closed: true, infer: true }];
const size = (id, value) => ["sketch.dimension", { entities: [id], value }];
const sized = (type, id, value) => ["sketch.dimension", { entities: [id], type, value }];
const between = (a, b, type, value) => ["sketch.dimension", { entities: [a, b], type, value }];
const undo = ["edit.undo", {}];
const finish = ["sketch.finish", {}];
const extrude = (params) => ["solid.extrude", params];
const from = (feature, distance, more = {}) => extrude({ sketch: { $feature: feature }, distance, ...more });
const at = (x, y) => ({ profiles: [{ point: [x, y] }] });
const cut = { operation: "cut" };
const join = { operation: "join" };
const fresh = { operation: "new" };
const down = { direction: "negative" };
const both = { direction: "symmetric" };
const DOWNWARD = { origin: [0, 0, 0], dir: [0, 0, -1] };
const revolve = (axis, more = {}) => ["solid.revolve", { axis, angle: 360, operation: "new", ...more }];
const shell = (faces, thickness) => ["solid.shell", { faces, thickness, direction: "inside" }];
const fillet = (edges, radius) => ["solid.fillet", { edges, radius }];
const inTurn = (edges, radius) => edges.map((edge) => fillet([edge], radius));
const hole = (position, more = {}) => ["solid.hole", { position, ...more }];
const sunk = (diameter, cs_diameter) => ({ diameter, type: "countersink", cs_diameter, cs_angle: 90 });
const row = (feature, dir1, count1, spacing1, more = {}) => ["solid.pattern.rectangular", { features: [{ $feature: feature }], dir1, count1, spacing1, ...more }];
const ring = (feature, axis, count, more = {}) => ["solid.pattern.circular", { features: [{ $feature: feature }], axis, count, angle: 360, ...more }];
const offsetPlane = (offset) => ["construct.plane", { refs: ["XY"], with: { offset } }];
const turnedFront = { "with its own axes the other way": [sketch("XZ")] };
const turned = (plane) => ({ "turned around": [sketch(plane, { flip: true })] });
const ONE_WAY = "Only the button ends a sketch.";

export const OTHER_WAYS = {
  "capstone-bookend": {
    "outline-start": turnedFront,
    outline: { "in two goes": [path("l3.end", [5, 80]), path("l4.end", [0, 80], "l1.start")] },
    reach: { "as a sum": [size("l1", "30+30")], "from end to end": [between("l1.start", "l1.end", "horizontal", 60)] },
    height: { "as a sum": [size("l6", "40+40")], "from end to end": [between("l1.start", "l6.start", "vertical", 80)] },
    "foot-thickness": { "between the bottom and the top of the foot": [between("l1", "l3", "distance", 5)] },
    thickness: { "between the two tall lines": [between("l4", "l6", "distance", 5)] },
    "outline-finish": ONE_WAY,
    width: { "80 as a sum": [from(1, "40+40", { ...both, ...fresh })], "clicked inside the foot": [from(1, 80, { ...both, ...fresh, ...at(30, 2) })] },
    "brace-start": turnedFront,
    triangle: { "from the top down": [shape([5, 55], [5, 5], [40, 5])], "a little into the L": [shape([3, 3], [40, 3], [3, 55])] },
    "brace-finish": ONE_WAY,
    brace: { "clicked inside the triangle": [extrude({ distance: 4, ...both, ...join, ...at(10, 10) })], "4 as a sum": [extrude({ distance: "2+2", ...both, ...join })] },
    round: {
      "the lower one first, clicked off their middles": [fillet([[60, 30, 0], [0, 30, 80]], 1)],
      "one after the other": inTurn([[0, 0, 80], [60, 0, 0]], 1),
    },
    "first-hole": { "a few millimeters off": [hole([42, -22, 5], sunk(4, 8))] },
    "second-hole": { "a few millimeters off": [hole([48, 22, 5], sunk(4, 8))] },
  },
  "capstone-desk-tray": {
    "outline-start": turned("XY"),
    outline: { "from the far corner": [rect(120, 80, 0, 0)], "by its center": [centered(60, 40, 120, 80)] },
    "outline-finish": ONE_WAY,
    block: { "30 as a sum": [from(1, "15+15", fresh)], "clicked inside the rectangle": [from(1, 30, { ...fresh, ...at(20, 20) })] },
    shell: { "clicked near a corner": [shell([[10, 10, 30]], 3)], "3 as a sum": [shell([[60, 40, 30]], "1+2")] },
    "divider-start": turned("XY"),
    "divider-first": { "from the far corner": [rect(43, 80, 40, 0)], "a little to the left": [rect(38, 0, 41, 80)] },
    "divider-outlines": { "from the far corner": [rect(83, 80, 80, 0)], "a little to the right": [rect(82, 0, 85, 80)] },
    "divider-finish": ONE_WAY,
    dividers: { "both strips clicked, the right one first": [from(4, 22, { ...join, profiles: [{ point: [81, 40] }, { point: [41, 40] }] })] },
    "notch-start": { "the wall itself, clicked": [sketch({ face: [60, 0, 15] }, { project_edges: false })], ...turnedFront },
    "notch-outline": { "farther along the same edge": [circle(60, 30, 8)] },
    "notch-finish": ONE_WAY,
    notch: { "clicked inside the lower half": [from(6, 4, { ...cut, ...down, ...at(20, 26) })], "4 as a sum": [from(6, "2+2", { ...cut, ...down })] },
    "inside-rounds": {
      "the near one first, clicked at other heights": [fillet([[117, 3, 8], [3, 77, 20]], 2)],
      "one after the other": inTurn([[3, 77, 15], [117, 3, 15]], 2),
    },
  },
  "capstone-soap-dish": {
    "outline-start": turned("XY"),
    outline: { "from the far corner": [rect(110, 75, 0, 0)], "by its center": [centered(55, 37.5, 110, 75)] },
    "outline-finish": ONE_WAY,
    blank: { "18 as a sum": [from(1, "9+9", fresh)] },
    // Two fillets would move every later place in History by one, and the demos of cut and drains name places.
    corners: { "in another order, clicked lower": [fillet([[0, 75, 4], [110, 75, 4], [110, 0, 4], [0, 0, 4]], 8)] },
    shell: { "clicked near a corner": [shell([[15, 15, 18]], 3)] },
    "slot-start": turned("XY"),
    slot: { "from the back to the front": [slot(20, 53, 20, 22, 4)] },
    "slot-finish": ONE_WAY,
    cut: { "3 as a sum": [from(5, "1+2", cut)] },
    drains: { "5 and 17 as sums": [row("6", [110, 0, 0], "2+3", "10+7")] },
    rim: {
      "the inner one first, clicked at the right end": [fillet([[107, 37, 18], [110, 37, 18]], 0.75)],
      "one after the other": inTurn([[55, 0, 18], [55, 3, 18]], 0.75),
    },
    base: { "clicked at the back": [fillet([[55, 75, 0]], 0.75)] },
  },
  "capstone-door-wedge": {
    outline: { "in two goes": [path([0, 0], [80, 0], [80, 18]), path("l2.end", [0, 2], "l1.start")] },
    "size-length": { "as a sum": [size("l1", "40+40")], "from end to end": [between("l1.start", "l1.end", "horizontal", 80)] },
    "size-back": { "as a sum": [size("l2", "9+9")], "from end to end": [between("l2.start", "l2.end", "vertical", 18)] },
    size: { "as a sum": [size("l4", "1+1")], "from end to end": [between("l4.end", "l4.start", "vertical", 2)] },
    width: { "Extrude at once, which finishes the sketch": [from(1, 30, { ...both, ...fresh })], "30 as a sum": [finish, from(1, "15+15", { ...both, ...fresh })] },
    "bar-sheet": turnedFront,
    ridge: { "clicked inside the square": [finish, from(3, 26, { ...both, ...join, ...at(25, 7) })] },
    repeat: { "4 and 10 as sums": [row("4", [5, 0, 1], "2+2", "5+5")] },
    hang: {
      "a few millimeters off": [hole([67, -15, 7], { direction: [0, 1, 0], diameter: 5 })],
      "from the other side": [hole([70, 15, 8], { direction: [0, -1, 0], diameter: 5 })],
    },
    nose: {
      "the lower one first, clicked off the middle": [["solid.chamfer", { edges: [[0, 8, 0], [0, 8, 2]], distance: 0.3 }]],
      "one after the other": [["solid.chamfer", { edges: [[0, 0, 2]], distance: 0.3 }], ["solid.chamfer", { edges: [[0, 0, 0]], distance: 0.3 }]],
    },
  },
  "capstone-cookie-cutter": {
    "star-sheet": turned("XY"),
    size: { "the right tip first": [between("l6.end", "l2.end", "horizontal", 60)] },
    offset: { "another line clicked": [["sketch.offset", { curves: ["l5"], distance: 1, side: [40, -40] }]] },
    "finish-wall": ONE_WAY,
    wall: { "the band clicked": [from(1, 20, { ...fresh, ...at(-4.47, 19.17) })] },
    "rim-sheet": { "18 above the flat sheet, without the new one": [sketch("XY", { offset: 18 })] },
    // Not from the bottom up: flange-outline picks l1 and a side, and l1 has to stay the line at the top.
    "rim-left": {
      "in two goes": [["sketch.line", { points: [[0, 30], [-8, 8], [-30, 0]] }], ["sketch.line", { points: ["l2.end", [-8, -8], [0, -30]] }]],
      // The app catches the last line at a right angle to an earlier one, which wins over its 1 mm grid.
      "the last corner caught a little too high": [["sketch.line", { points: [[0, 30], [-8, 8], [-30, 0], [-8, -8], [-0.07, -29.8]] }]],
      "the last corner caught a little too low": [["sketch.line", { points: [[0, 30], [-8, 8], [-30, 0], [-8, -8], [0.02, -30.05]] }]] },
    "flange-outline": { "another line clicked": [["sketch.offset", { curves: ["l5"], distance: 4, side: [40, -40] }]] },
    "finish-flange": ONE_WAY,
    flange: { "the band clicked": [from(4, 2, { ...join, ...at(-5.88, 19.68) })] },
    round: { "the same edge on the right side": [fillet([[7.759173693953748, 20.366972252346816, 20]], 0.5)] },
  },
  "capstone-hook-rail": {
    "plate-sheet": turned("XY"),
    plate: { "6 as a sum": [from(1, "3+3", fresh)], "clicked inside the rectangle": [from(1, 6, { ...fresh, ...at(20, 10) })] },
    "mount-1": { "two millimeters off": [hole([14, 15, 6], sunk(4.5, 9))] },
    "mount-2": { "two millimeters off": [hole([206, 17, 6], sunk(4.5, 9))] },
    "hook-sheet": turned("YZ"),
    "finish-hook": ONE_WAY,
    hook: { "clicked inside the hook": [from(5, 8, { ...join, start_offset: 30, ...at(20, 9) })], "8 as a sum": [from(5, "4+4", { ...join, start_offset: 30 })] },
    repeat: { "3 and 70 as sums": [row("6", [220, 0, 0], "1+2", "35+35", { join: true })] },
    roots: {
      "from the right to the left, clicked off their middles": [fillet([[172, 12, 6], [102, 12, 6], [32, 12, 6]], 2)],
      "one after the other": inTurn([[34, 12, 6], [104, 12, 6], [174, 12, 6]], 2),
    },
  },
  "capstone-key-holder": {
    "plate-sheet": turned("XY"),
    corners: {
      "the top ones first": [["sketch.fillet", { a: "l3", b: "l2", radius: 6 }], ["sketch.fillet", { a: "l4", b: "l3", radius: 6 }], ["sketch.fillet", { a: "l1", b: "l4", radius: 6 }], ["sketch.fillet", { a: "l2", b: "l1", radius: 6 }]],
      "drawn again as a rounded rectangle": [undo, ["sketch.rectangle.rounded", { p0: [0, 0], p1: [180, 70], radius: 6 }]],
    },
    plate: { "Extrude at once, which finishes the sketch": [from(1, 6, fresh)], "6 as a sum": [finish, from(1, "3+3", fresh)] },
    "mount-1": { "two millimeters off": [hole([16, 38, 6], sunk(4.5, 9))] },
    "mount-2": { "two millimeters off": [hole([164, 42, 6], sunk(4.5, 9))] },
    "peg-sheet": { "clicked at another spot": [sketch({ face: [90, 50, 6] })] },
    circle: { "8 across typed as 4 for the radius": [circle(30, 25, 4)] },
    peg: { "Extrude at once, which finishes the sketch": [from(5, 18, join)], "18 as a sum": [finish, from(5, "9+9", join)] },
    repeat: { "4 and 40 as sums": [row("6", [180, 0, 0], "2+2", "20+20", { join: true })] },
    "shelf-sheet": { "clicked at another spot": [sketch({ face: [90, 50, 6] })] },
    shelf: { "Extrude at once, which finishes the sketch": [from(8, 28, join)], "28 as a sum": [finish, from(8, "14+14", join)] },
    roots: {
      "from the right to the left, clicked on their other side": [fillet([[146, 25, 6], [106, 25, 6], [66, 25, 6], [26, 25, 6]], 1.5)],
      "one after the other": inTurn([[34, 25, 6], [74, 25, 6], [114, 25, 6], [154, 25, 6]], 1.5),
    },
  },
  "capstone-pen-cup": {
    finish: ONE_WAY,
    revolve: { "the axis pointing down": [revolve(DOWNWARD, { sketch: { $feature: 1 } })] },
    shell: { "clicked near the edge": [shell([[20, 0, 90]], 3)], "3 as a sum": [shell([[0, 0, 90]], "1+2")] },
    hole: { "in the wall at the front": [hole([0, -30, 60], { diameter: 6, depth: 5 })], "a little lower": [hole([30, 0, 55], { diameter: 6, depth: 5 })] },
    pattern: { "around the upright line": [ring("4", "Z", 8)], "around the round edge at the bottom": [ring("4", { edge: [30, 0, 0] }, 8)] },
    rim: { "clicked at the back": [fillet([[0, 30, 90]], 1)] },
  },
  "capstone-coaster": {
    "disk-sheet": turned("XY"),
    dimension: { "by its radius": [sized("radius", "c1", 50)], "in centimeters": [sized("diameter", "c1", "10 cm")] },
    disk: { "Extrude at once, which finishes the sketch": [from(1, 5, fresh)], "5 as a sum": [finish, from(1, "2+3", fresh)] },
    "seat-sheet": { "clicked at another spot": [sketch({ face: [20, 10, 5] }, { project_edges: false })], "5 above the flat sheet": [sketch("XY", { offset: 5 })] },
    seat: { "by its radius": [sized("radius", "c1", 35)], "in centimeters": [sized("diameter", "c1", "7 cm")] },
    pocket: { "Extrude at once, which finishes the sketch": [from(3, 1, { ...cut, ...down })], "1 as a sum": [finish, from(3, "0.5+0.5", { ...cut, ...down })] },
    "slot-sheet": { "clicked at the left": [sketch({ face: [-42, 0, 5] }, { project_edges: false })], "5 above the flat sheet": [sketch("XY", { offset: 5 })] },
    slot: { "from the back to the front": [slot(42, 3, 42, -3, 3)] },
    grip: { "Extrude at once, which finishes the sketch": [from(5, 1, { ...cut, ...down })] },
    ring: { "around the upright line": [ring("6", "Z", 12)], "around the outer edge": [ring("6", { edge: [50, 0, 5] }, 12)] },
    round: { "clicked at the back": [fillet([[0, 50, 5]], 1)] },
  },
  "capstone-curtain-bracket": {
    "plate-sheet": turned("XY"),
    plate: { "Extrude at once, which finishes the sketch": [from(1, 6, fresh)], "6 as a sum": [finish, from(1, "3+3", fresh)] },
    "lower-screw": { "two millimeters off": [hole([16, 12, 6], sunk(4.5, 9))] },
    "upper-screw": { "two millimeters off": [hole([14, 48, 6], sunk(4.5, 9))] },
    "arm-sheet": turned("YZ"),
    "finish-arm": ONE_WAY,
    arm: { "clicked inside the rectangle": [from(5, 12, { ...join, start_offset: 9, ...at(30, 30) })], "12 as a sum": [from(5, "6+6", { ...join, start_offset: 9 })] },
    "cradle-sheet": turnedFront,
    "cradle-outline": { "from where the U began, the other way around": [path([0, 49], [0, 73], [4, 73], [4, 53], [26, 53])] },
    "finish-cradle": ONE_WAY,
    cradle: { "clicked inside the U's left wall": [from(7, 16, { ...join, ...down, start_offset: -22, ...at(2, 60) })] },
    roots: {
      "the right one first, clicked off their middles": [fillet([[21, 28, 6], [9, 32, 6]], 2)],
      "one after the other": inTurn([[9, 30, 6], [21, 30, 6]], 2),
    },
  },
  "capstone-plant-label": {
    "label-sheet": turned("XY"),
    "top-width": { "as a sum": [size("l3", "20+20")], "from end to end": [between("l3.end", "l3.start", "horizontal", 40)] },
    dimensions: { "as a sum": [size("l2", "50+50")], "from end to end": [between("l2.start", "l2.end", "vertical", 100)] },
    blank: { "Extrude at once, which finishes the sketch": [from(1, 3, fresh)], "3 as a sum": [finish, from(1, "1+2", fresh)] },
    "panel-sheet": { "clicked at another spot": [sketch({ face: [0, 30, 3] }, { project_edges: false })], "3 above the flat sheet": [sketch("XY", { offset: 3 })] },
    recess: { "Extrude at once, which finishes the sketch": [from(3, 0.5, { ...cut, ...down })] },
    "tie-sheet": { "clicked at another spot": [sketch({ face: [10, 115, 3] }, { project_edges: false })], "3 above the flat sheet": [sketch("XY", { offset: 3 })] },
    "tie-size": { "by its radius": [sized("radius", "c1", 2)] },
    "tie-cut": { "3 deep, the whole thickness": [finish, from(5, 3, { ...cut, ...down })], "Extrude at once, which finishes the sketch": [extrude({ sketch: { $feature: 5 }, through_all: true, ...cut, ...down })] },
    corners: {
      "the right one first": [fillet([[20, 120, 1], [-20, 120, 1]], 3)],
      "one after the other": inTurn([[-20, 120, 1.5], [20, 120, 1.5]], 3),
    },
  },
  "capstone-bottle-cap": {
    start: turnedFront,
    finish: ONE_WAY,
    blank: { "the axis pointing down": [revolve(DOWNWARD, { sketch: { $feature: 1 } })] },
    shell: { "clicked near the edge": [shell([[10, 0, 0]], 2)], "2 as a sum": [shell([[0, 0, 0]], "1+1")] },
    thread: { "the wall clicked at the back": [["solid.thread", { face: [0, 14, 5], from: [0, 0, 0], designation: "M30", modeled: true, length: 10, hand: "right" }]] },
    "ridge-start": turned("XY"),
    "ridge-finish": ONE_WAY,
    ridge: { "16 as a sum": [from(5, "8+8", { ...join, start_offset: 4 })], "clicked inside the box": [from(5, 16, { ...join, start_offset: 4, ...at(16.5, 0) })] },
    grips: { "around the round edge at the top": [ring("6", { edge: [16, 0, 24] }, 16, { join: true })] },
    "top-round": { "clicked at the back": [fillet([[0, 16, 24]], 1)] },
  },
  "capstone-headphone-hanger": {
    start: turnedFront,
    stem: { "a hair off, which the pointer straightens": [path([0, 0], [0.3, -50])] },
    "outer-arc": { "one millimeter wider": [["sketch.arc.tangent", { start: "l1.end", end: [41, -50] }]] },
    tip: { "in two goes": [path("a1.end", [40, -40]), path("l2.end", [34, -40], [34, -50])] },
    "inner-arc": { "one millimeter narrower": [["sketch.arc.tangent", { start: "l4.end", end: [7, -50] }]] },
    close: { "in two goes": [path("a2.end", [6, 0]), path("l5.end", "l1.start")] },
    "stem-size": { "as a sum": [size("l1", "25+25")], "from end to end": [between("l1.end", "l1.start", "vertical", 50)] },
    "outer-size": { "as a sum": [sized("radius", "a1", "10+10")] },
    size: { "as a sum": [sized("radius", "a2", "7+7")] },
    finish: ONE_WAY,
    width: { "30 as a sum": [from(1, "15+15", { ...both, ...fresh })], "clicked inside the hook": [from(1, 30, { ...both, ...fresh, ...at(3, -20) })] },
    "plate-start": turned("XY"),
    "plate-finish": ONE_WAY,
    plate: { "6 as a sum": [extrude({ distance: "3+3", ...join })] },
    "hole-1": { "one millimeter off": [hole([1, -19, 0], sunk(4, 8))] },
    "hole-2": { "one millimeter off": [hole([-1, 19, 0], sunk(4, 8))] },
    round: {
      "the back one first": [fillet([[20, 15, -64], [20, -15, -64]], 3)],
      "one after the other": inTurn([[20, -15, -64], [20, 15, -64]], 3),
    },
  },
  "capstone-caster-wheel": {
    start: turnedFront,
    "hub-side": { "in two goes": [path([0, 0], [10, 0]), path("l1.end", [10, -6], [24, -6])] },
    "rim-side": { "in two goes": [path("l3.end", [24, -2], [30, -2]), path("l5.end", [30, -14], [24, -14])] },
    section: { "in two goes": [path("l7.end", [24, -10], [10, -10]), path("l9.end", [10, -16], [0, -16], "l1.start")] },
    finish: ONE_WAY,
    revolve: { "the axis pointing down": [revolve(DOWNWARD)] },
    "bore-start": turned("XY"),
    "bore-circle": { "8 across typed as 4 for the radius": [circle(0, 0, 4)] },
    "bore-finish": ONE_WAY,
    bore: { "16 as a sum": [from(3, "8+8", { ...cut, ...down })] },
    "opening-start": turned("XY"),
    "opening-circle": { "a millimeter farther out": [circle(18, 0, 4)] },
    "opening-finish": ONE_WAY,
    opening: { "16 as a sum": [from(5, "8+8", { ...cut, ...down })], "clicked inside the circle": [from(5, 16, { ...cut, ...down, ...at(17, 0) })] },
    pattern: { "around the round edge outside": [ring("6", { edge: [30, 0, -2] }, 6)] },
    tread: {
      "the lower one first, clicked at the back": [fillet([[0, 30, -14], [0, 30, -2]], 3)],
      "one after the other": inTurn([[30, 0, -2], [30, 0, -14]], 3),
    },
  },
  "capstone-bird-feeder-roof": {
    start: turnedFront,
    outline: { "in two goes": [path([0, 0], [115, 0], [55, 65]), path("l2.end", "l1.start")] },
    span: { "as a sum": [size("l1", "60+60")], "from end to end": [between("l1.start", "l1.end", "horizontal", 120)] },
    "slope-length": { "as a sum": [size("l3", "42.4264+42.4264")], "from end to end": [between("l3.start", "l3.end", "distance", 84.8528)] },
    pitch: { "the slope clicked first": [["sketch.dimension", { entities: ["l3", "l1"], type: "angle", value: 45, text_at: [20, 8] }]] },
    finish: ONE_WAY,
    length: { "160 as a sum": [from(1, "80+80", { ...both, ...fresh })], "clicked inside the triangle": [from(1, 160, { ...both, ...fresh, ...at(60, 20) })] },
    underside: { "clicked near a corner": [shell([[20, 60, 0]], 2)], "2 as a sum": [shell([[60, 0, 0]], "1+1")] },
    "hanging-hole": {
      "a little lower": [hole([60, -80, 50], { direction: [0, 1, 0], diameter: 4 })],
      "from the other end": [hole([60, 80, 56], { direction: [0, -1, 0], diameter: 4 })],
    },
    eaves: {
      "the right one first, clicked off their middles": [fillet([[120, 30, 0], [0, -30, 0]], 0.5)],
      "one after the other": inTurn([[0, 0, 0], [120, 0, 0]], 0.5),
    },
  },
  "capstone-wall-vent-cover": {
    start: turnedFront,
    "bowl-side": { "in two goes": [path([0, -8], [50, -8]), path("l1.end", [55, -3], [65, -3])] },
    section: { "in two goes": [path("l3.end", [65, 0], [54, 0]), path("l5.end", [49, -5], [0, -5], "l1.start")] },
    finish: ONE_WAY,
    dish: { "the axis pointing down": [revolve(DOWNWARD, { sketch: { $feature: 1 } })] },
    "slot-plane": { "-8 as a sum": [offsetPlane("-4-4")] },
    "slot-start": { "8 below the flat sheet, without the new one": [sketch("XY", { offset: -8 })] },
    "slot-finish": ONE_WAY,
    cut: { "3 deep, the whole floor": [extrude({ distance: 3, ...cut })], "clicked inside the slot": [extrude({ through_all: true, ...cut, ...at(0, -24) })] },
    slots: { "7 and 8 as sums": [row("5", [0, 65, 0], "3+4", "4+4")] },
    screw: { "a millimeter off": [hole([59, 1, 0], { direction: [0, 0, -1], ...sunk(4, 8), through_all: true })] },
    screws: { "around the round edge outside": [ring("7", { edge: [65, 0, 0] }, 4)] },
    lip: { "clicked at the back": [fillet([[0, 65, 0]], 0.5)] },
  },
  "capstone-tape-dispenser": {
    start: turnedFront,
    "low-front": { "in two goes": [path([0, 0], [120, 0]), path("l1.end", [120, 20], [60, 20])] },
    "round-back": { "through another point of the same hill": [["sketch.arc.three_point", { start: "l3.end", end: [0, 20], through: [12, 44] }]] },
    profile: { "from the dot up": [path("l1.start", "a1.end")] },
    "base-size": { "as a sum": [size("l1", "60+60")], "from end to end": [between("l1.start", "l1.end", "horizontal", 120)] },
    "nose-size": { "as a sum": [size("l2", "10+10")], "from end to end": [between("l2.start", "l2.end", "vertical", 20)] },
    dimensions: { "as a sum": [sized("radius", "a1", "15+15")] },
    finish: ONE_WAY,
    width: { "32 as a sum": [from(1, "16+16", { ...both, ...fresh })], "clicked inside the shape": [from(1, 32, { ...both, ...fresh, ...at(90, 10) })] },
    "pocket-plane": { "50 as a sum": [offsetPlane("25+25")] },
    "pocket-start": { "50 above the flat sheet, without the new one": [sketch("XY", { offset: 50 })] },
    "pocket-finish": ONE_WAY,
    pocket: { "45 as a sum": [from(4, "40+5", { ...cut, ...down })], "clicked inside the rectangle": [from(4, 45, { ...cut, ...down, ...at(30, 0) })] },
    "axle-start": turnedFront,
    "axle-sketch": { "a millimeter off": [circle(31, 26, 3)] },
    "axle-finish": ONE_WAY,
    axle: { "32 as a sum": [from(6, "16+16", { ...cut, ...both })] },
    "blade-start": { "the flat part itself, clicked": [sketch({ face: [90, 0, 20] }, { project_edges: false })] },
    "blade-finish": ONE_WAY,
    "blade-seat": { "5 as a sum": [from(8, "2+3", { ...cut, ...down })] },
    fillets: {
      "the back one first, clicked off their middles": [fillet([[60, 16, 0], [60, -16, 0]], 1)],
      "one after the other": inTurn([[80, -16, 0], [80, 16, 0]], 1),
    },
  },
  "capstone-picture-frame-corner": {
    start: turned("XY"),
    outline: { "the other way around": [shape([0, 0], [20, 20], [80, 20], [80, 0])], "in two goes": [path([0, 0], [80, 0], [80, 20]), path("l2.end", [20, 20], "l1.start")] },
    finish: ONE_WAY,
    rail: { "10 as a sum": [from(1, "5+5", fresh)], "clicked inside the shape": [from(1, 10, { ...fresh, ...at(50, 10) })] },
    "ledge-start": turned("XY"),
    "ledge-finish": ONE_WAY,
    rabbet: { "4 as a sum": [from(3, "2+2", cut)], "clicked where the strip sticks out": [from(3, 4, { ...cut, ...at(83, 23) })] },
    mirror: { "the slanted end clicked at another spot": [["solid.mirror", { bodies: ["Body1"], plane: { face: [5, 5, 3] }, combine: true }]] },
    "slot-start": turned("XY"),
    "slot-finish": ONE_WAY,
    slot: { "3 as a sum": [from(6, "1+2", cut)], "clicked inside the slot": [from(6, 3, { ...cut, ...at(42, 7) })] },
    bevel: {
      "the other side first, clicked off their middles": [["solid.chamfer", { edges: [[20, 60, 10], [60, 20, 10]], distance: 0.5 }]],
      "one after the other": [["solid.chamfer", { edges: [[50, 20, 10]], distance: 0.5 }], ["solid.chamfer", { edges: [[20, 50, 10]], distance: 0.5 }]],
    },
  },
};
