import { test } from "node:test";
import assert from "node:assert/strict";
import { placeRefs, resolvePlaces, resolveViews, viewRefs } from "../presenter/lib/session.mjs";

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
  assert.deepEqual(placeRefs(params), [3, 3, 1]);
  assert.deepEqual(resolvePlaces(params, [1, 2, 5]), { sketch: 5, features: ["5", "1"], distance: 3 });
  assert.throws(() => resolvePlaces({ sketch: { $feature: 4 } }, [1, 2, 5]), /History has no step 4/);
  const row = { values: { "param:width": "6 mm", "suppress:$feature:3": true } };
  assert.deepEqual(placeRefs(row), [3]);
  assert.deepEqual(resolvePlaces(row, [1, 2, 5]), { values: { "param:width": "6 mm", "suppress:5": true } });
  assert.deepEqual(resolvePlaces({ edge: { path: [{ $part: 2 }] } }, [4, 6], "$part"), { edge: { path: [6] } });
});
