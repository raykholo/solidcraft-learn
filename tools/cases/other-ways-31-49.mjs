// Right answers done another way than the demo, in lessons 31 to 49: the same shape as tools/other-ways.mjs, and
// only steps that file has none for. Each must be accepted, and so must the rest of the lesson built on it. A text
// says why a step has no other way. The ones today's checks refuse are listed in LANE-NOTES.md.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const line = (...points) => ["sketch.line", { points }];
const byMouse = (...points) => ["sketch.line", { points, infer: true }];
const drag = (point, to) => ["sketch.move_point", { point, to }];
const around = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const bent = (start, end, through) => ["sketch.arc.three_point", { start, end, through }];
const extrude = (params) => ["solid.extrude", params];
const fillet = (edges, more) => ["solid.fillet", { edges, ...more }];
const boxAround = (x, y, z, length, width, height, more = {}) => ["solid.box", { center: [x, y, z], length, width, height, operation: "new", ...more }];
const cylinder = (base, more) => ["solid.cylinder", { base, axis: "Z", operation: "new", ...more }];
const hole = (position, more) => ["solid.hole", { position, ...more }];
const boss = (position) => ["plastic.boss", { position, diameter: 6, height: 12, hole_diameter: 3 }];
const toPart = (body) => ["component.from_bodies", { bodies: [body] }];
const drive = (joint, value) => ["joint.drive", { joint, value }];
const patch = (edges) => ["surface.patch", { body: "Body1", edges }];
const stock = (name) => ["sheet.manage_rules", { name, thickness: "2 mm", bend_radius: "2 mm", k_factor: "0.5", active: true }];
const made = (body, material) => ["material.assign", { bodies: [body], material }];
const redefine = (feature, command, params) => ["timeline.redefine", { feature: { $feature: feature }, command, params }];
const seed = (height) => redefine(3, "solid.box", { corner: [0, 6, 0], length: 8, width: 8, height, operation: "new" });
const LOWER = { sketch: { $feature: 1 } };
const UPPER = { sketch: { $feature: 3 } };
const row = (name, values = {}) => ["config.row", { name, values }];
const activate = (name) => ["config.activate", { row: name }];
const HOLES = "suppress:$feature:3";
const sheet = (name) => [["drawing.create", { name, standard_views: true }], ["drawing.open", { drawing: name }]];
const size = (view, kind) => ["drawing.dimension.add", { view: { $view: view }, kind }];
const titles = (more) => ["drawing.sheet.set", { sheet: "Sheet 1", title_block_overrides: more }];
const balloon = (part, point, spot) => ["drawing.balloon.add", { view: { $view: "Front" }, edge: { point, path: [{ $part: part }] }, at: spot }];
const show = (view) => ["explode.show", view ? { view } : {}];
const ONE_WAY = "Only the button ends a sketch.";
const ONE_PART = "One part and one button: there is nothing to pick another way.";
// Seen from the other side; the numbers beside the pointer stay right.
const flatTurned = { "turned around": [sketch("XY", { flip: true })] };
const frontTurned = { "turned around": [sketch("XZ")] };

