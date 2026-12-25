// The arithmetic and the reading of steps behind tools/reach.mjs. No SolidCraft needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../tools/lib/reach.mjs";
import { VIEW_ANGLES } from "../presenter/lib/checks.mjs";

const viewport = [0, 40, 1366, 728];
const camera = (view, more = {}) => ({ target: [0, 0, 0], roll: 0, distance: 100, fov: 0, ...VIEW_ANGLES[view], ...more });
const area = { domain: viewport, obstacles: [[0, 40, 1366, 110], [1100, 150, 250, 400]] };
const near = (a, b, slack = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < slack, `${JSON.stringify(a)} is not ${JSON.stringify(b)}`));
const XZ = { origin: [0, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 0, 1] };

test("the point looked at is in the middle, and right and up are where they should be", () => {
  const middle = [683, 404];
  for (const view of Object.keys(VIEW_ANGLES)) near(R.project(camera(view), viewport, [0, 0, 0]), middle);
  // 728 points show 80 mm: 9.1 points to a millimeter.
  near(R.project(camera("front"), viewport, [10, 0, 20]), [683 + 91, 404 - 182]);
  near(R.project(camera("top"), viewport, [10, 20, 0]), [683 + 91, 404 - 182]);
  near(R.project(camera("right"), viewport, [0, 10, 0]), [683 + 91, 404]);
});

test("in perspective, nearer things are larger and what is behind the eye has no place", () => {
  const front = camera("front", { fov: 0.6 });
  const x = (y) => R.project(front, viewport, [10, y, 0])[0] - 683;
  assert.ok(x(-50) > x(0) && x(0) > x(50));
  assert.equal(R.project(front, viewport, [0, -150, 0]), null);
});

test("a line of sight goes through its point, and through the place it is drawn at", () => {
  for (const fov of [0, 0.6]) {
    const cam = camera("iso", { fov }), p = [12, -7, 5];
    const line = R.sight(cam, p);
    near(line.origin.map((v, i) => v + line.dir[i] * line.depth), p);
    near(R.sightAt(cam, viewport, R.project(cam, viewport, p)).dir, line.dir);
  }
});

test("a face seen from its side is flat, from the front it isn't", () => {
  const dir = R.sight(camera("front"), [0, 0, 0]).dir;
  assert.ok(R.faceAngle(dir, R.ORIGIN_NORMALS.XY) < 1e-4);
  assert.ok(R.faceAngle(dir, R.ORIGIN_NORMALS.XZ) > 89.9);
  assert.ok(R.edgeAngle(dir, [0, 1, 0]) < 1e-4);
  assert.ok(R.edgeAngle(dir, [0, 0, 1]) > 89.9);
});

test("a place is free, covered or outside", () => {
  assert.equal(R.spot([600, 400], area), "free");
  assert.equal(R.spot([600, 100], area), "covered");
  assert.equal(R.spot([600, 152], area), "covered", "right at the edge of the ribbon");
  assert.equal(R.spot([1200, 300], area), "covered");
  assert.equal(R.spot([-5, 400], area), "outside");
  assert.equal(R.spot(null, area), "outside");
});

test("opening a sketch turns the view to face it, with its x to the right", () => {
  const cam = R.faceSketch(camera("iso", { target: [5, 5, 5] }), XZ);
  near(R.basis(cam).back, [0, -1, 0]);
  near(R.basis(cam).right, [1, 0, 0]);
  near(cam.target, [0, 0, 0]);
  assert.equal(cam.distance, 100);
  // Turned a quarter, lying flat.
  const flat = R.faceSketch(camera("iso"), { origin: [0, 0, 30], x_dir: [0, 1, 0], y_dir: [-1, 0, 0] });
  near(R.basis(flat).back, [0, 0, 1]);
  near(R.basis(flat).right, [0, 1, 0]);
  // On a slope, x still runs to the right.
  const k = Math.SQRT1_2;
  const slope = R.faceSketch(camera("iso"), { origin: [0, 0, 0], x_dir: [0, k, k], y_dir: [-1, 0, 0] });
  near(R.basis(slope).right, [0, k, k]);
});

