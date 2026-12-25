// The wrong and other right answers for lessons 51 to 70, read as data: nothing here starts SolidCraft.
// npm run break plays them; this says that they name real steps and spell each command as the lessons do.
import test from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";
import { MISTAKES as OLD_MISTAKES } from "../tools/mistakes.mjs";
import { OTHER_WAYS as OLD_WAYS } from "../tools/other-ways.mjs";
import { MISTAKES } from "../tools/cases/mistakes-51-70.mjs";
import { OTHER_WAYS } from "../tools/cases/other-ways-51-70.mjs";

const lessons = loadLessons();
const ours = lessons.filter((l) => l.number >= 51 && l.number <= 70);
// The same rule as in tools/break-lessons.mjs: a command that only reads is no answer.
const READS = /^(document\.inspect|sketch\.inspect|inspect\.|view\.|drawing\.(inspect|status|list|open)$|.*\.list$|assembly\.(mass_properties|bom)$|browser\.|config\.table$)/;
const edits = (demo) => (demo ?? []).filter((a) => a.command && !READS.test(a.command)).map((a) => [a.command, a.params ?? {}]);
const tried = ours.flatMap((lesson) => lesson.steps.filter((s) => s.check && !s.auto && edits(s.demo).length && !/^camera/.test(s.check.kind ?? "")).map((step) => ({ lesson, step, where: `${lesson.id}/${step.id}` })));
const names = (file) => Object.entries(file).flatMap(([lesson, steps]) => Object.keys(steps).map((step) => `${lesson}/${step}`));
/** Every answer in a file: where it stands, its label, and what it does. Texts that say why there is none are left out. */
const answers = (file) => Object.entries(file).flatMap(([lesson, steps]) => Object.entries(steps).flatMap(([step, own]) => (typeof own === "string" ? [] : Object.entries(own).map(([label, demo]) => ({ step: `${lesson}/${step}`, where: `${lesson}/${step}: ${label}`, demo })))));

test("every case belongs to a step the tool tries, and to one file only", () => {
  const known = new Set(tried.map((t) => t.where));
  for (const [file, old] of [[MISTAKES, OLD_MISTAKES], [OTHER_WAYS, OLD_WAYS]]) {
    const before = new Set(names(old));
    assert.deepEqual(names(file).filter((n) => !known.has(n)), []);
    assert.deepEqual(names(file).filter((n) => before.has(n)), []);
  }
});

test("every checked step of lessons 51 to 70 has a wrong answer, and another right one or a reason", () => {
  for (const files of [[MISTAKES, OLD_MISTAKES], [OTHER_WAYS, OLD_WAYS]]) {
    const have = new Set(files.flatMap(names));
    assert.deepEqual(tried.map((t) => t.where).filter((w) => !have.has(w)), []);
  }
});

test("an answer is a list of commands with their parameters, and a missing one is a sentence", () => {
  for (const file of [MISTAKES, OTHER_WAYS]) {
    for (const [lesson, steps] of Object.entries(file)) for (const [step, own] of Object.entries(steps)) {
      if (typeof own === "string") assert.match(own, /\.$/, `${lesson}/${step}`);
      else assert.ok(Object.keys(own).length, `${lesson}/${step}`);
    }
    for (const { where, demo } of answers(file)) {
      assert.ok(Array.isArray(demo) && demo.length, where);
      for (const command of demo) assert.ok(Array.isArray(command) && command.length === 2 && typeof command[0] === "string" && command[1] !== null && typeof command[1] === "object" && !Array.isArray(command[1]), where);
    }
  }
  assert.deepEqual(Object.values(MISTAKES).flatMap(Object.values).filter((own) => typeof own === "string"), []);
});

