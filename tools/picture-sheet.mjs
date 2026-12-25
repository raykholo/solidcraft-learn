#!/usr/bin/env node
// A contact sheet of step pictures: one HTML page with everything in it, the dark picture beside the light one and
// under them the lines the step says, so that a person can look through a hundred in a few minutes.
//   node tools/picture-sheet.mjs <lesson[/step] ...>          these
//   node tools/picture-sheet.mjs --due [--since <commit> [--unsure]]     those tools/pictures-due.mjs lists
//   node tools/picture-sheet.mjs --all
//     --out <file>     where to write it (default: step-pictures.html in the folder for temporary files)
//     --columns <n>    steps side by side (default: as many as fit)
// It points out a picture that is nearly one color (a shot that failed), one that is nearly the same as the step
// before's (a demo that did nothing, or a step that needs no picture of its own), and a missing one. A tick at a step
// adds it to the lines at the bottom, which take it again, dark and light; the last line marks the others on show as right.
// Only PNG pictures are compared; of a WebP one only the size is read.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { STEPS, THEMES, WHY, byStem, difference, imageSize, imagesOnDisk, isPng, oneColor, pixels } from "./lib/pictures-due.mjs";
import { dueNow } from "./pictures-due.mjs";

// Under the button's row of a picture (118 pixels and a gap in tools/step-pictures.mjs) the design begins.
const BUTTON_ROW = 124;
// A ring is about half a percent of a picture, so one ring in another place is more than this.
const SAME = 0.004;

/** An image with what a look at its pixels says: {file, url, width, height, seen, notes}. */
export function examine(bytes, file) {
  const notes = [];
  let size = { width: 0, height: 0 }, seen = null;
  try {
    size = imageSize(bytes);
    if (isPng(bytes)) {
      seen = pixels(bytes);
      if (oneColor(seen) > 0.97) notes.push("nearly one color: the shot may have failed");
      else if (size.height > BUTTON_ROW * 2 && oneColor(seen, BUTTON_ROW) > 0.985) notes.push("nothing to see under the button");
    }
  } catch (err) {
    notes.push(`can't be read: ${err.message}`);
  }
  return { file, ...size, seen, notes, url: `data:image/${isPng(bytes) ? "png" : "webp"};base64,${bytes.toString("base64")}` };
}

/** Whether two pictures are the same to a person who flips through them. */
export const alike = (a, b) => Boolean(a?.seen && b?.seen) && difference(a.seen, b.seen) < SAME;

const VARIANTS = [["", (s) => s, ""], [".touchpad", (s) => s.touchpad, "touchpad"], [".cube", (s) => s.on_cube, "view cube"]];

/**
 * The cells of the sheet, in the order of the course. `read(name)` gives an image's {file, bytes}, or null.
 * Each is compared with the step before it in the lesson, also when that one isn't on the sheet.
 */
