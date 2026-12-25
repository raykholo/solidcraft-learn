import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drawnReads } from "../presenter/lib/checks.mjs";
import { sheetMarks } from "../presenter/lib/session.mjs";

for (const c of JSON.parse(readFileSync(new URL("./sheet-marks.json", import.meta.url), "utf8"))) {
  test(`shared sheet case: ${c.name}`, () => {
    for (const scene of c.scenes) sheetMarks(c.drawing, scene);
    const views = c.drawing.sheets.flatMap((s) => s.views);
    for (const [id, want] of Object.entries(c.expect)) {
      const { box, mark, status } = views.find((v) => v.id === id);
      assert.deepEqual({ box, mark, status }, { box: want.box, mark: want.mark, status: want.status });
    }
  });
}

test("a drawing is read further only for a check that asks", () => {
  const none = { bom: false, sizes: false, marks: false };
  assert.deepEqual(drawnReads(undefined), none);
  assert.deepEqual(drawnReads({ kind: "drawing", dimensions: { min: 1 }, balloon_rows: { 1: { min: 1 } } }), none);
  assert.deepEqual(drawnReads({ kind: "assembly", joints: [{ type: "rigid", parts: ["A", "B"] }] }), none);
  assert.deepEqual(drawnReads({ all: [{ kind: "drawing", balloons_on: { A: { min: 1 } } }, { any: [{ kind: "drawing", sizes: [{ value: 4 }] }] }] }), { bom: true, sizes: true, marks: false });
  assert.deepEqual(drawnReads({ kind: "drawing", sections: [{ of: "Front" }] }), { ...none, marks: true });
});
