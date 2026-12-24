// The cases for lessons 31 to 50 (tools/cases) read as data, without SolidCraft: a case for every checked step,
// nothing misspelled, nothing in two files. A misspelled command would count as "refused" when the cases are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";
import { placeRefs, viewRefs } from "../presenter/lib/session.mjs";
import { commandsUsed } from "../tools/commands-used.mjs";
import { MISTAKES as OLD_MISTAKES } from "../tools/mistakes.mjs";
import { OTHER_WAYS as OLD_WAYS } from "../tools/other-ways.mjs";
import { MISTAKES } from "../tools/cases/mistakes-31-50.mjs";
import { OTHER_WAYS } from "../tools/cases/other-ways-31-50.mjs";

const all = loadLessons();
const lessons = all.filter((l) => l.number >= 31 && l.number <= 50);
const files = [["mistakes", MISTAKES, OLD_MISTAKES], ["other ways", OTHER_WAYS, OLD_WAYS]];
// The same steps tools/break-lessons.mjs plays: it has no camera.
const checked = (step) => step.check && !step.auto && step.demo?.some((a) => a.command) && !/^camera/.test(step.check.kind ?? "");
const pairs = (table) => Object.entries(table).flatMap(([lesson, steps]) => Object.entries(steps).map(([step, cases]) => [lesson, step, cases]));
const played = (table) => pairs(table).flatMap(([lesson, step, cases]) => (typeof cases === "string" ? [] : Object.entries(cases).map(([label, demo]) => ({ where: `${lesson} ${step}: ${label}`, lesson, step, demo }))));

for (const [name, table, old] of files) {
  test(`${name}: every checked step of lessons 31 to 50 is covered`, () => {
    const absent = lessons.flatMap((l) => l.steps.filter(checked).filter((s) => !table[l.id]?.[s.id] && !old[l.id]?.[s.id]).map((s) => `${l.id} ${s.id}`));
    assert.deepEqual(absent, []);
  });

  test(`${name}: every entry names a checked step, and one the old file doesn't have`, () => {
    for (const [lesson, step, cases] of pairs(table)) {
      const found = lessons.find((l) => l.id === lesson)?.steps.find((s) => s.id === step);
      assert.ok(found && checked(found), `${lesson} ${step} is no checked step`);
      assert.equal(old[lesson]?.[step], undefined, `${lesson} ${step} is in both files`);
      if (typeof cases === "string") assert.ok(name === "other ways" && cases.length > 10, `${lesson} ${step}`);
      else assert.ok(Object.keys(cases).length > 0, `${lesson} ${step} is empty`);
    }
  });

  test(`${name}: every case is a list of known commands, and not the demo itself`, () => {
    const known = commandsUsed(all, { next: true });
    for (const table of [OLD_MISTAKES, OLD_WAYS]) for (const { demo } of played(table)) for (const [command] of demo) known.add(command);
    for (const { where, lesson, step, demo } of played(table)) {
      assert.ok(Array.isArray(demo) && demo.length > 0, where);
      for (const [command, params] of demo) {
        assert.ok(known.has(command), `${where}: ${command}`);
        assert.ok(params !== null && typeof params === "object" && !Array.isArray(params), where);
      }
      const shown = lessons.find((l) => l.id === lesson).steps.find((s) => s.id === step).demo.filter((a) => a.command).map(({ command, params }) => [command, params ?? {}]);
      assert.notDeepEqual(demo, shown, `${where} is what the demo does`);
    }
  });

  test(`${name}: views and steps in History are named as they exist`, () => {
    for (const { where, demo } of played(table)) {
      for (const [, params] of demo) {
        for (const label of viewRefs(params)) assert.ok(["Front", "Above Front", "Right of Front"].includes(label), `${where}: ${label}`);
        for (const place of [...placeRefs(params), ...placeRefs(params, "$part")]) assert.ok(Number.isInteger(place) && place > 0, where);
      }
    }
  });

  // SolidCraft takes a text such as "2+2" for most lengths, but not for these.
  test(`${name}: sizes that must be plain numbers are`, () => {
    const plain = { "gear.insert": ["module", "teeth", "face_width", "bore_diameter"], "parts.fastener": ["length"], "parts.resize": ["length"], "explode.create": ["scale"], "drawing.view.break": ["angle_rad"] };
    for (const { where, demo } of played(table)) {
      for (const [command, params] of demo) for (const key of plain[command] ?? []) if (key in params) assert.equal(typeof params[key], "number", `${where}: ${key}`);
    }
  });
}

