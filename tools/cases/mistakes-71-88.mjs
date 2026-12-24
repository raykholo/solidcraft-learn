// What a beginner plausibly does instead, for the checked steps of lessons 71 to 88 that tools/mistakes.mjs
// doesn't have: every one must be refused. Same shape as there: lesson id, step id, label, commands. Sizes,
// left-out commands and stray extras are tried by tools/break-lessons.mjs itself.
// A case the check still accepts stands in LANE-NOTES.md with the reason and the cure.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const slot = (x0, y0, x1, y1, width) => ["sketch.slot.center_to_center", { p0: [x0, y0], p1: [x1, y1], width }];
const path = (...points) => ["sketch.line", { points, infer: true }];
const shape = (...points) => ["sketch.line", { points, closed: true, infer: true }];
const size = (id, value) => ["sketch.dimension", { entities: [id], value }];
const sized = (type, id, value) => ["sketch.dimension", { entities: [id], type, value }];
const between = (a, b, type, value) => ["sketch.dimension", { entities: [a, b], type, value }];
const undo = ["edit.undo", {}];
const finish = ["sketch.finish", {}];
const canceled = { "canceled instead of finished": [["sketch.cancel", {}]] };
const extrude = (params) => ["solid.extrude", params];
const from = (feature, distance, more = {}) => extrude({ sketch: { $feature: feature }, distance, ...more });
const cut = { operation: "cut" };
const join = { operation: "join" };
const fresh = { operation: "new" };
const down = { direction: "negative" };
const revolve = (axis, angle = 360, more = {}) => ["solid.revolve", { axis: { type: "world", axis }, angle, operation: "new", ...more }];
const shell = (faces, thickness, direction = "inside") => ["solid.shell", { faces, thickness, direction }];
const fillet = (edges, radius) => ["solid.fillet", { edges, radius }];
const chamfer = (edges, distance) => ["solid.chamfer", { edges, distance }];
const hole = (position, more = {}) => ["solid.hole", { position, ...more }];
const sunk = (diameter, cs_diameter) => ({ diameter, type: "countersink", cs_diameter, cs_angle: 90 });
const row = (feature, dir1, count1, spacing1, more = {}) => ["solid.pattern.rectangular", { features: [{ $feature: feature }], dir1, count1, spacing1, ...more }];
const ring = (feature, axis, count, angle = 360, more = {}) => ["solid.pattern.circular", { features: [{ $feature: feature }], axis, count, angle, ...more }];
const otherPlanes = (right) => Object.fromEntries(["XY", "XZ", "YZ"].filter((p) => p !== right).map((p) => [`the sketch on ${p}`, [sketch(p)]]));

