// More wrong answers and other right ways for lessons 31 to 49, beside mistakes-31-50.mjs and other-ways-31-50.mjs.

export const MISTAKES = {
  "pattern-on-path": {
    "line": {
      "from the dot": [["sketch.line", { points: [[0, 0], [20, 0]] }]],
    },
    "stud": {
      "X and Y left at 0": [["solid.cylinder", { base: [0, 0, 0], axis: "Z", operation: "new", diameter: 2, height: 4 }]],
    },
  },
  "molded-part-features": {
    "first-post": {
      "against the corner": [["plastic.boss", { position: [3, 3, 2], diameter: 6, height: 12, hole_diameter: 3 }]],
      "a solid cylinder": [["solid.cylinder", { base: [10, 10, 2], axis: "Z", operation: "join", diameter: 6, height: 12 }]],
    },
    "second-post": {
      "against the corner": [["plastic.boss", { position: [57, 37, 2], diameter: 6, height: 12, hole_diameter: 3 }]],
    },
    "snap": {
      "Length and Width swapped": [["plastic.snap_fit", { position: [30, 5, 2], direction: [0, 0, 1], hook: [0, -1, 0], length: 6, thickness: 1, width: 16, catch_depth: 1, catch_length: 2 }]],
    },
  },
  "stitch-to-solid": {
    "bottom-cap": {
      "only three of the four edges": [["surface.patch", { body: "Body1", edges: [[15, 0, 0], [30, 10, 0], [15, 20, 0]] }]],
      "the rectangle extruded, not a patch": [["solid.extrude", { sketch: { $feature: 1 }, distance: 1, operation: "new" }]],
    },
  },
  "fasteners": {
    "upper-hole": {
      "15 and 10 swapped": [["solid.hole", { position: [-5, 5, 6], clearance: "M4", fit: "normal", targets: ["Body2"] }]],
    },
  },
  "weldment-details": {
    "brace": {
      "only one of the two tubes": [["frame.gusset", { supports: [{ face: [100, 0, 20], body: "Rect Tube 40x40x3", index: 17 }], leg1: 60, leg2: 60, thickness: 4 }]],
    },
  },
  "variable-fillets": {
    "second-block": {
      "X left at 0": [["solid.box", { corner: [0, 0, 0], length: 40, width: 30, height: 20, operation: "new" }]],
    },
    "third-block": {
      "60 for X again": [["solid.box", { corner: [60, 0, 0], length: 40, width: 30, height: 20, operation: "new" }]],
    },
    "face-setbacks": {
      "one radius": [["solid.fillet", { edges: [[80, 0, 20]], radius: 3 }]],
    },
  },
  "first-drawing": {
    "section": {
      "a detail view instead": [["drawing.view.detail", { parent: { $view: "Above Front" }, boundary: { circle: { centre: [30, 20], radius: 10 } }, scale: "4:1", place: { at: [90, 230] } }]],
    },
    "title": {
      "in small letters": [["drawing.sheet.set", { sheet: "Sheet 1", title_block_overrides: { title: "plate", identification_number: "PL-001" } }]],
    },
  },
  "config-suppression": {
    "hole": {
      "at the right end": [["solid.hole", { position: [50, 15, "thickness"], diameter: 4 }]],
    },
    "single": {
      "not activated": [["config.column", { feature: { $feature: 3 } }], ["config.row", { name: "Single", values: { "param:thickness": "6 mm", "suppress:$feature:3": true } }]],
    },
  },
  "interference": {
    "plate": {
      "X and Y left at 0": [["solid.box", { corner: [0, 0, 0], length: 30, width: 30, height: 8, operation: "new" }]],
    },
  },
  "exploded-view": {
    "lift": {
      "2 beside Explode": [["explode.create", { name: "Lift", scale: 2 }]],
    },
  },
  "assembly-drawing": {
    "components": {
      "the block first, so that it is the one held still": [["component.from_bodies", { bodies: ["Body2"] }], ["component.from_bodies", { bodies: ["Body1"] }]],
    },
    "block": {
      "10 and 8 swapped": [["solid.box", { corner: [8, 10, 4], length: 20, width: 14, height: 8, operation: "new" }]],
    },
    "balloon-base": {
      "clicked twice, so two of them": [["drawing.balloon.add", { view: { $view: "Front" }, edge: { point: [20, 0, 0], path: [{ $part: 1 }] }, at: [-65, 10] }], ["drawing.balloon.add", { view: { $view: "Front" }, edge: { point: [20, 0, 0], path: [{ $part: 1 }] }, at: [-65, 20] }]],
    },
    "balloons": {
      "clicked twice, so one too many": [["drawing.balloon.add", { view: { $view: "Front" }, edge: { point: [20, 8, 12], path: [{ $part: 2 }] }, at: [65, 25] }], ["drawing.balloon.add", { view: { $view: "Front" }, edge: { point: [20, 8, 12], path: [{ $part: 2 }] }, at: [65, 35] }]],
    },
  },
  "detail-break-views": {
    "detail": {
      "a section view instead": [["drawing.view.section", { parent: { $view: "Above Front" }, line: { kind: "full", points: [[-10, 8], [250, 8]], arrows: "left" } }]],
    },
    "break": {
      "a second detail view": [["drawing.view.detail", { parent: { $view: "Above Front" }, boundary: { circle: { centre: [12, 8], radius: 6 } }, scale: "4:1", place: { at: [90, 230] } }]],
    },
    "title": {
      "a capital B": [["drawing.sheet.set", { sheet: "Sheet 1", title_block_overrides: { title: "Long Bar", identification_number: "BAR-049" } }]],
    },
  },
};