test("a sketch with something drawn is looked at in its middle, and never from nearer", () => {
  const cam = R.faceSketch(camera("iso"), XZ, [[0, 0], [400, 0]]);
  near(cam.target, [200, 0, 0]);
  assert.ok(cam.distance > 100);
  assert.equal(R.faceSketch(camera("iso"), XZ, [[0, 0], [4, 0]]).distance, 100);
});

test("a sketch on a face is looked at where the face was clicked", () => {
  const cam = R.faceSketch(camera("iso"), XZ, [], [7, 0, 9]);
  near(cam.target, [7, 0, 9]);
  near(R.basis(cam).back, [0, -1, 0]);
});

test("a circle reaches to its rim, a line and an arc to their ends", () => {
  const circle = { type: "circle", center_at: [10, 5], radius: 3 };
  assert.deepEqual(R.reachOf([circle]), [[7, 5], [13, 5], [10, 2], [10, 8]]);
  assert.deepEqual(R.reachOf([{ type: "line", start_at: [0, 0], end_at: [4, 1] }]), [[0, 0], [4, 1]]);
  assert.deepEqual(R.reachOf([{ type: "arc", start_at: [0, 0], end_at: [2, 0], center_at: [1, -900] }]), [[0, 0], [2, 0]]);
  assert.deepEqual(R.reachOf(), []);
  // 60 mm across, with the app's margin: 30 / 0.4 * 1.15.
  const cam = R.faceSketch(camera("iso", { distance: 20 }), XZ, [[-30, 0], [30, 0]]);
  assert.ok(Math.abs(cam.distance - 86.25) < 1e-9);
});

test("a slide goes only as far as it must", () => {
  const cam = camera("front"), high = [0, 0, 50];
  const slid = R.slide(cam, viewport, area, [high]);
  assert.equal(R.spot(R.project(cam, viewport, high), area), "outside");
  assert.equal(R.spot(R.project(slid, viewport, high), area), "free");
  // 240 points down, at 9.1 points to a millimeter.
  near(slid.target, [0, 0, 240 / 9.1]);
  assert.equal(slid.distance, cam.distance);
  assert.equal(R.slide(cam, viewport, area, [[0, 0, 0]]), cam, "in sight already");
  assert.equal(R.slide(cam, viewport, area, [[0, 0, -100], [0, 0, 100]]), cam, "both never fit");
});

test("only what lies clearly nearer hides a target", () => {
  const cam = camera("top");
  assert.equal(R.hides(50, 80, cam), true);
  assert.equal(R.hides(79.9, 80, cam), false);
  assert.equal(R.hides(90, 80, cam), false);
  assert.equal(R.hides(null, 80, cam), false);
});

test("a sketch under the pointer has no point of its own: its plane tells how near it is", () => {
  const line = R.sight(camera("top"), [0, 0, 0]);
  const upper = { origin: [0, 0, 30], x_dir: [1, 0, 0], y_dir: [0, 1, 0] };
  const at = R.hoverDepth({ type: "profile", sketch: 3, index: 0 }, line, new Map([[3, upper]]));
  assert.ok(Math.abs(at - (line.depth - 30)) < 1e-6);
  assert.equal(R.hides(at, line.depth, camera("top")), true);
  assert.equal(R.hoverDepth({ type: "profile", sketch: 9 }, line, new Map()), null);
  assert.equal(R.hoverDepth(null, line, new Map()), null);
  assert.ok(Math.abs(R.hoverDepth({ type: "face", point: [0, 0, 10] }, line, new Map()) - (line.depth - 10)) < 1e-6);
});