// The cures LANE-NOTES.md proposes, on designs made up for this: each must refuse the wrong one and accept the right one.
const body = (min, max, center_of_mass, volume_mm3 = 100) => ({ bbox: { min, max }, center_of_mass, volume_mm3 });
const ok = (check, snap) => evaluate(check, { inspect: {}, sketches: [], ...snap }, null).ok;
const solid = (check, ...bodies) => ok({ kind: "bodies", ...check }, { inspect: { bodies } });

test("a box says on which side of the sheet a plate lies", () => {
  const check = { boxes: [{ min: [0, 0, 0], max: [9, 7, 2] }], tolerance: 0.1 };
  assert.equal(solid(check, body([0, 0, 0], [9, 7, 2])), true);
  assert.equal(solid(check, body([0, 0, -2], [9, 7, 0])), false);
  assert.equal(solid(check, body([0, 0, -1], [9, 7, 1])), false);
});

test("a flat box tells the bottom lid from the top one", () => {
  const walls = body([0, 0, 0], [9, 7, 5], null, 0);
  const check = { boxes: [{ min: [0, 0, 0], max: [9, 7, 0] }], tolerance: 0.02 };
  assert.equal(solid(check, walls, body([0, 0, 0], [9, 7, 0], null, 0)), true);
  assert.equal(solid(check, walls, body([0, 0, 5], [9, 7, 5], null, 0)), false);
  assert.equal(solid(check, walls, body([0, 0, 0], [9, 0, 5], null, 0)), false);
});

test("the balance point tells a box open at the top from one open at the bottom", () => {
  const check = { center_of_mass: { at: [4.5, 3.5, 1.8], tolerance: 0.01, say: "Open it at the top." } };
  assert.equal(solid(check, body([0, 0, 0], [9, 7, 5], [4.5, 3.5, 1.8])), true);
  assert.equal(solid(check, body([0, 0, 0], [9, 7, 5], [4.5, 3.5, 3.2])), false);
});

test("the middle of a tangent arc tells it from another arc between the same ends", () => {
  const check = { kind: "sketch", points: [[2, 2], [8, 2], [8, 2], [12, 6], [8, 6]] };
  const drawn = (center_at) => ({ sketches: [{ id: 1, curves: [{ id: "l1", type: "line", start_at: [2, 2], end_at: [8, 2] }, { id: "a1", type: "arc", start_at: [8, 2], end_at: [12, 6], center_at, radius: 4 }] }] });
  assert.equal(ok(check, drawn([8, 6])), true);
  assert.equal(ok(check, drawn([7, 7])), false);
});

test("a canceled second sketch leaves the first one, and its height tells them apart", () => {
  const circle = (id, z) => ({ id, plane: { origin: [0, 0, z], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }, curves: [{ id: "c1", type: "circle", center_at: [0, 0], radius: 3 }] });
  const check = { all: [{ kind: "sketch_open", open: false }, { kind: "sketch", newest: true, plane: "XY", offset: 25, circles: { equals: 1 } }] };
  assert.equal(ok(check, { sketches: [circle(1, 0), circle(3, 25)] }), true);
  assert.equal(ok(check, { sketches: [circle(1, 0)] }), false);
});

test("a roomy hole place still tells the end of a plate from its middle", () => {
  const check = { kind: "holes", holes: [{ center: [10, 12], diameter: 4 }], tolerance: 7 };
  const drilled = (...holes) => ({ holes: { holes: holes.map(([x, y, z]) => ({ center: [x, y, z], diameter: 4 })) } });
  assert.equal(ok(check, drilled([14, 9, 3])), true);
  assert.equal(ok(check, drilled([30, 12, 3])), false);
});

test("a hole's height tells the one in the upper plate from the one below it", () => {
  const check = { kind: "holes", holes: [{ center: [0, 0, 8], diameter: 3 }], tolerance: 0.1 };
  const lower = { center: [0, 0, 4], diameter: 3 };
  assert.equal(ok(check, { holes: { holes: [lower, { center: [0, 0, 8], diameter: 3 }] } }), true);
  assert.equal(ok(check, { holes: { holes: [lower, { center: [-5, -4, 8], diameter: 3 }] } }), false);
});

test("two saved views are both off only when none is shown", () => {
  const check = { all: ["Low", "High"].map((name) => ({ kind: "exploded_view", name, shown: false })) };
  const explode = (shown) => ({ explode: { shown, views: [{ id: 1, name: "Low" }, { id: 2, name: "High" }] } });
  assert.equal(ok(check, explode(null)), true);
  assert.equal(ok(check, explode(1)), false);
  assert.equal(ok(check, explode(2)), false);
});
