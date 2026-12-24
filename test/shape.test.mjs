import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { shapeMisses, shapeOf } from "../presenter/lib/shape.mjs";

const { shapes, cases } = JSON.parse(fs.readFileSync(new URL("./shape-cases.json", import.meta.url), "utf8"));

for (const c of cases) {
  test(`shape: ${c.name}`, () => {
    const shape = typeof c.shape === "string" ? shapes[c.shape] : c.shape;
    assert.deepEqual(shapeMisses(shape, shapeOf(c.inspect, c.holes)), c.expect);
  });
}

test("a design fits the shape taken from it", () => {
  for (const c of cases) {
    const own = shapeOf(c.inspect, c.holes);
    if (own.bodies.length) assert.deepEqual(shapeMisses(own, own), [], c.name);
  }
});