export const OTHER_WAYS = {
  "first-drawing": {
    "views": {
      "under another name": [["drawing.create", { name: "Plate", standard_views: true }], ["drawing.open", { drawing: "Plate" }]],
    },
  },
  "config-suppression": {
    "hole": {
      "all the way through, said outright": [["solid.hole", { position: [10, 15, "thickness"], diameter: 4, through_all: true }]],
    },
    "single": {
      "the thickness left alone": [["config.column", { feature: { $feature: 3 } }], ["config.row", { name: "Single", values: { "suppress:$feature:3": true } }], ["config.activate", { row: "Single" }]],
    },
    "thick": {
      "named first, then filled in": [["config.row", { name: "Thick", values: {} }], ["config.row", { name: "Thick", values: { "param:thickness": "10 mm", "suppress:$feature:3": false } }], ["config.activate", { row: "Thick" }]],
      "without a unit": [["config.row", { name: "Thick", values: { "param:thickness": "10", "suppress:$feature:3": false } }], ["config.activate", { row: "Thick" }]],
    },
    "standard": {
      "named first, then filled in": [["config.row", { name: "Standard", values: {} }], ["config.row", { name: "Standard", values: { "param:thickness": "6 mm", "suppress:$feature:3": false } }], ["config.activate", { row: "Standard" }]],
    },
  },
  "gears": {
    "small-pivot": {
      "the base picked first": [["joint.as_built", { type: "revolute", a: "Body1", b: "Spur Gear M1 Z20", at: { point: [0, 0, 4], z: [0, 0, 1], x: [1, 0, 0] }, name: "Small pivot" }]],
    },
    "phase": {
      "back to 0 first": [["joint.drive", { joint: "Large pivot", value: 0 }], ["joint.drive", { joint: "Large pivot", value: 4.5 }]],
    },
  },
  "assembly-patterns": {
    "change": {
      "8 first, then 10": [["timeline.redefine", { feature: { $feature: 3 }, command: "solid.box", params: { corner: [0, 6, 0], length: 8, width: 8, height: 8, operation: "new" } }], ["timeline.redefine", { feature: { $feature: 3 }, command: "solid.box", params: { corner: [0, 6, 0], length: 8, width: 8, height: 10, operation: "new" } }]],
    },
  },
};