test("the faces at a point, and the edge between two of them", () => {
  const p = [10, 0, 5];
  const hit = (normal, point = p) => ({ point, normal });
  const two = R.normalsAt(p, [hit([1, 0, 0]), null, hit([1, 0.01, 0]), hit([0, 0, 1]), hit([0, 1, 0], [10, 3, 5])]);
  assert.equal(two.length, 2, "the far one doesn't count, and nearly the same is the same");
  near(R.edgeAlong(two).map(Math.abs), [0, 1, 0]);
  assert.equal(R.edgeAlong([[1, 0, 0]]), null);
  assert.ok(R.feelers(p).length <= 1024, "SolidCraft takes no more in one call");
});

test("a target: off the window first, then hidden, then seen too flat", () => {
  const dir = [0, 1, 0], free = [600, 400];
  const kinds = (mark) => R.judge({ dir, at: free, wants: "face", normals: [], ...mark }, area).map((w) => w.kind);
  assert.deepEqual(kinds({}), []);
  assert.deepEqual(kinds({ at: [600, 60], front: "a lid" }), ["covered"]);
  assert.deepEqual(kinds({ normals: [[0, 0, 1]], front: "a lid" }), ["hidden", "edge-on"]);
  assert.deepEqual(kinds({ normals: [[0, 0, 1], [0, -1, 0]] }), [], "one of its faces is in sight");
  assert.deepEqual(kinds({ wants: "edge", edge: [0, 1, 0], normals: [[1, 0, 0], [0, 0, 1]] }), ["end-on"]);
  assert.deepEqual(kinds({ wants: "edge", edge: [1, 0, 0], normals: [[0, -1, 0], [0, 0, 1]] }), []);
});

test("two targets too close together, but not one named twice", () => {
  const mark = (x, name) => ({ at: [x, 400], ring: { world: [name, 0, 0] } });
  assert.deepEqual(R.closePairs([mark(600, 1), mark(608, 2), mark(700, 3)]), [[0, 1, 8]]);
  assert.deepEqual(R.closePairs([mark(600, 1), mark(600, 1)]), []);
});

test("the smallest cure", () => {
  const cam = camera("front");
  // 50 mm up is off the window: 40 mm fit above the middle, less the ribbon.
  const out = R.zoomOut(cam, viewport, area, [[0, 0, 50]]);
  assert.equal(out, 2);
  assert.equal(R.comeCloser(cam, viewport, area, [[0, 0, 0], [0.5, 0, 0]]), 3);
  assert.equal(R.comeCloser(cam, viewport, area, [[0, 0, 0], [0, 5, 0]]), null, "one behind the other");
  assert.equal(R.cure("outside", { out, home: true }), "zoom out by about 2");
  assert.equal(R.cure("outside", { out: 8, home: true }), "click the small house");
  assert.equal(R.cure("edge-on", { home: true }), "click the small house");
  assert.equal(R.cure("close", { closer: 3, home: true }), "come closer, by about 3");
  assert.match(R.cure("hidden", {}), /by hand/);
});

test("a wheel keeps the point under the pointer in its place", () => {
  const cam = camera("iso"), p = [12, 3, 4];
  near(R.project(R.wheel(cam, 0.5, p), viewport, p), R.project(cam, viewport, p));
});

test("what a line tells the learner to do to the view", () => {
  assert.deepEqual(R.viewLine("Press the little house."), { view: "home" });
  assert.deepEqual(R.viewLine("Use the wheel to get closer."), { zoom: "in" });
  assert.deepEqual(R.viewLine("Use the wheel until all of it shows."), { zoom: "out" });
  assert.deepEqual(R.viewLine("Drag with the right mouse button."), { turn: true });
  assert.deepEqual(R.viewLine("Roll the wheel away from you."), { zoom: "in" });
  assert.deepEqual(R.viewLine("Roll the wheel toward you."), { zoom: "out" });
  assert.deepEqual(R.viewLine("Hold the wheel and drag."), { slide: true });
  assert.equal(R.viewLine("Pick the rim of the wheel."), null, "a wheel can be a part");
  assert.equal(R.viewLine("Pick a face."), null);
});

