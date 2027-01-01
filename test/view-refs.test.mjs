import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { faceBodies, placeRefs, resolveFaces, resolvePlaces, resolveViews, viewRefs } from "../presenter/lib/session.mjs";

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

test("face refs: a face is found by its point, whatever number this version gives it", () => {
  const faces = (end, top) => [
    { index: end, plane_normal: [1, 0, 0], centroid: [0, 0, 0] },
    { index: 3, plane_normal: null, centroid: [100, 19, 19] },
    { index: 4, plane_normal: [0, 0, 1], centroid: [900, 0, 20] },
    { index: top, plane_normal: [0, 0, 1], centroid: [110, 0, 20] },
  ];
  const params = { supports: [{ face: [100, 0, 20], body: "Tube", index: "$face" }, { face: [0, 18, 0], body: "Tube", index: "$face" }], leg1: 60 };
  assert.deepEqual(faceBodies(params), ["Tube"]);
  assert.deepEqual(faceBodies({ faces: [[1, 2, 3]], index: 2 }), []);
  for (const [end, top] of [[1, 17], [0, 10]]) {
    const found = resolveFaces(params, { Tube: faces(end, top) });
    assert.deepEqual(found.supports.map((s) => s.index), [top, end]);
    assert.equal(found.leg1, 60);
  }
  assert.throws(() => resolveFaces({ face: [5, 5, 5], body: "Tube", index: "$face" }, { Tube: faces(1, 17) }), /no flat face at 5, 5, 5/);
});

test("no lesson or case names a face by its number", () => {
  const files = ["content/lessons", "tools/cases"].flatMap((d) => fs.readdirSync(d).map((f) => `${d}/${f}`)).concat("tools/other-ways.mjs", "tools/mistakes.mjs");
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /"?face"?: \[[^\]]*\],\s*"?body"?: [^,]*,\s*"?index"?: \d/, f);
});
