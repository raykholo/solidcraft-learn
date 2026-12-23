import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluate } from "../presenter/lib/checks.mjs";

const cases = JSON.parse(readFileSync(new URL("./check-cases.json", import.meta.url), "utf8"));
for (const c of cases) {
  test(`shared checker case: ${c.name}`, () => {
    const snapshot = { ...c.snapshot, camera: c.camera ?? null };
    const base = c.base_sketch
      ? { inspect: { active_sketch: 1 }, sketches: [{ id: 1, curves: c.base_sketch }] }
      : c.base_volume !== null || c.base_camera
      ? { inspect: { bodies: [{ volume_mm3: c.base_volume ?? 0 }] }, camera: c.base_camera ?? null }
      : null;
    assert.deepEqual(evaluate(c.check, snapshot, base), c.expect);
  });
}
