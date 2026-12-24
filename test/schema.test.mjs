import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";

const schema = JSON.parse(fs.readFileSync(new URL("../schema/lesson.schema.json", import.meta.url)));
const validate = new Ajv2020({ strict: true, strictRequired: false }).compile(schema);
const lesson = (steps) => ({ $schema: "x", id: "t", number: 1, title: "T", summary: "S", estimated_minutes: 1, prerequisites: [], steps });
const step = (extra) => ({ id: "s", title: "S", narration: "N", ...extra });

test("a read-only step needs no task", () => {
  assert.equal(validate(lesson([step({})])), true);
});

test("a checked step needs a task unless the player does it", () => {
  const check = { kind: "sketch_open", open: true };
  assert.equal(validate(lesson([step({ check })])), false);
  assert.equal(validate(lesson([step({ check, task: "Do it." })])), true);
  assert.equal(validate(lesson([step({ check, auto: true, demo: [{ view: "top" }] })])), true);
});

test("an auto step must say what the player does", () => {
  assert.equal(validate(lesson([step({ auto: true })])), false);
});

test("unknown actions and check kinds are refused", () => {
  assert.equal(validate(lesson([step({ demo: [{ shell: "rm -rf /" }] })])), false);
  assert.equal(validate(lesson([step({ task: "x", check: { kind: "mesh_volume" } })])), false);
  assert.equal(validate(lesson([step({ demo: [{ command: "Not A Command" }] })])), false);
});

test("the keys that tell wrong sketches and wrong bodies apart, and what they refuse", () => {
  const takes = (check) => validate(lesson([step({ check, task: "Do it." })]));
  const say = "It belongs on the other side.";
  const sketch = (more) => ({ kind: "sketch", ...more });
  const bodies = (more) => ({ kind: "bodies", ...more });
  const feature = (more) => ({ kind: "feature", type: "BoxFeature", ...more });
  const line = [[0, 0], [0, 50]];
  for (const check of [
    sketch({ center: { at: [10, null], tolerance: 2, say } }),
    sketch({ points: [[0, 40]], points_tolerance: 3 }),
    sketch({ outline: { arcs: true, right: { min: 15 }, say } }),
    sketch({ outline: { arcs: "whole", top: { min: 45 }, say } }),
    sketch({ loose_ends: { equals: 2 } }),
    sketch({ plane: "XY", tilt: 45 }),
    sketch({ size_on: { size: 50, line, tolerance: 5, say } }),
    bodies({ body: 2, center_of_mass: { at: [null, null, 9], tolerance: 1 } }),
    bodies({ body: "Body2", volume_mm3: { value: 5, tolerance: 1 } }),
    bodies({ volume_by: { value: -20.5, tolerance: 0.5 } }),
    feature({ inputs: { Length: 18, Width: "width", Y: { uses: "width" } } }),
    feature({ sits: { at: { position: [30, 5, null] }, toward: { hook: [0, -1, 0] }, tolerance: 3, say } }),
    feature({ chosen: { values: { direction: ["inside", null], tangent_chain: true, path: { equals: 3 } }, say } }),
    { kind: "parameters", units: { angle: "deg" } },
  ]) assert.equal(takes(check), true, JSON.stringify(check));
  for (const check of [
    sketch({ points_tolerance: 3 }),
    sketch({ outline: { arcs: true, say } }),
    sketch({ outline: { arcs: false, right: { min: 15 }, say } }),
    sketch({ tilt: 45 }),
    sketch({ plane: "XY", offset: 5, tilt: 45 }),
    sketch({ size_on: { size: 50, line, say } }),
    bodies({ body: 0 }),
    bodies({ volume_by: { value: 0, tolerance: 1 } }),
    bodies({ volume_by: { value: 5 } }),
    feature({ inputs: { Length: { uses: "2 width" } } }),
    feature({ sits: { say } }),
    feature({ chosen: { values: {}, say } }),
    feature({ chosen: { values: { direction: "inside" } } }),
    feature({ chosen: { values: { thickness: 3 }, say } }),
  ]) assert.equal(takes(check), false, JSON.stringify(check));
});
