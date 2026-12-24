// The cases for lessons 11 to 88 (tools/cases): they name real steps, use only commands known from the lessons, and
// leave no step out. Then, with made-up designs, that the changes LANE-NOTES.md proposes tell wrong work from right.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";
import { MISTAKES, OTHER_WAYS, merge } from "../tools/cases/index.mjs";
import { MISTAKES as MORE } from "../tools/cases/mistakes-more.mjs";
import { MISTAKES as OLD_MISTAKES } from "../tools/mistakes.mjs";
import { OTHER_WAYS as OLD_WAYS } from "../tools/other-ways.mjs";

const lessons = new Map(loadLessons().map((l) => [l.id, l]));
const step = (lesson, id) => lessons.get(lesson)?.steps.find((s) => s.id === id);
// The same steps tools/break-lessons.mjs plays: a camera can't be judged without a window.
const READS = /^(document\.inspect|sketch\.inspect|inspect\.|view\.|drawing\.(inspect|status|list|open)$|.*\.list$|assembly\.(mass_properties|bom)$|browser\.|config\.table$)/;
const edits = (a) => Boolean(a.command) && !READS.test(a.command);
const judged = (s) => Boolean(s.check) && !s.auto && Boolean(s.demo?.some(edits)) && !/^camera/.test(s.check.kind ?? "");
/** Every case of a table: [where, lesson id, step id, demo]. */
const cases = (table) =>
  Object.entries(table).flatMap(([lesson, steps]) =>
    Object.entries(steps).flatMap(([id, own]) => (typeof own === "string" ? [] : Object.entries(own).map(([label, demo]) => [`${lesson}/${id}: ${label}`, lesson, id, demo]))));

// Any dimension counts in these steps, so no plausible wrong one is refused: see LANE-NOTES.md.
const NO_MISTAKE = { "first-drawing": ["length", "width", "dimensions", "thickness"] };

test("every case names a step that is judged", () => {
  const unknown = [MISTAKES, OTHER_WAYS].flatMap((t) => Object.entries(t).flatMap(([l, steps]) => Object.keys(steps).filter((id) => !step(l, id) || !judged(step(l, id))).map((id) => `${l}/${id}`)));
  assert.deepEqual(unknown, []);
});

test("lessons 11 to 88 have a wrong answer and another right way for every judged step", () => {
  const gaps = [];
  for (const l of lessons.values()) {
    if (l.number < 11 || l.number > 88) continue;
    for (const { id } of l.steps.filter(judged)) {
      if (!OLD_MISTAKES[l.id]?.[id] && !MISTAKES[l.id]?.[id] && !NO_MISTAKE[l.id]?.includes(id)) gaps.push(`${l.id}/${id}: no wrong answer`);
      if (!OLD_WAYS[l.id]?.[id] && !OTHER_WAYS[l.id]?.[id]) gaps.push(`${l.id}/${id}: no other right way`);
    }
  }
  assert.deepEqual(gaps, []);
});

test("no label here hides one of the older files", () => {
  const twice = (table, old) => cases(table).filter(([, l, id, demo]) => Object.entries(old[l]?.[id] ?? {}).some(([label]) => table[l][id][label] === demo)).map(([where]) => where);
  assert.deepEqual([...twice(MISTAKES, OLD_MISTAKES), ...twice(OTHER_WAYS, OLD_WAYS)], []);
});

test("only commands and parameters that a lesson or an older case uses", () => {
  const known = new Map();
  const learn = (command, params) => {
    if (!known.has(command)) known.set(command, new Set());
    for (const key of Object.keys(params ?? {})) known.get(command).add(key);
    // A step changed in History: what it takes there, its own command takes too.
    if (command === "timeline.redefine" && params?.command) learn(params.command, params.params);
  };
  for (const l of lessons.values()) for (const a of [...(l.setup?.actions ?? []), ...l.steps.flatMap((s) => s.demo ?? [])]) if (a.command) learn(a.command, a.params);
  for (const [, , , demo] of [...cases(OLD_MISTAKES), ...cases(OLD_WAYS)]) for (const [command, params] of demo) learn(command, params);
  const odd = [...cases(MISTAKES), ...cases(OTHER_WAYS)].flatMap(([where, , , demo]) =>
    demo.flatMap(([command, params]) => (known.has(command) ? Object.keys(params).filter((k) => !known.get(command).has(k)).map((k) => `${where}: ${command} ${k}`) : [`${where}: ${command}`])));
  assert.deepEqual(odd, []);
});

test("no case is just what the lesson shows", () => {
  const same = [...cases(MISTAKES), ...cases(OTHER_WAYS)].filter(([, l, id, demo]) => JSON.stringify(demo) === JSON.stringify(step(l, id).demo.filter(edits).map((a) => [a.command, a.params ?? {}])));
  assert.deepEqual(same.map(([where]) => where), []);
});

