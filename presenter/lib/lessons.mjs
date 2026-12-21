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
    .map((f) => ({ file: path.join(lessonDir, f), ...JSON.parse(fs.readFileSync(path.join(lessonDir, f), "utf8")) }))
    .sort((a, b) => a.number - b.number);
}

export function loadConcepts(dir = CONTENT_DIR) {
  return JSON.parse(fs.readFileSync(path.join(dir, "concepts.json"), "utf8")).concepts;
}