export const OTHER_WAYS = {
  "direct-edits": {
    box: { "placed by its middle": [boxAround(20, 10, 5, 40, 20, 10)] },
    hole: { "all the way through, said outright": [hole([15, 10, 10], { diameter: 6, through_all: true })] },
    lengthen: { "clicked near a corner of the end": [["solid.press_pull", { face: [40, 3, 8], distance: 10 }]] },
    thicken: { "clicked near the end of the side": [["solid.offset_face", { faces: [[45, 0, 3]], distance: 2 }]] },
    heal: { "clicked on the other side of the hole": [["face.delete", { faces: [[12, 10, 3]], heal: true }]] },
  },
  "pattern-on-path": {
    plate: { "placed by its middle": [boxAround(20, 12.5, -1.5, 40, 25, 3)] },
    "route-sketch": { "clicked at another spot": [sketch({ face: [32, 20, 0] }, { project_edges: false })], "the flat sheet, which lies at the same height": [sketch("XY")] },
    // Not from the right end: the next demo starts at the end of l1.
    line: { "straightened by SolidCraft while drawing": [byMouse([5, 5], [25, 5])], "drawn short, then its end moved into place": [line([5, 5], [20, 5]), drag("l1.end", [25, 5])] },
    bend: { "the same arc by three points": [bent("l1.end", [35, 15], [32.0710678119, 7.9289321881])] },
    finish: ONE_WAY,
    stud: { "by the radius": [cylinder([5, 5, 0], { radius: 1, height: 4 })] },
    pattern: "One post, a line, a curve and two numbers: all of them are given.",
  },
  "molded-part-features": {
    box: { "placed by its middle": [boxAround(30, 20, 10, 60, 40, 20)] },
    shell: { "clicked near a corner, in centimeters": [["solid.shell", { faces: [[5, 5, 20]], thickness: "0.2 cm" }]] },
    "first-post": { "a little farther in": [boss([14, 12, 2])] },
    "second-post": { "a little farther in": [boss([46, 28, 2])] },
    lip: { "clicked on the front wall": [["plastic.lip", { face: [30, 1, 20], width: 1, height: 2 }]] },
    snap: { "a little farther left": [["plastic.snap_fit", { position: [24, 5, 2], direction: [0, 0, 1], hook: [0, -1, 0], length: 16, thickness: 1, width: 6, catch_depth: 1, catch_length: 2 }]] },
  },
  gears: {
    "first-shaft": { "by the radius": [["solid.cylinder", { radius: 2, height: 4, base: [0, 0, 0], operation: "join" }]] },
    component: ONE_PART,
    large: "Four numbers, and all of them are given.",
    "large-pivot": "The gear moves to the shaft, so the gear has to be clicked first.",
    small: "Four numbers, and all of them are given.",
    "small-pivot": { "the base picked first": [["joint.as_built", { type: "revolute", a: "Body1", b: "Spur Gear M1 Z20", at: { point: [0, 0, 4], z: [0, 0, 1], x: [1, 0, 0] }, name: "Small pivot" }]] },
    phase: { "back to 0 first": [drive("Large pivot", 0), drive("Large pivot", 4.5)] },
    drive: { "30 first, then 60": [drive("Small pivot", 30), drive("Small pivot", 60)] },
  },
  "stitch-to-solid": {
    "open-sketch": flatTurned,
    finish: ONE_WAY,
    walls: { "in centimeters": [["surface.extrude", { sketch: { $feature: 1 }, distance: "1.5 cm" }]] },
    // Not the top first: the next demo closes the top.
    "bottom-cap": { "the edges at the back first, clicked near their ends": [patch([[0, 4, 0], [25, 20, 0], [30, 16, 0], [5, 0, 0]])] },
    "top-cap": { "the edges at the back first, clicked near their ends": [patch([[0, 4, 15], [25, 20, 15], [30, 16, 15], [5, 0, 15]])] },
  },
  "sheet-metal-flanges": {
    sketch: flatTurned,
    finish: ONE_WAY,
    stock: { "typed with their units": [stock("Channel stock")] },
    base: { "with the rule that is active anyway": [["sheet.flange", { sketch: { $feature: 1 } }]] },
    "inside-height": {
      "clicked near the end of the edge": [["sheet.flange", { body: "Body1", edges: [[52, 0, 2]], height: 16, height_from: "inner", radius: 3 }]],
      "16 as a sum": [["sheet.flange", { body: "Body1", edges: [[30, 0, 2]], height: "8+8", height_from: "inner", radius: 3 }]],
    },
    unfold: "One sheet and one button: there is nothing to pick.",
    refold: "One sheet and one button: there is nothing to pick.",
  },
  fasteners: {
    "lower-start": flatTurned,
    "lower-outline": ONE_WAY,
    "lower-plate": { "3 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "1+2", operation: "new" })], "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "0.3 cm", operation: "new" })] },
    "upper-start": { "clicked on the plate itself": [sketch({ face: [10, 6, 3] }, { project_edges: false })] },
    "upper-outline": ONE_WAY,
    "upper-plate": { "3 as a sum": [extrude({ sketch: { $feature: 4 }, distance: "1+2", operation: "new" })] },
    "upper-hole": { "4.5 typed as a diameter": [hole([0, 0, 6], { diameter: 4.5, through_all: true, targets: ["Body2"] })] },
    screw: { "the rim clicked on another side": [["parts.fastener", { family: "socket_head_cap_screw", at: [0, 2.25, 6], length: 10, name: "Screw" }]] },
    nut: { "the rim clicked on another side": [["parts.fastener", { family: "hex_nut", size: "M4", at: [0, -2.25, 0], name: "Nut" }]] },
    resize: { "16 first, then 12": [["parts.resize", { component: "Screw", length: 16 }], ["parts.resize", { component: "Screw", length: 12 }]] },
  },
  "materials-and-mass": {
    "outline-1-start": flatTurned,
    "outline-1": ONE_WAY,
    "sample-1": { "5 as a sum": [extrude({ sketch: { $feature: 1 }, distance: "2+3", operation: "new" })], "in centimeters": [extrude({ sketch: { $feature: 1 }, distance: "0.5 cm", operation: "new" })] },
    aluminum: { "Steel first, then Aluminum": [made("Body1", "Steel"), made("Body1", "Aluminum")] },
    "outline-2-start": flatTurned,
    "outline-2": ONE_WAY,
    "sample-2": { "5 as a sum": [extrude({ sketch: { $feature: 3 }, distance: "2+3", operation: "new" })], "with Join, which leaves it apart from the first block": [extrude({ sketch: { $feature: 3 }, distance: 5, operation: "join" })] },
    steel: { "Aluminum once more, then Steel": [made("Body1", "Aluminum"), made("Body1", "Steel")] },
    compare: { "Steel first, then Aluminum": [made("Body2", "Steel"), made("Body2", "Aluminum")] },
    "remove-half": { "placed by its middle": [boxAround(15, 5, 2.5, 10, 10, 5, { operation: "cut", targets: ["Body1"] })] },
  },
  "hems-and-folds": {
    start: flatTurned,
    finish: ONE_WAY,
    stock: { "typed with their units": [stock("Fold stock")] },
    base: { "with the rule that is active anyway": [["sheet.flange", { sketch: { $feature: 1 } }]] },
    "fold-line-start": { "clicked on the plate itself": [sketch({ face: [40, 25, 2] }, { project_edges: false })] },
    "fold-line": ONE_WAY,
    fold: { "the piece in front clicked elsewhere": [["sheet.fold", { body: "Body1", sketch: { $feature: 4 }, curve: "l1", angle: 90, fixed: [10, 6, 2] }]] },
    "path-start": frontTurned,
    "path-draw": { "line by line": [byMouse([0, 2], [0, 14]), byMouse("l1.end", [-10, 14])] },
    path: ONE_WAY,
    "path-flange": { "the edge clicked farther back": [["sheet.path_flange", { body: "Body1", edge: [0, 25, 2], sketch: { $feature: 6 }, curves: ["l1", "l2"] }]] },
  },
  "weldment-details": {
    "rail-start": flatTurned,
    // Not from the right end: which end of the tube is cut later goes by the line's direction.
    "rail-draw": { "drawn short, then its end moved into place": [line([0, 0], [180, 0]), drag("l1.end", [220, 0])] },
    "rail-layout": ONE_WAY,
    rail: "One line, and a tube whose numbers are given.",
    "upright-start": frontTurned,
    "upright-draw": { "drawn short, then its end moved into place": [line([200, 0], [200, 120]), drag("l1.end", [200, 160])] },
    "upright-layout": ONE_WAY,
    upright: "One line, and a tube whose numbers are given.",
    trim: "One tube is cut and the other one is where it ends: the order is given.",
    brace: {
      "the standing tube picked first": [["frame.gusset", { supports: [{ face: [180, 0, 80], body: "Rect Tube 40x40x3 (2)", index: 17 }, { face: [100, 0, 20], body: "Rect Tube 40x40x3", index: 17 }], leg1: 60, leg2: 60, thickness: 4 }]],
    },
    "upright-cap": { "3 as a sum": [["frame.end_cap", { faces: [{ face: [200, 18, 160], body: "Rect Tube 40x40x3 (2)", index: 0 }], thickness: "1+2" }]] },
  },
  "assembly-patterns": {
    "base-component": ONE_PART,
    "seed-component": ONE_PART,
    joint: { "with As-Built": [["joint.as_built", { type: "rigid", a: "Body2", b: "Body1" }]] },
    row: { "both numbers as sums": [["solid.pattern.rectangular", { components: ["Body2"], dir1: [1, 0, 0], count1: "2+1", spacing1: "12+12" }]] },
    mirror: "One block and one sheet: there is nothing to pick another way.",
    change: { "8 first, then 10": [seed(8), seed(10)] },
  },
  "guided-lofts": {
    lower: { "by the radius": [around(0, 0, 10)] },
    "finish-lower": ONE_WAY,
    "upper-plane": { "in centimeters": [["construct.plane", { refs: ["XY"], with: { offset: "4 cm" } }]], "as a sum": [["construct.plane", { refs: ["XY"], with: { offset: "20+20" } }]] },
    "upper-start": { "turned around": [sketch({ $feature: 2 }, { flip: true })], "40 above the flat sheet, without the new one": [sketch("XY", { offset: 40 })] },
    upper: { "by the radius": [around(0, 0, 10)] },
    "finish-upper": ONE_WAY,
    "rail-start": { "turned around": [sketch("YZ", { flip: true })] },
    rail: { "from the top down": [bent([10, 40], [10, 0], [20, 20])], "bent a little less": [bent([10, 0], [10, 40], [19, 20])] },
    "finish-rail": ONE_WAY,
    plain: { "the upper circle picked first": [["solid.loft", { sections: [UPPER, LOWER], operation: "new" }]] },
    guided: { "the upper circle in front": [redefine(5, "solid.loft", { sections: [UPPER, LOWER], rails: [{ sketch: { $feature: 4 }, curves: ["a1"] }], rail_fit: "scale", operation: "new" })] },
  },
  "variable-fillets": {
    "first-block": { "placed by its middle": [boxAround(20, 15, 10, 40, 30, 20)] },
    "variable-round": { "clicked near the end of the edge": [fillet([[35, 0, 20]], { type: "variable", radius: 2, radius2: 6, start: [0, 0, 20] })] },
    "second-block": { "placed by its middle": [boxAround(80, 15, 10, 40, 30, 20)] },
    "face-setbacks": { "clicked near the end of the edge": [fillet([[96, 0, 20]], { type: "two_distance", distance: 3, distance2: 6 })] },
    "third-block": { "placed by its middle": [boxAround(140, 15, 10, 40, 30, 20)] },
    "unequal-bevel": { "clicked near the end of the edge": [["solid.chamfer", { edges: [[156, 0, 20]], distance: 3, distance2: 6 }]] },
  },
  "first-drawing": {
    plate: { "placed by its middle": [boxAround(30, 20, 3, 60, 40, 6)] },
    hole: { "all the way through, said outright": [hole([30, 20, 6], { diameter: 12, through_all: true })] },
    views: { "under another name": sheet("Plate") },
    section: { "drawn from right to left": [["drawing.view.section", { parent: { $view: "Above Front" }, line: { kind: "full", points: [[70, 20], [-10, 20]], arrows: "left" } }]] },
    length: { "on the view below, which shows it as well": [size("Front", { overall: { body: "Body1", direction: "horizontal" } })] },
    width: "Only this view and the one at its side show the width, and the task names this one.",
    dimensions: { "the circle clicked on its left": [size("Above Front", { radial: { edge: [24, 20, 6], diameter: true } })] },
    thickness: "The task names the view and the side.",
    title: { "one box after the other": [titles({ title: "Plate" }), titles({ title: "Plate", identification_number: "PL-001" })] },
  },
  "config-suppression": {
    hole: { "a little farther in": [hole([12, 14, "thickness"], { diameter: 4 })], "all the way through, said outright": [hole([10, 15, "thickness"], { diameter: 4, through_all: true })] },
    pattern: { "both numbers as sums": [["solid.pattern.rectangular", { features: [{ $feature: "2" }], dir1: [1, 0, 0], count1: "2+1", spacing1: "10+10" }]] },
    round: { "clicked near the end of the edge": [fillet([[0, 0, 5]], { radius: 2 })] },
    single: { "the thickness left alone": [["config.column", { feature: { $feature: 3 } }], row("Single", { [HOLES]: true }), activate("Single")] },
    thick: { "named first, then filled in": [row("Thick"), row("Thick", { "param:thickness": "10 mm", [HOLES]: false }), activate("Thick")], "without a unit": [row("Thick", { "param:thickness": "10", [HOLES]: false }), activate("Thick")] },
    standard: { "named first, then filled in": [row("Standard"), row("Standard", { "param:thickness": "6 mm", [HOLES]: false }), activate("Standard")] },
    "switch-single": { "Thick tried first": [activate("Thick"), activate("Single")] },
    "switch-thick": { "Standard tried first": [activate("Standard"), activate("Thick")] },
  },
  interference: {
    plate: { "placed by its middle": [boxAround(0, 0, 4, 30, 30, 8)] },
    hole: { "by the radius": [cylinder([0, 0, 0], { radius: 5, height: 8, operation: "cut", targets: ["Body1"] })] },
    "plate-component": ONE_PART,
    pin: { "by the radius": [cylinder([0, 0, -2], { radius: 5.2, height: 12 })] },
    "pin-component": ONE_PART,
    resize: { "by the radius": [redefine(4, "solid.cylinder", { base: [0, 0, -2], radius: 4.8, height: 12, operation: "new" })] },
  },
  "exploded-view": {
    lift: "One name and one number, and both are given.",
    "show-lift": { "Assembled clicked first": [show(), show("Lift")] },
    "hide-lift": { "Lift clicked once more first": [show("Lift"), show()] },
    spread: "One name and one number, and both are given.",
    "show-spread": { "Lift clicked first": [show("Lift"), show("Spread")] },
    "hide-spread": { "Lift clicked first": [show("Lift"), show()] },
  },
  "assembly-drawing": {
    base: { "placed by its middle": [boxAround(20, 15, 2, 40, 30, 4)] },
    block: { "placed by its middle": [boxAround(20, 15, 8, 20, 14, 8)] },
    // Not the block first: the first part is the one that is held still.
    components: { "one after the other": [toPart("Body1"), toPart("Body2")] },
    sheet: { "under another name": sheet("Two parts") },
    list: "One button, and the spot on the sheet makes no difference to the list.",
    "balloon-base": { "at another spot of the line": [balloon(1, [32, 0, 0], [-60, 5])] },
    balloons: { "at another spot of the line": [balloon(2, [14, 8, 12], [60, 30])] },
  },
  "detail-break-views": {
    bar: { "placed by its middle": [boxAround(120, 8, 2, 240, 16, 4)] },
    hole: { "all the way through, said outright": [hole([12, 8, 4], { diameter: 3, through_all: true })] },
    sheet: { "with a name of its own": [["drawing.create", { name: "Bar", standard_views: true }]] },
    detail: { "a bigger ring, at another spot": [["drawing.view.detail", { parent: { $view: "Above Front" }, boundary: { circle: { centre: [12, 8], radius: 8 } }, scale: "4:1", place: { at: [80, 225] } }]] },
    break: { "a shorter piece taken out": [["drawing.view.break", { view: { $view: "Front" }, angle_rad: Math.PI / 2, breaks: [{ start: -180, end: -60, gap_mm: 8 }] }]] },
    title: { "one box after the other": [titles({ title: "Long bar" }), titles({ title: "Long bar", identification_number: "BAR-049" })] },
  },
};
