import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import * as P from "../presenter/lib/progress.mjs";

const schema = JSON.parse(fs.readFileSync(new URL("../schema/progress.schema.json", import.meta.url)));
const ajv = new Ajv2020({ strict: true, strictRequired: false });
const validateExport = ajv.compile(schema);
const validateStored = ajv.compile({ $ref: `${schema.$id}#/$defs/progress` });
const validateLearners = ajv.compile({ $ref: `${schema.$id}#/$defs/learners` });
const { lessons: shortLessons, cases } = JSON.parse(fs.readFileSync(new URL("./progress-cases.json", import.meta.url)));
const lessons = shortLessons.map((l) => ({ id: l.id, steps: Array.from({ length: l.steps }) }));

function play(ops) {
  const learners = P.newLearners(0);
  const store = new Map();
  const of = (id) => store.get(id);
  const mine = () => (store.has(learners.current) || store.set(learners.current, P.emptyProgress()), store.get(learners.current));
  let imported, import_error = false;
  for (const [op, ...a] of ops) {
    if (op === "add") P.addLearner(learners, a[0], 0);
    else if (op === "rename") P.renameLearner(learners, a[0], a[1]);
    else if (op === "remove") { P.removeLearner(learners, a[0]); store.delete(a[0]); }
    else if (op === "switch") learners.current = a[0];
    else if (op === "at") P.at(mine(), a[0], a[1], a[2]);
    else if (op === "step") P.stepDone(mine(), a[0], a[1]);
    else if (op === "finish") P.finish(mine(), a[0]);
    else if (op === "again") P.again(mine(), a[0]);
    else if (op === "import") {
      try { imported = P.importFile(learners, of, (id, p) => store.set(id, p), a[0]); } catch { import_error = true; }
    } else throw new Error(`unknown op ${op}`);
  }
  return { learners, store, mine, imported, import_error };
}

for (const c of cases) {
  test(`progress: ${c.name}`, () => {
    const { learners, store, mine, imported, import_error } = play(c.ops);
    const e = c.expect;
    if (e.current) assert.equal(learners.current, e.current);
    if (e.ids) assert.deepEqual(learners.list.map((l) => l.id), e.ids);
    if (e.names) assert.deepEqual(learners.list.map((l) => l.name), e.names);
    if (e.resume) { const r = P.resumePoint(mine(), lessons); assert.deepEqual([r.lesson, r.step], e.resume); }
    if (e.done) assert.deepEqual(lessons.filter((l) => P.isDone(mine(), l.id)).map((l) => l.id), e.done);
    if (e.again) assert.deepEqual(lessons.filter((l) => P.isAgain(mine(), l.id)).map((l) => l.id), e.again);
    if (e.progress) for (const [id, p] of Object.entries(e.progress)) assert.deepEqual(store.get(id), p, `progress of ${id}`);
    if (e.imported) assert.deepEqual(imported, e.imported);
    if ("import_error" in e) assert.equal(import_error, e.import_error);
    if (e.export) assert.deepEqual(P.exportFile(learners, (id) => store.get(id)), e.export);
    assert.ok(validateLearners(learners), JSON.stringify(validateLearners.errors));
    for (const p of store.values()) assert.ok(validateStored(p), JSON.stringify(validateStored.errors));
    assert.ok(validateExport(P.exportFile(learners, (id) => store.get(id))), JSON.stringify(validateExport.errors));
  });
}

test("progress for 20 learners who finished every lesson, and made every part again, fits SolidCraft's 64 KiB user storage", () => {
  const course = fs.readdirSync(new URL("../content/lessons/", import.meta.url)).filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(new URL(`../content/lessons/${f}`, import.meta.url))));
  const learners = P.newLearners(1797820000);
  const store = { learners };
  for (let n = 1; n < P.MAX_LEARNERS; n++) P.addLearner(learners, "A forty character name for each learner!", 1797820000);
  for (const l of learners.list) {
    const p = P.emptyProgress();
    for (const lesson of course) {
      lesson.steps.forEach((_, i) => { P.at(p, lesson.id, i, "t"); P.stepDone(p, lesson.id, i); });
      P.finish(p, lesson.id);
      P.again(p, lesson.id);
    }
    store[`p.${l.id}`] = p;
  }
  // The host counts the whole map as compact JSON, keys included. Leave room for the lesson state
  // the plugin keeps beside it (about 2 KiB) and for a course twice this size.
  const bytes = Buffer.byteLength(JSON.stringify(store));
  const perLesson = bytes / (P.MAX_LEARNERS * course.length);
  console.log(`# ${P.MAX_LEARNERS} learners x ${course.length} lessons: ${bytes} bytes (${perLesson.toFixed(0)} per learner-lesson)`);
  assert.ok(bytes < 32 * 1024, `${bytes} bytes`);
  assert.ok(Object.keys(store).length + 1 <= 128);
});

test("no two lessons share a progress code", () => {
  const seen = new Map();
  for (const f of fs.readdirSync(new URL("../content/lessons/", import.meta.url)).filter((f) => f.endsWith(".json"))) {
    const { id } = JSON.parse(fs.readFileSync(new URL(`../content/lessons/${f}`, import.meta.url)));
    const code = P.doneCode(id);
    assert.ok(!seen.has(code), `${id} and ${seen.get(code)} both finish as ${code}: give one of them another id`);
    seen.set(code, id);
  }
});
