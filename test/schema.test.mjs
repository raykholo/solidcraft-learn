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

test("a box, a hole and an exploded view may have the lesson's own words", () => {
  const checked = (check) => validate(lesson([step({ task: "Do it.", check })]));
  const all = (say) => [
    { kind: "bodies", boxes: [{ min: [0, 0, 0], max: [1, 1, 1], ...say }] },
    { kind: "holes", holes: [{ center: [0, 0], diameter: 4, ...say }] },
    { kind: "exploded_view", name: "Lift", moves: { Cap: [0, 0, 5] }, ...say },
  ];
  for (const check of all({})) assert.equal(checked(check), true, check.kind);
  for (const check of all({ say: "The cap goes up." })) assert.equal(checked(check), true, check.kind);
  // Whole sentences, not too short, and short enough to stand after "Not quite."
  for (const say of ["The cap goes up", "No.", `${"far ".repeat(60)}up.`]) {
    for (const check of all({ say })) assert.equal(checked(check), false, `${check.kind}: ${say}`);
  }
});
