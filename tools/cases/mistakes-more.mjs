// More wrong answers for steps tools/mistakes.mjs already has some for: each once got past a check.
const extrude = (params) => ["solid.extrude", params];
const change = (name, expression) => ["parameters.change", { name, expression }];
const con = (kind, params) => ["sketch.constraint." + kind, params];

export const MISTAKES = {
  "sketch-tools": {
    parallel: { "the left and right sides": [con("parallel", { a: "l2", b: "l4" })] },
    equal: { "the bottom and the right side": [con("equal", { a: "l1", b: "l2" })] },
  },
  parameters: {
    extrude: { "5 typed as a number": [extrude({ sketch: { $feature: 1 }, distance: 5 })] },
    compact: { "the sizes typed under Parameters instead": [change("width", "30 mm")] },
    long: { "the sizes typed under Parameters instead": [change("width", "60 mm"), change("height", "8 mm")] },
  },
  "components-joints": {
    components: { "the arm first, so that it is the part held still": [["component.from_bodies", { bodies: ["Body2", "Body1"] }]] },
    joint: { "at a corner of the base": [["joint.as_built", { type: "revolute", a: "Body1", b: "Body2", at: { point: [20, 20, 4], z: [0, 0, 1], x: [1, 0, 0] }, name: "Pivot" }]], "the arm picked first": [["joint.as_built", { type: "revolute", a: "Body2", b: "Body1", at: { point: [0, 0, 4], z: [0, 0, 1], x: [1, 0, 0] }, name: "Pivot" }]] },
  },
  "sheet-metal": {
    "first-bend": { "the lower line of the edge": [["sheet.flange", { edges: [[20, 0, 0]], height: 14, body: "Bracket", name: "First bend" }]] },
    "second-bend": { "the lower line of the edge": [["sheet.flange", { edges: [[20, 24, 0]], height: 10, body: "Bracket", name: "Second bend" }]] },
  },
  "sketch-constraints": {
    place: { "the upper left corner": [con("horizontal", { points: ["origin", "a1.end"] })] },
  },
  fasteners: {
    "lower-hole": { "15 and 10 swapped": [["solid.hole", { position: [-5, 5, 3], clearance: "M4", fit: "normal", targets: ["Body1"] }]] },
  },
};