test("a camera check is met with no more than it asks", () => {
  const demo = [{ view: "home" }, { camera: { orbit_deg: -120 } }];
  assert.deepEqual(R.leastMove({ kind: "camera_moved", min_deg: 20 }, demo), { camera: { orbit_deg: -20 } });
  assert.deepEqual(R.leastMove({ kind: "camera_moved", min_deg: 30 }, [{ camera: { tilt_deg: -70 } }]), { camera: { tilt_deg: -30 } });
  assert.deepEqual(R.leastMove({ kind: "camera_moved", zoom_ratio: 2, zoom: "out" }), { camera: { zoom: 0.5 } });
  assert.deepEqual(R.leastMove({ kind: "camera_view", view: "top" }), { view: "top" });
  assert.equal(R.cameraCheck({ all: [{ kind: "sketch_open", open: false }] }), null);
  assert.equal(R.cameraCheck({ all: [{ kind: "camera_view", view: "top" }] }).view, "top");
});

// The events in short: a command's id, the view, or the rings looked at.
const short = (step) => R.walk(step).map((e) => e.act?.command ?? e.view ?? e.zoom ?? (e.look ? e.look.map((l) => Object.keys(l.ring)[0]).join() : e.turn ? "turn" : e.slide ? "slide" : e.move ? "move" : "demo"));
const act = (command) => ({ command, params: {} });

test("the demo's own views are left out, the learner's stay", () => {
  const picture = { when: "before", rings: [{ plane: "XY" }] };
  const demo = [act("sketch.create"), { view: "top" }, act("view.right")];
  const lines = (...texts) => texts.map((text) => ({ text }));
  assert.deepEqual(short({ demo, picture, do: lines("New one.", "The sheet.") }), ["plane", "sketch.create"]);
  assert.deepEqual(short({ demo, picture: { ...picture, numbers: [2, 3] }, do: lines("The house.", "New one.", "The sheet.") }), ["home", "plane", "sketch.create"]);
  assert.deepEqual(short({ demo, picture, do: lines("New one.", "The sheet.", "The house.") }), ["plane", "sketch.create", "home"]);
});

test("a ring is looked at when its line comes, with the sketch open if it needs one", () => {
  const demo = [act("sketch.finish"), act("sketch.create"), act("sketch.circle.center")];
  const step = { demo, task: "Finish it. Start another and draw.", picture: { rings: [{ sketch: [0, 0] }] } };
  assert.deepEqual(short(step), ["sketch.finish", "sketch.create", "sketch", "sketch.circle.center"]);
  const then = { demo: [act("a.b"), act("c.d")], task: "Do both.", picture: { when: "then", then: "c.d", rings: [{ world: [0, 0, 0] }] } };
  assert.deepEqual(short(then), ["a.b", "world", "c.d"]);
  const turning = { demo: [act("a.b")], do: [{ text: "Tool." }, { text: "One." }, { text: "Hold the right mouse button." }, { text: "Two." }], picture: { when: "before", rings: [{ world: [0, 0, 0] }, { world: [1, 0, 0] }], numbers: [1, 2, 4] } };
  assert.deepEqual(short(turning), ["world", "turn", "world", "a.b"]);
});

test("lines with nothing between them share one look, so that their targets are compared", () => {
  const picture = { when: "before", rings: [{ world: [0, 0, 0] }, { world: [0, 0, 9] }], numbers: [1, 2, 3] };
  const step = { demo: [act("a.b")], do: [{ text: "Tool." }, { text: "The lower one." }, { text: "The upper one." }], picture };
  assert.deepEqual(short(step), ["world,world", "a.b"]);
  assert.deepEqual(R.walk(step)[0].look.map((l) => l.line), [2, 3]);
});

test("a slide between two clicks of one line comes between them", () => {
  const rings = [{ sketch: [1, 1] }, { sketch: [2, 9] }];
  const step = (text) => ({ demo: [act("a.b")], do: [{ text }], picture: { button: false, when: "before", rings, numbers: [1, 1] } });
  assert.deepEqual(short(step("Click 1, 1. Hold the wheel and drag, then click 2, 9.")), ["sketch", "slide", "sketch", "a.b"]);
  assert.deepEqual(short(step("Hold the wheel and drag, then click both.")), ["slide", "sketch,sketch", "a.b"]);
});

