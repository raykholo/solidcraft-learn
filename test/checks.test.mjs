import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, planeName, VIEW_ANGLES } from "../presenter/lib/checks.mjs";

const cam = (v, distance = 150) => ({ ...VIEW_ANGLES[v], distance });
const snap = (extra = {}) => ({ inspect: { active_sketch: null, timeline: [], bodies: [] }, sketches: [], camera: null, ...extra });

test("camera_view matches its own view and refuses others", () => {
  assert.equal(evaluate({ kind: "camera_view", view: "front" }, snap({ camera: cam("front") })).ok, true);
  assert.equal(evaluate({ kind: "camera_view", view: "top" }, snap({ camera: cam("front") })).ok, false);
  assert.equal(evaluate({ kind: "camera_view", view: "iso" }, snap({ camera: cam("iso") })).ok, true);
});

test("camera checks cannot be judged without a window", () => {
  assert.equal(evaluate({ kind: "camera_view", view: "front" }, snap()).ok, null);
  assert.equal(evaluate({ all: [{ kind: "camera_view", view: "front" }, { kind: "sketch_open", open: false }] }, snap()).ok, null);
});

test("camera_moved needs the turn or the zoom", () => {
  const base = snap({ camera: cam("front") });
  const turned = snap({ camera: { yaw: 0.6, pitch: 0, distance: 150 } });
  const zoomed = snap({ camera: cam("front", 75) });
  assert.equal(evaluate({ kind: "camera_moved", min_deg: 20 }, turned, base).ok, true);
  assert.equal(evaluate({ kind: "camera_moved", min_deg: 20 }, zoomed, base).ok, false);
  assert.equal(evaluate({ kind: "camera_moved", zoom_ratio: 1.3 }, zoomed, base).ok, true);
});

test("spinning while looking straight down counts as orbiting", () => {
  const base = snap({ camera: cam("top") });
  const spun = snap({ camera: { ...VIEW_ANGLES.top, yaw: 0.7, distance: 150 } });
  assert.equal(evaluate({ kind: "camera_moved", min_deg: 20 }, spun, base).ok, true);
});

test("plane names follow the sketch normal", () => {
  assert.equal(planeName({ origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }), "XY");
  assert.equal(planeName({ origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 0, 1] }), "XZ");
  assert.equal(planeName({ origin: [0, 0, 0], x_dir: [0, 1, 0], y_dir: [0, 0, 1] }), "YZ");
  assert.equal(planeName({ origin: [0, 0, 5], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }), null);
});

test("sketch counts ignore construction curves", () => {
  const sk = {
    id: 1, plane: { origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 1, 0] },
    curves: [{ type: "line" }, { type: "line", construction: true }, { type: "circle" }],
    profiles: [{ index: 0 }], constraints: [{ type: "length", value: 5, param: "d1" }, { type: "horizontal" }],
  };
  const s = snap({ sketches: [sk], inspect: { active_sketch: 1, timeline: [], bodies: [] } });
  assert.equal(evaluate({ kind: "sketch", active: true, lines: { equals: 1 }, circles: { min: 1 } }, s).ok, true);
  assert.equal(evaluate({ kind: "sketch", dimensions: { equals: 1 }, profiles: { equals: 1 } }, s).ok, true);
  const miss = evaluate({ kind: "sketch", plane: "XZ", lines: { min: 3 } }, s);
  assert.equal(miss.ok, false);
  assert.equal(miss.missing.length, 2);
});

test("bodies sums exact volumes", () => {
  const s = snap({ inspect: { timeline: [], bodies: [{ volume_mm3: 1000 }, { volume_mm3: 500 }] } });
  assert.equal(evaluate({ kind: "bodies", count: { equals: 2 }, volume_mm3: { value: 1500, tolerance: 0.5 } }, s).ok, true);
  assert.equal(evaluate({ kind: "bodies", volume_mm3: { value: 1400, tolerance: 0.5 } }, s).ok, false);
});

test("volume_change compares with the start of the step", () => {
  const base = snap({ inspect: { timeline: [], bodies: [{ volume_mm3: 1000 }] } });
  const cut = snap({ inspect: { timeline: [], bodies: [{ volume_mm3: 800 }] } });
  assert.equal(evaluate({ kind: "bodies", volume_change: "less" }, cut, base).ok, true);
  assert.equal(evaluate({ kind: "bodies", volume_change: "more" }, cut, base).ok, false);
  assert.equal(evaluate({ kind: "bodies", volume_change: "less" }, cut, null).ok, null);
});

