import { test } from "node:test";
import assert from "node:assert/strict";
import { featureRefs, resolveFeatures, resolveViews, viewRefs } from "../presenter/lib/session.mjs";

const drawing = { sheets: [{ views: [{ id: "a1", label: "Front" }, { id: "b2", label: "Above Front" }] }, { views: [{ id: "c3", label: "Section of Above Front" }] }] };

test("view refs: labels are found anywhere in params", () => {
  assert.deepEqual(viewRefs({ parent: { $view: "Front" }, list: [{ view: { $view: "Section of Above Front" } }], n: 2 }), ["Front", "Section of Above Front"]);
  assert.deepEqual(viewRefs({ parent: "a1", at: { $view: "Front", x: 1 } }), []);
});

test("view refs: each label becomes its view's id, on any sheet", () => {
  const params = { parent: { $view: "Above Front" }, list: [{ $view: "Section of Above Front" }], line: { kind: "full" } };
  assert.deepEqual(resolveViews(params, drawing), { parent: "b2", list: ["c3"], line: { kind: "full" } });
});

test("view refs: a label the drawing lacks is an error", () => {
  assert.throws(() => resolveViews({ view: { $view: "Detail A" } }, drawing), /no view labeled Detail A/);
});

test("feature refs: a step in History is found by its place, whatever its id", () => {
  // The third step was undone and made again, so its id is 5.
  const params = { sketch: { $feature: 3 }, features: [{ $feature: "3" }, { $feature: "1" }], distance: 3 };
  assert.deepEqual(featureRefs(params), [3, 3, 1]);
  assert.deepEqual(resolveFeatures(params, [1, 2, 5]), { sketch: 5, features: ["5", "1"], distance: 3 });
  assert.throws(() => resolveFeatures({ sketch: { $feature: 4 } }, [1, 2, 5]), /History has no step 4/);
});