test("merging keeps every case, and an answer wins over a text", () => {
  const a = { one: { first: { x: 1 }, second: "none" } };
  const b = { one: { first: { y: 2 }, second: { z: 3 } }, two: { third: "none" } };
  const both = { one: { first: { x: 1, y: 2 }, second: { z: 3 } }, two: { third: "none" } };
  assert.deepEqual(merge(a, b), both);
  assert.deepEqual(merge(b, a), { one: { first: { y: 2, x: 1 }, second: { z: 3 } }, two: { third: "none" } });
  assert.deepEqual(a, { one: { first: { x: 1 }, second: "none" } }, "the tables themselves stay as they are");
  assert.ok(cases(MORE).every(([, l, id, demo]) => Object.values(MISTAKES[l][id]).includes(demo)));
});

// ---- Made-up designs ----
const FLAT = { origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 1, 0] };
const flatAt = (z) => ({ ...FLAT, origin: [0, 0, z] });
const LEANING = { ...FLAT, y_dir: [0, Math.SQRT1_2, Math.SQRT1_2] };
const line = (start_at, end_at) => ({ type: "line", start_at, end_at });
const arc = (start_at, end_at, center_at, radius) => ({ type: "arc", start_at, end_at, center_at, radius });
const circle = (center_at, radius) => ({ type: "circle", center_at, radius });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p, i, all) => line(p, all[(i + 1) % 4]));
const sketch = (plane, curves, profiles = 1) => ({ plane, curves: curves.map((c, i) => ({ id: `c${i}`, ...c })), profiles: Array.from({ length: profiles }, (_, index) => ({ index })), constraints: [] });

const parts = (check) => check.all ?? [check];
/** A design with the steps in History and the amount of material a check asks for; the rest is as given. */
function design(check, { sketches = [], open = false, boxes = [], center }) {
  const wanted = parts(check);
  const timeline = wanted.filter((c) => c.kind === "feature").flatMap((c) => Array.from({ length: c.count?.equals ?? 1 }, () => ({ type: c.type })));
  const volume = wanted.find((c) => c.volume_mm3)?.volume_mm3.value ?? 0;
  const list = sketches.map((s, i) => ({ id: i + 1, ...s }));
  return {
    inspect: {
      active_sketch: open ? list.length : null,
      timeline: timeline.map((f, i) => ({ id: i + 1, ...f })),
      bodies: boxes.map(([min, max]) => ({ bbox: { min, max }, volume_mm3: volume / boxes.length, center_of_mass: center })),
    },
    sketches: list,
    definitions: [],
  };
}

function tells(lesson, id, cure, right, wrongs) {
  const { check } = step(lesson, id);
  const cured = { all: [...parts(check), cure] };
  const where = `${lesson}/${id}`;
  assert.deepEqual(evaluate(cured, design(check, right)), { ok: true, missing: [] }, `${where}: right work`);
  for (const [label, wrong] of Object.entries(wrongs)) {
    assert.equal(evaluate(cured, design(check, wrong)).ok, false, `${where}: ${label}`);
    // The rest of the check has nothing against it, or the case would say nothing about the cure.
    const others = parts(check).filter((c) => c.kind === "feature" || c.kind === "sketch_open");
    if (others.length) assert.equal(evaluate({ all: others }, design(check, wrong)).ok, true, `${where}: ${label}: refused for another reason`);
  }
}

test("where the first part sits tells wrong places from the right one", () => {
  const places = [
    ["sweep-handle", "base", [[-20, -5, -4], [20, 5, 0]], [[-20, -5, 0], [20, 5, 4]], [[-5, -20, -4], [5, 20, 0]]],
    ["capstone-stand", "width", [[0, -60, 0], [70, 0, 90]], [[0, 0, 0], [70, 60, 90]], [[0, -30, 0], [70, 30, 90]]],
    ["draft-and-split", "blank", [[-20, -15, 0], [20, 15, 20]], [[-20, -15, -20], [20, 15, 0]], [[-20, -15, -10], [20, 15, 10]]],
    ["move-copy-scale", "block", [[0, 0, 0], [20, 10, 5]], [[-10, -5, 0], [10, 5, 5]], [[0, 0, 0], [10, 20, 5]]],
    ["ribs-and-webs", "bracket", [[0, -15, 0], [40, 15, 40]], [[0, -30, 0], [40, 0, 40]]],
    ["slots-and-polygons", "plate", [[-50, -50, 0], [50, 50, 4]], [[-50, -50, -4], [50, 50, 0]], [[-50, -50, -2], [50, 50, 2]]],
    ["text-and-emboss", "plate", [[-40, -20, 0], [40, 20, 3]], [[-40, -20, -3], [40, 20, 0]]],
    ["fasteners", "lower-plate", [[-15, -10, 0], [15, 10, 3]], [[-15, -10, -3], [15, 10, 0]], [[-15, -10, -1.5], [15, 10, 1.5]]],
    ["materials-and-mass", "sample-1", [[0, 0, 0], [20, 10, 5]], [[0, 0, -5], [20, 10, 0]]],
    ["first-drawing", "plate", [[0, 0, 0], [60, 40, 6]], [[0, 0, 0], [40, 60, 6]], [[-30, -20, 0], [30, 20, 6]]],
    ["interference", "plate", [[-15, -15, 0], [15, 15, 8]], [[0, 0, 0], [30, 30, 8]], [[-15, 0, 0], [15, 30, 8]]],
    ["detail-break-views", "bar", [[0, 0, 0], [240, 16, 4]], [[0, 0, 0], [16, 240, 4]]],
  ];
  for (const [lesson, id, right, ...wrongs] of places) {
    tells(lesson, id, { kind: "bodies", boxes: [{ min: right[0], max: right[1] }] }, { boxes: [right] }, Object.fromEntries(wrongs.map((w, i) => [`wrong place ${i + 1}`, { boxes: [w] }])));
  }
});