test("a body that couldn't be measured leaves the change unknown", () => {
  const good = snap({ inspect: { timeline: [], bodies: [{ volume_mm3: 1000 }] } });
  const bad = snap({ inspect: { timeline: [], bodies: [{ volume_mm3: 800 }, { name: "Body2", error: "no" }] } });
  const by = { kind: "bodies", volume_by: { value: -200, tolerance: 1 } };
  assert.equal(evaluate(by, good, bad).ok, null);
  assert.equal(evaluate(by, bad, good).ok, null);
  assert.equal(evaluate({ kind: "bodies", volume_change: "more" }, good, bad).ok, null);
});

test("rolled_back follows the timeline marker", () => {
  const back = snap({ inspect: { timeline: [{ type: "ChamferFeature", rolled_back: true }], bodies: [] } });
  const fwd = snap({ inspect: { timeline: [{ type: "ChamferFeature" }], bodies: [] } });
  assert.equal(evaluate({ kind: "feature", type: "ChamferFeature", rolled_back: true }, back).ok, true);
  assert.equal(evaluate({ kind: "feature", type: "ChamferFeature", rolled_back: true }, fwd).ok, false);
  assert.equal(evaluate({ kind: "feature", type: "ChamferFeature", rolled_back: false }, fwd).ok, true);
});

test("interference fails closed without a complete report", () => {
  const check = { kind: "interference", count: { equals: 0 } };
  assert.equal(evaluate(check, snap()).ok, false);
  assert.equal(evaluate(check, snap({ interference: { interferences: [], unchecked: [] } })).ok, true);
});
test("exploded views match component occurrences, not only distances", () => {
  const check = { kind: "exploded_view", name: "Lift", moves: { Cap: [0, 0, 20] } };
  const design = snap({ components: { components: [{ name: "Cap", occurrences: [{ id: 8 }] }] }, explode: { shown: null, views: [{ name: "Lift", id: 10, moves: [[8, [0, 0, 20]]] }] } });
  assert.equal(evaluate(check, design).ok, true);
  design.explode.views[0].moves[0][0] = 9;
  assert.equal(evaluate(check, design).ok, false);
});

test("drawing counts parts list rows and balloons across sheets", () => {
  const check = { kind: "drawing", parts_list_rows: { equals: 2 }, balloons: { min: 2 } };
  assert.equal(evaluate(check, snap({ drawing: { sheets: [] } })).ok, false);
  assert.equal(evaluate(check, snap({ drawing: {
    parts_lists: [{ ballooned: [{ item: "1" }, { item: "2" }] }],
    sheets: [{ views: [{ balloons: ["a"] }] }, { views: [{ balloons: ["b"] }] }],
  } })).ok, true);
});

test("holes require the requested countersink size and angle", () => {
  const check = { kind: "holes", holes: [{ center: [45, 25, 5], diameter: 4, countersink: { diameter: 8, angle_deg: 90 } }] };
  for (const countersink of [undefined, { diameter: 6, angle_deg: 90 }, { diameter: 8, angle_deg: 82 }, { diameter: 8, angle_deg: 90 }]) {
    const state = snap({ holes: { holes: [{ center: [45, 25, 5], diameter: 4, countersink }] } });
    assert.equal(evaluate(check, state).ok, countersink?.diameter === 8 && countersink?.angle_deg === 90);
  }
});

test("drawing breaks count views across sheets and refuse an unopened drawing", () => {
  const check = { kind: "drawing", broken_views: { equals: 1 } };
  assert.equal(evaluate(check, snap()).ok, false);
  const drawing = { sheets: [{ views: [{ kind: "base", breaks: null }] },
    { views: [{ kind: "base", breaks: { breaks: [{ start: -200, end: -40, gap_mm: 8 }] } }] }] };
  assert.equal(evaluate(check, snap({ drawing })).ok, true);
  drawing.sheets[1].views[0].breaks.breaks = [];
  assert.equal(evaluate(check, snap({ drawing })).ok, false);
});