export const MISTAKES = {
  "capstone-bookend": {
    "outline-start": otherPlanes("XZ"),
    outline: {
      "the last click short of the dot": [path("l3.end", [5, 80], [0, 80], [0, 6])],
      "a slanted top": [path("l3.end", [5, 80], [0, 70], "l1.start")],
    },
    reach: { "60 on the tall line": [size("l6", 60)], "60 on the top of the foot": [size("l3", 60)] },
    height: { "the inner one of the two tall lines": [size("l4", 80)] },
    "foot-thickness": { "the short line at the top of the back": [size("l5", 5)] },
    thickness: { "the top of the foot": [size("l3", 5)] },
    "outline-finish": canceled,
    width: { "to one side only": [from(1, 80, fresh)] },
    triangle: {
      "on the other side of the back": [shape([0, 0], [-35, 0], [0, 50])],
      "with a gap to the L": [shape([10, 10], [40, 10], [10, 55])],
    },
    "brace-finish": canceled,
    brace: {
      "a body of its own": [extrude({ distance: 4, direction: "symmetric", operation: "new" })],
      "to one side only": [extrude({ distance: 4, operation: "join", targets: ["Body1"] })],
    },
    round: {
      "the near one of the two top edges": [fillet([[5, 0, 80], [60, 0, 0]], 1)],
      "only the top edge": [fillet([[0, 0, 80]], 1)],
      "bevels instead": [chamfer([[0, 0, 80], [60, 0, 0]], 1)],
    },
    "first-hole": {
      "near the right corner": [hole([45, 25, 5], sunk(4, 8))],
      "close to the back": [hole([15, -25, 5], sunk(4, 8))],
      "a simple hole": [hole([45, -25, 5], { diameter: 4 })],
    },
    "second-hole": { "beside the first one": [hole([45, -10, 5], sunk(4, 8))], "close to the back": [hole([15, 25, 5], sunk(4, 8))] },
  },
  "capstone-desk-tray": {
    "outline-start": otherPlanes("XY"),
    outline: { "80 wide, 120 deep": [rect(0, 0, 80, 120)], "around the dot": [rect(-60, -40, 60, 40)] },
    "outline-finish": canceled,
    block: { downward: [from(1, 30, { ...fresh, ...down })], "both ways": [from(1, 30, { ...fresh, direction: "symmetric" })] },
    shell: {
      "open at the bottom": [shell([[60, 40, 0]], 3)],
      "open at the front": [shell([[60, 0, 15]], 3)],
      "walls outward": [shell([[60, 40, 30]], 3, "outside")],
    },
    "divider-outlines": { "across the first strip": [rect(0, 38, 120, 41)], "past the front of the tray": [rect(80, -20, 83, 60)] },
    "divider-finish": canceled,
    dividers: {
      "only one of the two strips": [from(4, 22, { ...join, profiles: [{ point: [41, 40] }] })],
      "cut, not joined": [from(4, 22, cut)],
      downward: [from(4, 22, { ...join, ...down })],
    },
    "notch-start": {
      "the left wall": [sketch({ face: [0, 40, 15] })],
      "the back wall": [sketch({ face: [60, 80, 15] })],
      "the flat sheet at the bottom": [sketch("XY")],
    },
    "notch-outline": { "in the middle of the wall": [circle(20, 15, 8)], "on the bottom edge": [circle(20, 0, 8)], "a square": [rect(12, 22, 28, 38)] },
    "notch-finish": canceled,
    notch: { "out of the tray, into the air": [from(6, 4, cut)], "added, not cut": [from(6, 4, join)] },
    "inside-rounds": {
      "the outer corners": [fillet([[0, 80, 15], [120, 0, 15]], 2)],
      "where a divider meets the wall": [fillet([[40, 77, 12], [117, 3, 15]], 2)],
      "only the far corner": [fillet([[3, 77, 15]], 2)],
    },
  },
  "capstone-soap-dish": {
    "outline-start": otherPlanes("XY"),
    outline: { "75 wide, 110 deep": [rect(0, 0, 75, 110)], "around the dot": [rect(-55, -37.5, 55, 37.5)] },
    "outline-finish": canceled,
    blank: { downward: [from(1, 18, { ...fresh, ...down })] },
    corners: {
      "the four edges around the top": [fillet([[55, 0, 18], [110, 37, 18], [55, 75, 18], [0, 37, 18]], 8)],
      "only the three you can see": [fillet([[0, 0, 9], [110, 0, 9], [110, 75, 9]], 8)],
      "bevels instead": [chamfer([[0, 0, 9], [110, 0, 9], [110, 75, 9], [0, 75, 9]], 8)],
    },
    shell: {
      "open at the bottom": [shell([[55, 37.5, 0]], 3)],
      "open at the front": [shell([[55, 0, 9]], 3)],
      "walls outward": [shell([[55, 37.5, 18]], 3, "outside")],
    },
    slot: { "along the dish, not across it": [slot(20, 22, 60, 22, 4)], "at the right end": [slot(90, 22, 90, 53, 4)], "a rectangle": [rect(18, 22, 22, 53)] },
    "slot-finish": canceled,
    cut: { "down, into the air": [from(5, 3, { ...cut, ...down })], "added, not cut": [from(5, 3, join)] },
    drains: { "toward the back": [row("6", [0, 1, 0], 5, 17)], "to the left, off the dish": [row("6", [-1, 0, 0], 5, 17)] },
    rim: {
      "only the outer edge": [fillet([[55, 0, 18]], 0.75)],
      "the lowest edge for one of them": [fillet([[55, 0, 0], [55, 3, 18]], 0.75)],
      "bevels instead": [chamfer([[55, 0, 18], [55, 3, 18]], 0.75)],
    },
    base: { "the edge of a drain": [fillet([[18, 37, 0]], 0.75)], "the edge around the floor inside": [fillet([[55, 3, 3]], 0.75)] },
  },
  "capstone-door-wedge": {
    "size-back": { "18 at the thin end": [size("l4", 18)], "80 again": [size("l2", 80)] },
    size: { "the slope as an angle": [between("l1", "l3", "angle", 12)], "2 at the thick end": [undo, size("l2", 2)] },
    "ridge-section": {
      "above the ramp, not on it": [rect(24, 8, 26, 10)],
      "all of it inside the wedge": [rect(24, 3, 26, 5)],
      "near the thick end": [rect(64, 14, 66, 16)],
    },
    hang: {
      "down through the ramp": [hole([70, 0, 16], { direction: [0, 0, -1], diameter: 5 })],
      "into the thick end": [hole([80, 0, 9], { direction: [-1, 0, 0], diameter: 5 })],
    },
  },
  "capstone-cookie-cutter": {
    size: {
      "from a tip to an inner corner": [between("l2.end", "l5.end", "horizontal", 60)],
      "from the top tip to the bottom one": [between("l1.start", "l4.end", "vertical", 60)],
    },
    offset: { inward: [["sketch.offset", { curves: ["l1"], distance: 1, side: [0, 0] }]] },
    "finish-wall": canceled,
    "rim-left": {
      "the whole star at once, closed": [shape([0, 30], [-8, 8], [-30, 0], [-8, -8], [0, -30], [8, -8], [30, 0], [8, 8])],
      "around the outer star": [path([0, 33], [-9, 9], [-33, 0], [-9, -9], [0, -33])],
    },
    "flange-outline": { inward: [["sketch.offset", { curves: ["l1"], distance: 4, side: [0, 0] }]] },
    "finish-flange": canceled,
    round: {
      "an inner edge on top": [fillet([[-4, 19, 20]], 0.5)],
      "the lower edge of the rim": [fillet([[-7.759173693953748, 20.366972252346816, 18]], 0.5)],
      "a bevel instead": [chamfer([[-7.759173693953748, 20.366972252346816, 20]], 0.5)],
    },
  },
  "capstone-hook-rail": {
    "mount-1": {
      "at the right end": [hole([208, 16, 6], sunk(4.5, 9))],
      "in the front corner": [hole([12, 6, 6], sunk(4.5, 9))],
      "a simple hole": [hole([12, 16, 6], { diameter: 4.5 })],
    },
    "hook-outline": {
      "starting level with the dot": [shape([12, 0], [44, 0], [44, 28], [38, 28], [38, 6], [12, 6])],
      "turned the other way": [shape([20, 6], [-12, 6], [-12, 28], [-6, 28], [-6, 12], [20, 12])],
    },
    repeat: {
      "to the left, off the rail": [row("6", [-1, 0, 0], 3, 70, { join: true })],
      "across the rail": [row("6", [0, 1, 0], 3, 70, { join: true })],
    },
    roots: {
      "the bend of each hook": [fillet([[34, 38, 12], [104, 38, 12], [174, 38, 12]], 2)],
      "only two of the three": [fillet([[34, 12, 6], [104, 12, 6]], 2)],
      "the long sides of the hooks": [fillet([[30, 22, 6], [100, 22, 6], [170, 22, 6]], 2)],
    },
  },
  "capstone-key-holder": {
    corners: { "circles on the corners": [circle(0, 0, 6), circle(180, 0, 6), circle(180, 70, 6), circle(0, 70, 6)] },
    plate: { downward: [finish, from(1, 6, { ...fresh, ...down })], "both ways": [finish, from(1, 6, { ...fresh, direction: "symmetric" })] },
    "mount-1": { "at the right end": [hole([165, 40, 6], sunk(4.5, 9))], "in the corner below": [hole([15, 12, 6], sunk(4.5, 9))] },
    "mount-2": { "beside the first one": [hole([30, 40, 6], sunk(4.5, 9))], "in the corner below": [hole([165, 12, 6], sunk(4.5, 9))] },
    circle: { "at the upper left, where the shelf goes": [circle(30, 60, 4)], "in the middle of the plate": [circle(90, 25, 4)] },
    repeat: {
      "to the left, off the plate": [row("6", [-1, 0, 0], 4, 40, { join: true })],
      "toward the back": [row("6", [0, 1, 0], 4, 40, { join: true })],
    },
    "shelf-outline": {
      "along the pegs": [rect(10, 22, 170, 28)],
      "along the front edge": [rect(10, 4, 170, 10)],
      "past the right end": [rect(30, 60, 190, 66)],
    },
    roots: {
      "the tips of the pegs": [fillet([[34, 25, 24], [74, 25, 24], [114, 25, 24], [154, 25, 24]], 1.5)],
      "only three of the four": [fillet([[34, 25, 6], [74, 25, 6], [114, 25, 6]], 1.5)],
    },
  },
  "capstone-pen-cup": {
    finish: canceled,
    shell: {
      "open at the bottom": [shell([[0, 0, 0]], 3)],
      "open at both ends": [shell([[0, 0, 90], [0, 0, 0]], 3)],
      "walls outward": [shell([[0, 0, 90]], 3, "outside")],
    },
    hole: {
      "through both walls": [hole([30, 0, 60], { diameter: 6, through_all: true })],
      "in the floor": [hole([0, 0, 3], { diameter: 6, depth: 5 })],
      "in the rim": [hole([28.5, 0, 90], { diameter: 6, depth: 5 })],
    },
    pattern: { "half a turn": [ring("4", { edge: [30, 0, 90] }, 8, 180)], "around the red line": [ring("4", "X", 8)] },
    rim: { "the inner edge": [fillet([[27, 0, 90]], 1)], "the edge at the bottom": [fillet([[30, 0, 0]], 1)], "a bevel instead": [chamfer([[30, 0, 90]], 1)] },
  },
  "capstone-coaster": {
    outline: { "beside the dot": [circle(5, 5, 48)], "a rectangle": [rect(-48, -48, 48, 48)] },
    dimension: { "100 for the radius": [sized("radius", "c1", 100)] },
    disk: { downward: [finish, from(1, 5, { ...fresh, ...down })] },
    seat: { "70 for the radius": [sized("radius", "c1", 70)] },
    slot: { "inside the seat": [slot(20, -3, 20, 3, 3)], "over the outer edge": [slot(50, -3, 50, 3, 3)] },
    ring: { "half a turn": [ring("6", { edge: [35, 0, 5] }, 12, 180)], "the seat, not the groove": [ring("4", { edge: [35, 0, 5] }, 12)] },
    round: { "the edge of the seat": [fillet([[35, 0, 5]], 1)], "the edge at the bottom": [fillet([[50, 0, 0]], 1)], "a bevel instead": [chamfer([[50, 0, 5]], 1)] },
  },
  "capstone-curtain-bracket": {
    plate: { downward: [finish, from(1, 6, { ...fresh, ...down })], "both ways": [finish, from(1, 6, { ...fresh, direction: "symmetric" })] },
    "lower-screw": { "at the far end": [hole([15, 50, 6], sunk(4.5, 9))], "at the left side": [hole([6, 10, 6], sunk(4.5, 9))] },
    "upper-screw": { "beside the first one": [hole([15, 21, 6], sunk(4.5, 9))], "in the middle of the plate": [hole([15, 30, 6], sunk(4.5, 9))] },
    "arm-outline": {
      "lying down": [rect(26, 6, 53, 14)],
      "with a gap above the plate": [rect(26, 10, 34, 53)],
      "over the lower screw": [rect(6, 6, 14, 53)],
    },
    "cradle-outline": {
      "straight across, without the other wall": [path([26, 53], [0, 53], [0, 49])],
      "the floor on a slant": [path([26, 53], [4, 56], [4, 73], [0, 73], [0, 49])],
    },
    cradle: {
      "22 without its minus": [from(7, 16, { ...join, ...down, start_offset: 22 })],
      "without Reverse Direction": [from(7, 16, { ...join, start_offset: -22 })],
      "a body of its own": [from(7, 16, { ...fresh, ...down, start_offset: -22 })],
    },
    roots: {
      "the front and back of the arm": [fillet([[15, 26, 6], [15, 34, 6]], 2)],
      "only the right side": [fillet([[21, 30, 6]], 2)],
      "bevels instead": [chamfer([[9, 30, 6], [21, 30, 6]], 2)],
    },
  },
};
