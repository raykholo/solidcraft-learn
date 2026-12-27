// The replay plays every demo without a window, so it can't judge a step about the view. Here the view is worked out:
// each lesson's demos are followed from the home view, and a step's demo has to pass that step's own check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { evaluate, VIEW_ANGLES } from "../presenter/lib/checks.mjs";
import { cameraAfter } from "../presenter/lib/session.mjs";

const folder = new URL("../content/lessons/", import.meta.url);
const lessons = readdirSync(folder).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(new URL(f, folder), "utf8")));

const HOME = { ...VIEW_ANGLES.iso, distance: 100, target: [0, 0, 0] };
/** The view after an action. A standard view frames the design again; a command leaves the view alone. */
function after(camera, action) {
  // Fit can come closer or go farther away, so what a zoom after it comes to is anyone's guess.
  if (action.view === "fit") return { ...camera, distance: NaN };
  if (action.view) return { ...camera, ...VIEW_ANGLES[action.view === "home" ? "iso" : action.view], distance: HOME.distance, target: HOME.target };
  return action.camera ? cameraAfter(camera, action.camera) : camera;
}
const aboutView = (step) => /^camera_/.test(step.check?.kind ?? "");

/** What each step about the view says to its own demo: [step, verdict]. */
function verdicts(lesson) {
  let camera = (lesson.setup?.actions ?? []).reduce(after, HOME);
  return lesson.steps.flatMap((step) => {
    const base = { camera };
    camera = (step.demo ?? []).reduce(after, camera);
    return aboutView(step) ? [[step, evaluate(step.check, { camera }, base)]] : [];
  });
}

for (const lesson of lessons.filter((l) => l.steps.some(aboutView))) {
  test(`${lesson.id}: the demo of each step about the view passes that step's check`, () => {
    const refused = verdicts(lesson).filter(([, v]) => v.ok !== true).map(([step, v]) => `${step.id}: ${v.missing.join("; ")}`);
    assert.deepEqual(refused, []);
  });
}

test("a zoom the wrong way is refused", () => {
  const check = { kind: "camera_moved", zoom_ratio: 1.5, zoom: "in" };
  const [[, away]] = verdicts({ steps: [{ check, demo: [{ camera: { zoom: 0.6 } }] }] });
  assert.match(away.missing[0], /other way/);
  const [[, closer]] = verdicts({ steps: [{ check, demo: [{ camera: { zoom: 1.7 } }] }] });
  assert.equal(closer.ok, true);
});