test("commands and parameters are ones a lesson or an older case uses", () => {
  const known = new Map();
  const learn = ([command, params]) => known.set(command, new Set([...(known.get(command) ?? []), ...Object.keys(params)]));
  lessons.flatMap((l) => l.steps).flatMap((s) => s.demo ?? []).filter((a) => a.command).forEach((a) => learn([a.command, a.params ?? {}]));
  [OLD_MISTAKES, OLD_WAYS].flatMap(answers).flatMap((a) => a.demo).forEach(learn);
  const strange = [MISTAKES, OTHER_WAYS].flatMap(answers).flatMap(({ where, demo }) =>
    demo.flatMap(([command, params]) => (known.has(command) ? Object.keys(params).filter((k) => !known.get(command).has(k)).map((k) => `${where}: ${command} ${k}`) : [`${where}: ${command}`])));
  assert.deepEqual(strange, []);
});

test("no answer is the demo itself, and none is both wrong and right", () => {
  const demos = new Map(tried.map((t) => [t.where, edits(t.step.demo)]));
  const done = (demo) => demo.filter(([command]) => !READS.test(command));
  const right = answers(OTHER_WAYS);
  assert.deepEqual([...answers(MISTAKES), ...right].filter((a) => isDeepStrictEqual(done(a.demo), demos.get(a.step))).map((a) => a.where), []);
  assert.deepEqual(answers(MISTAKES).filter((a) => right.some((r) => r.step === a.step && isDeepStrictEqual(done(r.demo), done(a.demo)))).map((a) => a.where), []);
});

// Some of the balance points the checks ask for, tried on bodies made up from plain blocks and posts: a whole, less a hollow
// or plus a post, each with its volume and its middle along one axis.
const balance = (...parts) => parts.reduce((sum, [volume, middle]) => sum + volume * middle, 0) / parts.reduce((sum, [volume]) => sum + volume, 0);
const round = (d, h) => (Math.PI * d * d * h) / 4;
const CURES = [
  ["54 shell", [null, null, 6.902], 0.05, balance([60 * 40 * 20, 10], [-56 * 36 * 18, 11]), balance([60 * 40 * 20, 10], [-56 * 36 * 18, 9])],
  ["55 shell", [null, 23.95, null], 0.1, balance([60 * 40 * 20, 20], [-56 * 38 * 18, 19]), balance([60 * 40 * 20, 20], [-56 * 38 * 18, 21])],
  ["56 shafts", [19.952, null, null], 0.01, balance([70 * 50 * 3, 20], [round(3.6, 5), 0], [round(3.6, 5), 30]), balance([70 * 50 * 3, 20], [round(3.6, 5), 0], [round(3.6, 5), 20])],
  ["57 shell", [null, null, 4.804], 0.05, balance([round(46, 14), 7], [-round(40, 11), 8.5]), balance([round(46, 14), 7], [-round(40, 11), 5.5])],
];

test("the balance points tell the right side from the wrong one", () => {
  for (const [where, at, tolerance, right, wrong] of CURES) {
    const axis = at.findIndex((v) => v !== null);
    const said = (middle) => evaluate({ kind: "bodies", center_of_mass: { at, tolerance } }, { inspect: { bodies: [{ volume_mm3: 1, center_of_mass: [0, 1, 2].map((i) => (i === axis ? middle : 0)) }] } }).ok;
    assert.equal(said(right), true, `${where}: right`);
    assert.equal(said(wrong), false, `${where}: wrong`);
  }
});

test("lesson 67's hub: half a millimeter each way needs the wider tolerance, and half a turn stays refused", () => {
  const stand = 80 * 60 * 6 + round(20, 60) + round(8, 34);
  const sleeve = (inner, outer, height) => round(2 * outer, height) - round(2 * inner, height);
  const said = (hub, tolerance) => evaluate({ kind: "bodies", volume_mm3: { value: 68821.69, tolerance } }, { inspect: { bodies: [{ volume_mm3: stand }, { volume_mm3: hub }] } }).ok;
  assert.equal(said(sleeve(4.3, 15, 30), 1100), true);
  assert.equal(said(sleeve(4.5, 15.2, 30), 1100), true);
  assert.equal(said(sleeve(4.4, 15.4, 31), 1100), false);
  assert.equal(said(sleeve(4.4, 15.4, 31), 2200), true);
  assert.equal(said(sleeve(4.3, 15, 30) / 2, 2200), false);
});
