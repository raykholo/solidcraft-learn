// Loads the curriculum from content/. The presenter never embeds lesson text:
// everything it says comes from these files at run time.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CONTENT_DIR = process.env.SOLIDCRAFT_LEARN_CONTENT
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../content");

export function loadLessons(dir = CONTENT_DIR) {
  const lessonDir = path.join(dir, "lessons");
  return fs.readdirSync(lessonDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => withTasks({ file: path.join(lessonDir, f), ...JSON.parse(fs.readFileSync(path.join(lessonDir, f), "utf8")) }))
    .sort((a, b) => a.number - b.number);
}

/** A step that lists what to do line by line (`do`) has those lines as its task, for whoever shows only one text. */
export function withTasks(lesson) {
  for (const step of lesson.steps) {
    for (const told of [step, step.touchpad, step.on_axes, step.on_cube]) {
      if (told?.do) told.task ??= told.do.map((line) => line.text).join(" ");
    }
  }
  return lesson;
}

export function loadConcepts(dir = CONTENT_DIR) {
  return JSON.parse(fs.readFileSync(path.join(dir, "concepts.json"), "utf8")).concepts;
}