test("the balance point tells which side of the part was changed", () => {
  const round = [[0, 0, 0], [40, 30, 20]];
  const cup = [[0, 0, 0], [60, 40, 20]];
  tells("variable-fillets", "variable-round", { kind: "bodies", center_of_mass: { at: [19.962, 15.087, 9.944], tolerance: 0.02, say: "no" } }, { boxes: [round], center: [19.962, 15.087, 9.944] }, {
    "the other end": { boxes: [round], center: [20.038, 15.087, 9.944] },
    "the back": { boxes: [round], center: [19.962, 14.913, 9.944] },
    "the bottom": { boxes: [round], center: [19.962, 15.087, 10.056] },
  });
  tells("molded-part-features", "shell", { kind: "bodies", center_of_mass: { at: [null, null, 6.902], tolerance: 0.01, say: "no" } }, { boxes: [cup], center: [30, 20, 6.9016] }, { "open at the bottom": { boxes: [cup], center: [30, 20, 13.0984] } });
});

test("a finished sketch that isn't this step's is told from the one that is", () => {
  const plate = sketch(FLAT, rect(-10, -10, 10, 10));
  const boss = sketch(flatAt(8), rect(-4, -4, 4, 4));
  tells("construction-planes", "finish-boss", { kind: "sketch", newest: true, plane: "XY", offset: 8, points: [[-4, -4], [4, 4]] }, { sketches: [plate, boss] }, { canceled: { sketches: [plate] } });
  tells("construction-planes", "finish-cut", { kind: "sketch", newest: true, points: [[-2, -20], [2, 20]] }, { sketches: [plate, boss, sketch(LEANING, rect(-2, -20, 2, 20))] }, { canceled: { sketches: [plate, boss] } });
  const lower = sketch(FLAT, [circle([0, 0], 10)]);
  const upper = sketch(flatAt(40), [circle([0, 0], 10)]);
  tells("guided-lofts", "finish-upper", { kind: "sketch", newest: true, plane: "XY", offset: 40 }, { sketches: [lower, upper] }, { canceled: { sketches: [lower] } });
});

test("how high the strip reaches tells a leaning sheet from a level or upright one", () => {
  const strip = rect(-2, -20, 2, 20);
  tells("construction-planes", "cut-outline", { kind: "sketch", active: true, outline: { height: { min: 28.28, max: 28.29 }, say: "no" } }, { sketches: [sketch(LEANING, strip)], open: true }, {
    level: { sketches: [sketch(FLAT, strip)], open: true },
    upright: { sketches: [sketch({ ...FLAT, y_dir: [0, 0, 1] }, strip)], open: true },
  });
});

test("a place named twice asks for two ends that meet", () => {
  const front = { origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 0, 1] };
  const leg = line([-15, 0], [-15, 20]);
  const top = arc([15, 20], [-15, 20], [0, 20], 15);
  const open = (...curves) => ({ sketches: [sketch(front, curves, 0)], open: true });
  tells("sweep-handle", "round-top", { kind: "sketch", active: true, radii: [15], points: [[-15, 20], [-15, 20], [15, 20]] }, open(leg, top), { "from the foot": open(leg, arc([15, 20], [-15, 0], [20 / 3, 0], 65 / 3)) });
  tells("sweep-handle", "second-leg", { kind: "sketch", active: true, points: [[-15, 20], [-15, 20], [15, 20], [15, 20], [15, 0]] }, open(leg, top, line([15, 20], [15, 0])), {
    "from the left foot": open(leg, top, line([-15, 0], [15, 0])),
    "beside the end": open(leg, top, line([14, 20], [15, 0])),
  });
});
