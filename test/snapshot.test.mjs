// What a look at the design in the running app reads: enough for the step's check to say yes, and nothing slow it doesn't ask for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkReads, evaluate } from "../presenter/lib/checks.mjs";
import { snapshotWith } from "../presenter/lib/session.mjs";

/** An app that answers from `replies` and writes down what it was asked. config.table answers as SolidCraft does: rows have values only in the full reply. */
function app(replies = {}) {
  const asked = [];
  const execute = async (command, params) => {
    asked.push(command);
    if (command === "config.table") {
      const row = { name: "Wide", ...(params.reply === "short" ? {} : { values: { "param:width": "80 mm" } }) };
      return { active: "Wide", rows: [row] };
    }
    const reply = replies[command];
    return (typeof reply === "function" ? reply(params) : reply) ?? {};
  };
  return { asked, look: (check) => snapshotWith(execute, null, checkReads(check)) };
}

test("a configuration's values are read, so a right one passes", async () => {
  const check = { kind: "parameters", config_rows: ["Wide"], config_values: { Wide: { width: 80 } } };
  assert.deepEqual(evaluate(check, await app().look(check), null), { ok: true, missing: [] });
  const wrong = { ...check, config_values: { Wide: { width: 60 } } };
  assert.equal(evaluate(wrong, await app().look(wrong), null).ok, false);
});

test("slow reads are made only for a check that asks", async () => {
  const slow = ["inspect.interference", "assembly.mass_properties", "sheet.rules", "timeline.inspect"];
  const read = async (check) => {
    const { asked, look } = app({ "document.inspect": { timeline: [{ id: 1, type: "HoleFeature" }] } });
    await look(check);
    return slow.filter((command) => asked.includes(command));
  };
  assert.deepEqual(await read(undefined), []);
  assert.deepEqual(await read({ all: [{ kind: "bodies", count: { equals: 2 } }, { kind: "assembly", joints: [] }, { kind: "feature", type: "HoleFeature" }] }), []);
  assert.deepEqual(await read({ all: [{ kind: "assembly" }, { any: [{ kind: "interference", count: { equals: 0 } }] }] }), ["inspect.interference"]);
  assert.deepEqual(await read({ kind: "materials", bodies: {} }), ["assembly.mass_properties"]);
  assert.deepEqual(await read({ kind: "sheet_rule", name: "Steel" }), ["sheet.rules"]);
  assert.deepEqual(await read({ kind: "feature", type: "HoleFeature", inputs: {} }), ["timeline.inspect"]);
});

test("a check on a step's own settings reads the newest step of that type", async () => {
  const { look } = app({
    "document.inspect": { timeline: [{ id: 1, type: "ConstructionPlane" }, { id: 2, type: "ConstructionPlane" }, { id: 3, type: "Sketch" }] },
    "timeline.inspect": ({ feature }) => ({ id: feature, definition: { plane: { base: { name: feature === 2 ? "XY" : "XZ" } } } }),
  });
  const check = { kind: "feature", type: "ConstructionPlane", from: "XY" };
  assert.deepEqual(evaluate(check, await look(check), null), { ok: true, missing: [] });
});

test("a sheet rule is read, so a right one passes", async () => {
  const { look } = app({ "sheet.rules": { rules: [{ rule: { name: "Steel" }, values: { thickness: 2 } }] } });
  const check = { kind: "sheet_rule", name: "Steel", thickness: 2 };
  assert.deepEqual(evaluate(check, await look(check), null), { ok: true, missing: [] });
});
