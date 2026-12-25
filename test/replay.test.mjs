import assert from "node:assert/strict";
import { test } from "node:test";
import { keepForLater } from "../presenter/lib/replay.mjs";

const after = (...types) => types.reduce((kept, type, n) => keepForLater(kept, { type, n }), []);

test("a page that connects later isn't asked about a new design", () => {
  assert.deepEqual(after("step", "checked", "needs_new_design").map((e) => e.type), ["step", "checked"]);
});

test("only the latest check is kept, and a new step begins the list again", () => {
  assert.deepEqual(after("step", "checked", "hint", "checked"), [{ type: "step", n: 0 }, { type: "hint", n: 2 }, { type: "checked", n: 3 }]);
  assert.deepEqual(after("step", "checked", "restarted").map((e) => e.type), ["step", "checked", "restarted"]);
  for (const type of ["step", "preparing", "lesson"]) assert.deepEqual(after("step", "checked", type), [{ type, n: 2 }]);
});
