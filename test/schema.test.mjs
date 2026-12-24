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

test("the keys for joints, balloons, dimensions and cuts", () => {
  const ok = (check) => validate(lesson([step({ task: "Do it.", check })]));
  const joint = (extra) => ({ kind: "assembly", joints: [{ type: "revolute", ...extra }] });
  assert.equal(ok(joint({ parts: ["Body1", "Body2"], first: "Body1", axis: { along: "Z", through: [0, 0, null] }, say: "Pick the arm second." })), true);
  assert.equal(ok(joint({ at: [0, 0, 6], tolerance: 0.5 })), true);
  assert.equal(ok(joint({ parts: ["Body1"] })), false);
  assert.equal(ok(joint({ axis: { along: "z" } })), false);
  assert.equal(ok(joint({ say: "no period at the end" })), false);
  assert.equal(ok({ kind: "assembly", links: [{ joints: ["Small pivot", "Large pivot"], ratio: -0.5 }] }), true);
  assert.equal(ok({ kind: "assembly", links: [{ joints: ["Small pivot"] }] }), false);
  assert.equal(ok({ kind: "parameters", units: { angle: "deg" } }), true);
  assert.equal(ok({ kind: "parameters", units: { angle: "degrees" } }), false);
  const drawing = (extra) => ({ kind: "drawing", ...extra });
  assert.equal(ok(drawing({ balloons_on: { Body1: { equals: 1 } }, balloon_rows: { 1: { min: 1, say: "The base has no number." } } })), true);
  assert.equal(ok(drawing({ balloon_rows: { one: { min: 1 } } })), false);
  assert.equal(ok(drawing({ dimensions_in: { Front: { min: 2 } }, sizes: [{ value: 40, way: "across", in: ["Front", "Above Front"] }, { value: 60, unit: "deg", in: "Front" }] })), true);
  assert.equal(ok(drawing({ sizes: [{ way: "across" }] })), false);
  assert.equal(ok(drawing({ sections: [{ of: "Front", line: "level", place: { up: { min: 0.1, max: 0.4 } } }], details: [{ of: "Front", larger: 3 }] })), true);
  assert.equal(ok(drawing({ sections: [{ of: "Front", place: { up: { min: 10, max: 40 } } }] })), false);
  assert.equal(ok(drawing({ sections: [{ line: "level" }] })), false);
});