export function cells(lessons, wanted, read, why = new Map()) {
  const out = [];
  for (const lesson of lessons) {
    let before = {};
    for (const [at, step] of lesson.steps.entries()) {
      const id = `${lesson.id}/${step.id}`, next = lesson.steps[at + 1];
      // Its pixels are needed for its own cell or the next one's.
      if (!wanted(id) && !(next && wanted(`${lesson.id}/${next.id}`))) { before = {}; continue; }
      for (const [kind, told, name] of VARIANTS) {
        const said = told(step);
        if (kind ? !said?.picture : !step.picture) { if (!kind) before = {}; continue; }
        const images = Object.fromEntries(THEMES.map((t) => {
          const found = read(`${id}${kind}${t === "light" ? ".light" : ""}`);
          return [t, found && examine(found.bytes, found.file)];
        }));
        if (wanted(id)) {
          const notes = THEMES.flatMap((t) => (images[t] ? images[t].notes.map((n) => `${t}: ${n}`) : [`no ${t} picture`]));
          // The drawn pictures are the same in many steps on purpose.
          if (!kind && !step.picture.file) {
            const same = THEMES.filter((t) => alike(before[t], images[t]));
            if (same.length) notes.push(`${same.join(" and ")}: nearly the same as the step before`);
          }
          const { dark, light } = images;
          if (dark && light && (dark.width !== light.width || dark.height !== light.height)) notes.push(`dark is ${dark.width} x ${dark.height}, light ${light.width} x ${light.height}`);
          out.push({ id, lesson, step, variant: name, said, images, notes, why: kind ? null : why.get(id) ?? null });
        }
        if (!kind) before = images;
      }
      // Only the last step's pixels are kept.
      for (const cell of out) if (cell.id !== id) for (const t of THEMES) if (cell.images[t]) cell.images[t].seen = null;
    }
  }
  return out;
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The page. */
export function sheet(all, { columns } = {}) {
  const flagged = all.filter((c) => c.notes.length).length;
  const image = (c, t) => (c.images[t] ? `<img class="${t}" src="${c.images[t].url}" width="${c.images[t].width || 436}" alt="${escape(c.id)}, ${t}">` : `<div class="none">no ${t} picture</div>`);
  const text = (c) => {
    const { do: list, task } = c.said, { goal, short } = c.step;
    const what = list ? `<ol>${list.map((l) => `<li>${escape(l.text)}</li>`).join("")}</ol>` : `<p>${escape(task ?? short ?? "")}</p>`;
    return `${goal ? `<p class="goal">${escape(goal)}</p>` : ""}${what}`;
  };
  const cell = (c) => `<article${c.notes.length ? ' class="flag"' : ""}>
<h2><label>${c.variant ? "" : `<input type="checkbox" value="${escape(c.id)}"${THEMES.some((t) => c.images[t]) && !c.step.picture.file ? " data-right=\"1\"" : ""}> `}${c.lesson.number} ${escape(c.id)}</label>${c.variant ? ` <small>${escape(c.variant)}</small>` : ""}</h2>
<div class="pair">${THEMES.map((t) => image(c, t)).join("")}</div>
${c.notes.map((n) => `<p class="note">${escape(n)}</p>`).join("")}${c.why ? `<p class="why">${escape(c.why)}</p>` : ""}
<h3>${escape(c.step.title)}</h3>
${text(c)}
</article>`;
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Step pictures</title>
<style>
body { margin: 0; font: 14px/1.4 system-ui, sans-serif; background: #8b9099; color: #111; }
header, footer { position: sticky; background: #22262e; color: #fff; padding: 8px 16px; z-index: 1; }
header { top: 0; } footer { bottom: 0; }
header label { margin-left: 24px; }
main { display: grid; grid-template-columns: repeat(${columns ?? "auto-fill"}, minmax(${columns ? "0" : "560px"}, 1fr)); gap: 12px; padding: 12px; align-items: start; }
article { background: #fff; border-radius: 6px; padding: 10px; break-inside: avoid; }
article.flag { outline: 4px solid #d97706; }
article:has(input:checked) { outline: 4px solid #dc2626; }
h2 { font-size: 14px; margin: 0 0 6px; } h3 { font-size: 14px; margin: 8px 0 2px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; align-items: start; }
img { width: 100%; height: auto; display: block; } img.dark { background: #14171d; } img.light { background: #f4f5f7; }
.none { background: #eee; color: #666; padding: 40px 0; text-align: center; }
p { margin: 4px 0; } ol { margin: 4px 0; padding-left: 22px; } .goal { color: #555; }
.note { background: #fef3c7; padding: 2px 6px; } .why { background: #e0e7ff; padding: 2px 6px; }
body:has(#only:checked) article:not(.flag) { display: none; }
code { user-select: all; overflow-wrap: anywhere; } footer { max-height: 30vh; overflow: auto; }
</style>
<header>${all.length} pictures, ${flagged} with a note <label><input type="checkbox" id="only"> only those</label></header>
<main>
${all.map(cell).join("\n")}
</main>
<footer>To take again, dark: <code id="dark">none</code><br>and light: <code id="light">none</code>
<details><summary>The others are right</summary><code id="right"></code></details></footer>
<script>
const list = () => {
  const boxes = [...document.querySelectorAll("article input")], words = (some) => some.map((i) => i.value).join(" ");
  const again = words(boxes.filter((i) => i.checked)), only = document.getElementById("only").checked;
  // What is hidden wasn't looked at.
  const right = words(boxes.filter((i) => !i.checked && i.dataset.right && (!only || i.closest(".flag"))));
  const say = (id, command, list) => { document.getElementById(id).textContent = list ? command + " " + list : "none"; };
  say("dark", "node tools/step-pictures.mjs", again);
  say("light", "THEME=light node tools/step-pictures.mjs", again);
  say("right", "node tools/pictures-due.mjs --mark", right);
};
document.addEventListener("change", list);
list();
</script>
</html>
`;
}

function main() {
  const { values: v, positionals: words } = parseArgs({
    allowPositionals: true,
    options: { due: { type: "boolean" }, since: { type: "string" }, unsure: { type: "boolean" }, all: { type: "boolean" }, out: { type: "string" }, columns: { type: "string" } },
  });
  if (v.since && !v.due) throw new Error("--since goes with --due");
  if (v.unsure && !v.since) throw new Error("--unsure goes with --since");
  if (!words.length && !v.due && !v.all) throw new Error("name lessons or steps, or use --due or --all");
  if (v.columns && !/^[1-9]\d?$/.test(v.columns)) throw new Error("--columns is a number from 1 to 99");
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const lessons = loadLessons();
  const known = new Set(lessons.flatMap((l) => [l.id, ...l.steps.map((s) => `${l.id}/${s.id}`)]));
  const wrong = words.filter((w) => !known.has(w));
  if (wrong.length) throw new Error(`no such lesson or step: ${wrong.join(", ")}`);

  const why = new Map();
  if (v.due) for (const d of dueNow({ lessons, since: v.since, unsure: v.unsure }).due) why.set(d.id, [...(why.get(d.id) ?? []), `${d.theme}: ${d.why.map((w) => WHY[w]).join(", ")}`]);
  const named = (id) => !words.length || words.some((w) => id === w || id.startsWith(`${w}/`));
  const wanted = (id) => named(id) && (!v.due || why.has(id));
  const files = byStem(imagesOnDisk(root));
  const read = (name) => (files.has(name) ? { file: files.get(name), bytes: fs.readFileSync(path.join(root, STEPS, files.get(name))) } : null);
  const all = cells(lessons, wanted, read, new Map([...why].map(([id, list]) => [id, list.join("; ")])));
  const out = path.resolve(v.out ?? path.join(os.tmpdir(), "step-pictures.html"));
  fs.writeFileSync(out, sheet(all, { columns: v.columns }));
  for (const c of all.filter((x) => x.notes.length)) console.log(`  ${c.id}${c.variant ? ` (${c.variant})` : ""}: ${c.notes.join("; ")}`);
  console.log(`✓ ${all.length} pictures, ${all.filter((c) => c.notes.length).length} with a note: ${out}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exitCode = 2;
  }
}