test("a point of the open sketch is looked at before the step makes another", () => {
  const step = { demo: [act("sketch.finish"), act("sketch.create")], task: "Pick it.", picture: { when: "before", rings: [{ sketch: [0, 0] }] } };
  assert.deepEqual(short(step), ["sketch", "sketch.finish", "sketch.create"]);
});

test("the house and then a turn: both are done", () => {
  const step = { check: { kind: "camera_moved", min_deg: 25 }, demo: [{ view: "home" }, { camera: { tilt_deg: 60 } }], do: [{ text: "The house." }, { text: "Drag with the right mouse button." }] };
  assert.deepEqual(short(step), ["home", "move"]);
  assert.deepEqual(R.walk(step)[1].move, { camera: { tilt_deg: 25 } });
});

test("a step without anything to do has no events", () => assert.deepEqual(R.walk({}), []));

test("buttons and history icons are not judged, and a camera step does its check", () => {
  const step = { check: { kind: "camera_moved", min_deg: 20 }, demo: [{ view: "home" }], picture: { button: false, rings: [{ handle: "x" }] } };
  assert.deepEqual(short({ ...step, do: [{ text: "The house." }] }), ["home"]);
  assert.deepEqual(short({ ...step, do: [{ text: "Turn it." }] }), ["move"]);
  assert.deepEqual(short({ auto: true, demo: [act("a.b"), { view: "top" }] }), ["demo", "demo"]);
});

test("rings go with the lines the picture numbers", () => {
  const rings = [{ world: [0, 0, 0] }, { world: [1, 0, 0] }], lines = Array(4).fill({ text: "x" });
  assert.deepEqual(R.ringLines({ do: lines, picture: { rings } }), [2, 3]);
  assert.deepEqual(R.ringLines({ do: lines, picture: { rings, button: false } }), [1, 2]);
  assert.deepEqual(R.ringLines({ do: lines, picture: { rings, numbers: [1, 2, 2] } }), [2, 2]);
  assert.deepEqual(R.ringLines({ do: lines, picture: { rings, box: ["A", "B"] } }), [3, 4]);
});

test("one finding at two window sizes is one line", () => {
  const f = { number: 3, lesson: "a", step: "b", target: { plane: "XY" }, kind: "edge-on", angle: 0, cure: "click the small house" };
  const [one, ...rest] = R.merge([{ ...f, size: "1366x768" }, { ...f, size: "1920x1080" }]);
  assert.equal(rest.length, 0);
  assert.equal(R.sentence(one), '3 a/b: {"plane":"XY"} is seen edge-on (0°) -> click the small house (1366x768, 1920x1080)');
});

test("cures that differ with the window size are all told", () => {
  const f = { number: 3, lesson: "a", step: "b", target: { world: [0, 0, 1] }, kind: "outside" };
  const [one] = R.merge([{ ...f, size: "S", cure: "zoom out by about 2" }, { ...f, size: "L", cure: "zoom out by about 1.5" }]);
  assert.equal(one.cure, "at S zoom out by about 2; at L zoom out by about 1.5");
  assert.deepEqual(one.sizes, ["S", "L"]);
  assert.ok(!("cures" in one));
});

test("numbers no click lands on from far away", () => {
  const line = "Click near (-8, 8), then near (-30, 0).";
  const near = { fov: 0, distance: 250 }, far = { fov: 0, distance: 400 };
  assert.equal(R.offGrid(far, [-8, 8], line), true);
  assert.equal(R.offGrid(near, [-8, 8], line), false);
  assert.equal(R.offGrid(far, [-30, 0], line), false, "tens always work");
  assert.equal(R.offGrid(far, [-8, 8], "Click the corner."), false, "a corner catches the pointer");
});
