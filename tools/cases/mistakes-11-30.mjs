// What a beginner plausibly does instead, in lessons 11 to 30: the same shape as tools/mistakes.mjs, and only
// steps that file has no wrong answer for. Every one has to be refused. The ones today's checks let through are
// listed in LANE-NOTES.md, each with the smallest change that stops it.
const sketch = (plane, more = {}) => ["sketch.create", { plane, ...more }];
const rect = (x0, y0, x1, y1) => ["sketch.rectangle.two_point", { p0: [x0, y0], p1: [x1, y1] }];
const line = (...points) => ["sketch.line", { points }];
const triangle = (a, b, c) => ["sketch.line", { points: [a, b, c, a] }];
const circle = (x, y, radius) => ["sketch.circle.center", { center: [x, y], radius }];
const extrude = (params) => ["solid.extrude", params];
const fillet = (edges, radius) => ["solid.fillet", { edges, radius }];
const chamfer = (edges, distance) => ["solid.chamfer", { edges, distance }];
const block = (x, y, z, length, width, height, operation = "new") => ["solid.box", { corner: [x, y, z], length, width, height, operation }];
const combine = (target, tool, operation) => ["solid.combine", { target, tools: [tool], operation, keep_tools: false }];
const cylinder = (base, more) => ["solid.cylinder", { base, axis: "Z", operation: "new", ...more }];
const text = (word, height, at) => ["sketch.text", { text: word, at, height }];
const activate = (row) => ["config.activate", { row }];
const change = (name, expression) => ["parameters.change", { name, expression }];
const CANCELED = { "canceled instead of finished": [["sketch.cancel", {}]] };
const otherPlanes = (right) => Object.fromEntries(["XY", "XZ", "YZ"].filter((p) => p !== right).map((p) => [`the sketch on ${p}`, [sketch(p)]]));

export const MISTAKES = {
  parameters: {
    return: {
      "Long activated again": [activate("Long")],
      "Compact's width typed into its row, not activated": [["config.row", { name: "Compact", values: { "param:width": "30 mm" } }]],
      "the sizes typed under Parameters instead": [change("width", "30 mm"), change("height", "5 mm")],
    },
  },
};
