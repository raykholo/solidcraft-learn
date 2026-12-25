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
  every(({ step, where }) => {
    const p = step.picture ?? {}, line = step.do?.[(p.numbers?.[0] ?? 1) - 1]?.text ?? "";
    if ((step.do?.length ?? 0) < 2 || p.file || p.button === false || p.box || p.menu || p.part === "bar") return [];
    return /small house|mouse wheel|press esc/i.test(line) ? [`${where}: ${line}`] : [];
  });
});

// The app presses Next once nothing is half drawn. A chain of lines ends by itself only where that chain began.
test("a step that leaves the Line tool's chain open says how to go on", () => {
  every(({ lesson, step, where }) => {
    const last = (step.demo ?? []).filter((a) => a.command?.startsWith("sketch.")).at(-1);
    const points = last?.command === "sketch.line" ? last.params.points : null;
    if (!points || !step.check || !asked(step) || last.params.closed || JSON.stringify(points[0]) === JSON.stringify(points.at(-1))) return [];
    const text = (s) => (s.do ?? []).map((d) => d.text).join(" ") + (s.task ?? "");
    // One that goes on from the step before closes on that step's first point.
    const before = lesson.steps[lesson.steps.indexOf(step) - 1];
    if (points.at(-1) === "l1.start" && /Leave the Line tool on/.test(text(before))) return [];
    const told = text(step);
    return /Press Esc|press Esc|Press Check/.test(told) ? [] : [`${where}: ${step.do?.at(-1).text ?? step.task}`];
  });
});

test("every mark in a picture has a number, and that line exists", () => {
  every(({ step, where }) => {
    const p = step.picture, lines = step.do?.length ?? 0;
    if (!p || p.file || p.part || p.box || lines < 2) return [];
    const marks = (p.rings?.length ?? 0) + (p.button === false ? 0 : 1), numbers = p.numbers ?? [1, 2, 3, 4, 5];
    return (p.numbers && numbers.length < marks) || Math.max(...numbers.slice(0, marks), 0) > lines ? [`${where}: ${numbers}`] : [];
  });
});
