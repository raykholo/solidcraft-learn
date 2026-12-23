// Lessons 27 to 35: one step asks for one thing, in a few words, and says where its tool is.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadLessons } from "../presenter/lib/lessons.mjs";

const steps = loadLessons().filter((l) => l.number >= 27 && l.number <= 35).flatMap((lesson) => lesson.steps.filter((s) => s.task).map((step) => ({ lesson, step, where: `${lesson.id}/${step.id}` })));
const words = (t) => t.split(/\s+/).length;
const makes = (step) => (step.demo ?? []).filter((a) => a.command && !/^(document|joint)\.(inspect|list)$/.test(a.command));

test("a task is at most two short sentences under a title of at most four words", () => {
  for (const { step, where } of steps) {
    assert.ok(words(step.title) <= 4, `${where}: title`);
    assert.ok(words(step.task) <= 25, `${where}: ${words(step.task)} words`);
    assert.ok(step.task.split(/[.?!](?:\s|$)/).filter(Boolean).length <= 2, `${where}: sentences`);
  }
});

test("a step runs one command", () => {
  for (const { step, where } of steps) assert.ok(makes(step).length <= 1, `${where}: ${makes(step).map((a) => a.command).join(", ")}`);
});

test("a tool in a menu or on another tab is named with it in the task", () => {
  for (const { step, where } of steps) {
    const p = step.picture ?? {};
    for (const [handle] of !p.menu ? [] : Array.isArray(p.menu[0]) ? p.menu : [p.menu]) {
      const [kind, ...rest] = handle.split(":");
      const name = { panel: rest.at(-1), tab: rest[0], menu: rest[0] }[kind] ?? "arrow beside";
      assert.ok(step.task.toLowerCase().includes(name.toLowerCase()), `${where}: ${name} isn't in the task`);
    }
  }
});

test("every task has its picture", () => {
  for (const { lesson, step, where } of steps) assert.ok(step.picture && fs.existsSync(path.join(import.meta.dirname, "../plugin/learn/pictures/steps", lesson.id, `${step.id}.png`)), where);
});
