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
};
