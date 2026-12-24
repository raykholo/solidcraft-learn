import { test } from "node:test";
import assert from "node:assert/strict";
import { DESIGN_READS, RECORDED, keyOf, record } from "../tools/record-replies.mjs";
import { loadLessons } from "../presenter/lib/lessons.mjs";

test("a command is looked up by its parameters in the order of their names", () => {
  assert.equal(keyOf({ command: "document.inspect", params: { measure: true, bodies: true, timeline: "summary", sketch_counts: false } }), 'document.inspect {"bodies":true,"measure":true,"sketch_counts":false,"timeline":"summary"}');
  assert.equal(keyOf({ command: "a.b", params: { z: [{ d: 1, c: 2 }], a: null } }), 'a.b {"a":null,"z":[{"c":2,"d":1}]}');
  assert.equal(new Set(DESIGN_READS.map(keyOf)).size, 8);
});

test("a recording has the design before the first step and after each one", () => {
  const drawn = [];
  const session = {
    queue: (actions) => drawn.push(...actions),
    readAll: (reads) => reads.map(({ command }) => (command === "document.inspect" ? { sketches: drawn.map((_, i) => ({ id: i + 1 })), timeline: [{ id: 1, type: "Sketch" }, { id: 7, type: "ExtrudeFeature" }] } : { command, drawn: drawn.length })),
  };
  const made = record({ id: "x", steps: [{ id: "one", demo: [{ command: "sketch.create" }] }, { id: "look" }] }, session);
  assert.equal(made.start['sketch.inspect {"sketch":1}'], undefined);
  assert.equal(made.start['timeline.inspect {"feature":7}'].drawn, 0);
  assert.equal(made.start['timeline.inspect {"feature":1}'], undefined);
  assert.deepEqual(made.steps.map((s) => s.id), ["one", "look"]);
  for (const step of made.steps) assert.equal(step.replies['sketch.inspect {"sketch":1}'].drawn, 1);
});

test("every lesson recorded by default is there", () => {
  const numbers = new Set(loadLessons().map((l) => l.number));
  assert.deepEqual(RECORDED.filter((n) => !numbers.has(n)), []);
});
