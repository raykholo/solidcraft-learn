// Every lesson: a step says in a few short lines what to do, one thing a line, and shows where in a picture.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadLessons } from "../presenter/lib/lessons.mjs";

const steps = loadLessons().flatMap((lesson) => lesson.steps.map((step) => ({ lesson, step, where: `${lesson.number} ${lesson.id}/${step.id}` })));
const words = (t) => t.split(/\s+/).length;
const sentences = (t) => t.split(/[.?!](?:\s|$)/).filter((s) => s.trim()).length;
const every = (find) => assert.deepEqual(steps.flatMap(find), []);
const asked = (step) => step.goal || step.do || step.task;

test("a title is at most four words", () => {
  every(({ step, where }) => (words(step.title) > 4 ? [`${where}: ${step.title}`] : []));
});

test("the goal and each line are at most three short sentences and 25 words", () => {
  every(({ step, where }) =>
    [step.goal, ...(step.do?.map((l) => l.text) ?? [step.task])].filter(Boolean).filter((t) => words(t) > 25 || sentences(t) > 3).map((t) => `${where}: ${t}`));
});

test("a step asks for at most nine things", () => {
  every(({ step, where }) => ((step.do ?? []).length > 9 ? [`${where}: ${step.do.length}`] : []));
});

test("every step that asks for something has its picture, for both looks", () => {
  const at = path.join(import.meta.dirname, "../plugin/learn/pictures/steps");
  every(({ lesson, step, where }) => {
    if (!asked(step) || !step.check) return [];
    if (!step.picture) return [`${where}: no picture`];
    return ["", ".light"].filter((l) => !fs.existsSync(path.join(at, lesson.id, `${step.id}${l}.png`))).map((l) => `${where}: no ${l || "dark"} picture`);
  });
});

test("the number on a picture's button is the line that names the button", () => {
  const off = lessons.flatMap((l) => l.steps.filter((s) => {
    const p = s.picture ?? {};
    if ((s.do?.length ?? 0) < 2 || p.file || p.button === false || p.box || p.menu || p.part === "bar") return false;
    return /small house|mouse wheel|press esc/i.test(s.do[(p.numbers?.[0] ?? 1) - 1]?.text ?? "");
  }).map((s) => `${l.number} ${l.id}/${s.id}`));
  assert.deepEqual(off, []);
});
