// Copies the pictures that a lesson takes from tools/pictures (`file`) to where the plugin looks for them: a step's
// own, the one for the touchpad and the one for each view control, each with its light twin if there is one.
//   node tools/drawn-pictures.mjs      copies them all; needs no SolidCraft
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLessons } from "../presenter/lib/lessons.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** [from, to] for every such file of a step, `to` inside pictures/steps. */
export function drawn(lesson, step) {
  const told = [["", step], [".touchpad", step.touchpad], [".cube", step.on_cube], ["", step.on_axes]];
  return told.filter(([, t]) => t?.picture?.file).flatMap(([kind, t]) => {
    const file = t.picture.file;
    const light = file.replace(/\.png$/, ".light.png");
    return [[file, `${lesson.id}/${step.id}${kind}.png`], ...(fs.existsSync(path.join(root, light)) ? [[light, `${lesson.id}/${step.id}${kind}.light.png`]] : [])];
  });
}

export function copyDrawn(lesson, out, wanted = () => true) {
  for (const [from, to] of lesson.steps.filter(wanted).flatMap((step) => drawn(lesson, step))) {
    fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true });
    fs.copyFileSync(path.join(root, from), path.join(out, to));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const lesson of loadLessons()) copyDrawn(lesson, path.join(root, "plugin/learn/pictures/steps"));
