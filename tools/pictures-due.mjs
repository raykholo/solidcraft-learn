#!/usr/bin/env node
// Which step pictures are out of date, and in what order to take them again. Changes nothing without --mark.
//   node tools/pictures-due.mjs [lesson[/step] ...]     what is due and why; ends with 1 when something is
//     --since <commit>   without the index: every picture was right at that commit, or at the later one it came with
//     --unsure           with --since: also those that came in one commit with a change to what they show. Nothing
//                        says which was first, so without this they are only listed, to look at
//     --app              also those taken with another SolidCraft than .solidcraft-version names
//     --parts <n>        the commands for n SolidCraft windows at the same time, with equal work for each
//     --port <port>      the control port of the first of them; the others count up from it (default 7935)
//     --theme <theme>    only the dark ones, or only the light ones
//     --words            only the words for tools/step-pictures.mjs, on one line. "none" when nothing is due, since
//                        that script takes every picture when it gets no words
//     --json             the same as JSON
//   node tools/pictures-due.mjs --mark --theme dark <lesson[/step] ...>     after taking pictures: writes down what
//                        they show. tools/step-pictures.mjs does it by itself
//     --app <version>    the SolidCraft they were taken with, if it isn't the one in .solidcraft-version
//     --all              instead of words: every picture there is, for someone who has looked at all of them
//   node tools/pictures-due.mjs --mark --from-git     makes the index from the history: each picture was right for the
//                        lessons it was committed with. The unsure ones stay out of it, and so are due, until
//                        someone has looked at them (tools/picture-sheet.mjs) and marks them
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { drawn } from "./drawn-pictures.mjs";
import { INDEX, STEPS, THEMES, WHY, appVersion, byStem, changeIndex, diskBlob, diskSize, imagesOnDisk, indexFromGit, markPictures, photographed, readIndex, splitWork, stem, whatIsDue } from "./lib/pictures-due.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Every picture copied from tools/pictures, and whether the copy is the same. */
export function copies(lessons) {
  const bytes = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
  return lessons.flatMap((lesson) => lesson.steps.flatMap((step) => drawn(lesson, step))).map(([from, to]) => {
    const a = bytes(path.join(root, from)), b = bytes(path.join(root, STEPS, to));
    return [from, to, Boolean(a && b && a.equals(b))];
  });
}

/** Takes the pictures that may be older than their commit's change out of an index made from git. */
function withoutUnsure({ index, unsure }) {
  for (const { id, theme } of unsure) {
    const { [theme]: _, ...rest } = index.get(id);
    if (Object.keys(rest).length) index.set(id, rest);
    else index.delete(id);
  }
}

/** What is due now: from the index, or from git when `since` is given; `unsure` counts the unsure ones, too. */
export function dueNow({ lessons = loadLessons(), since, app, unsure = false } = {}) {
  const made = since ? indexFromGit(root, since) : { index: readIndex(root), unsure: [], older: 0 };
  if (unsure) withoutUnsure(made);
  const { index, older } = made;
  const all = whatIsDue({ lessons, images: imagesOnDisk(root), index, copies: copies(lessons), blob: diskBlob(root), app, size: diskSize(root) });
  const listed = new Set(all.due.map((d) => d.file));
  return { ...all, index, older, unsure: made.unsure.filter((u) => !listed.has(u.file)) };
}

/** Whether a picture's id or file is among the words; no words: all are. */
const among = (words) => (id) => !words.length || words.some((w) => id === w || id.startsWith(`${w}/`) || id.startsWith(`${w}.`));

function checkWords(lessons, words) {
  const known = new Set(lessons.flatMap((l) => [l.id, ...l.steps.map((s) => `${l.id}/${s.id}`)]));
  const wrong = words.filter((w) => !known.has(w));
  if (wrong.length) throw new Error(`no such lesson or step: ${wrong.join(", ")}`);
}

function mark(lessons, words, { all, theme, app, fromGit }) {
  if (fromGit) {
    if (words.length || all || theme || app) throw new Error("--from-git makes the whole index; it takes no words, --all, --theme or --app");
    const made = indexFromGit(root), { index, unsure } = made;
    withoutUnsure(made);
    changeIndex(root, (now) => { now.clear(); for (const [id, entry] of index) now.set(id, entry); });
    console.log(`✓ ${INDEX}: ${index.size} steps, from the history`);
    if (unsure.length) console.log(`${unsure.length} pictures are left out: they came in one commit with a change to what they show. Look at them (node tools/picture-sheet.mjs --due), then take them again or mark them.`);
    return;
  }
  if (all === Boolean(words.length)) throw new Error("--mark needs the pictures that were taken, as lesson/step words, or --all");
  const files = byStem(imagesOnDisk(root)), is = among(words);
  const ids = lessons.flatMap((l) => photographed(l)).map((p) => p.id).filter(is);
  if (!ids.length) throw new Error("none of these steps has a photographed picture");
  // Without --theme: whichever of the two are there. With it, a missing one is an error.
  for (const t of theme ? [theme] : THEMES) {
    const there = theme ? ids : ids.filter((id) => files.has(stem(id, t)));
    if (there.length) console.log(`✓ ${INDEX}: ${markPictures({ root, lessons, ids: there, theme: t, app })} ${t} pictures`);
  }
}

const command = (theme, port, ids) => `${theme === "light" ? "THEME=light " : ""}node tools/step-pictures.mjs --port ${port} ${ids.join(" ")}`;

function main() {
  const { values: v, positionals: given } = parseArgs({
    // --app has a value only while marking.
    args: process.argv.slice(2).flatMap((a) => (a === "--app" && !process.argv.includes("--mark") ? ["--other-app"] : [a])),
    allowPositionals: true,
    options: {
      since: { type: "string" }, unsure: { type: "boolean" }, app: { type: "string" }, "other-app": { type: "boolean" }, parts: { type: "string" }, port: { type: "string", default: "7935" },
      theme: { type: "string" }, words: { type: "boolean" }, json: { type: "boolean" },
      mark: { type: "boolean" }, all: { type: "boolean", default: false }, "from-git": { type: "boolean" },
    },
  });
  if (v.theme && !THEMES.includes(v.theme)) throw new Error(`--theme is ${THEMES.join(" or ")}`);
  if (v.app && /\s/.test(v.app)) throw new Error("a version has no spaces");
  const lessons = loadLessons(), only = [...new Set(given)];
  checkWords(lessons, only);
  if (v.mark) return mark(lessons, only, { all: v.all, theme: v.theme, app: v.app, fromGit: v["from-git"] });
  if (v.app) throw new Error("--app takes a version only with --mark");
  if (!/^\d{1,5}$/.test(v.port)) throw new Error("--port is a number");
  if (v.all || v["from-git"]) throw new Error("--all and --from-git go with --mark");

  if (v.unsure && !v.since) throw new Error("--unsure goes with --since");
  const is = among(only), wants = (theme) => !v.theme || v.theme === theme;
  const found = dueNow({ lessons, since: v.since, unsure: v.unsure, app: v["other-app"] ? appVersion(root) : undefined });
  const due = found.due.filter((d) => wants(d.theme) && is(d.id));
  const themeOf = (file) => (/\.light\.\w+$/.test(file) ? "light" : "dark");
  const copy = found.copy.filter((c) => wants(themeOf(c.to)) && is(c.to));
  const unused = found.unused.filter((u) => wants(themeOf(u.file)) && is(u.file));
  const broken = found.broken.filter((b) => is(b.split(":")[0]));
  const unsure = found.unsure.filter((u) => wants(u.theme) && is(u.id));
  const parts = v.parts === undefined ? null : splitWork(due, Number(v.parts));
  if (due.length || copy.length || unused.length || broken.length) process.exitCode = 1;

  const notes = [];
  if (!v.since && !found.index.size) notes.push("The index is empty. node tools/pictures-due.mjs --mark --from-git makes it from the history.");
  if (found.older) notes.push(`${found.older} pictures were taken with another tools/step-pictures.mjs. If what it draws looks different now, raise the number of that part in DRAWING (tools/lib/pictures-due.mjs).`);
  const versions = new Map();
  for (const themes of found.index.values()) for (const { app } of Object.values(themes)) versions.set(app, (versions.get(app) ?? 0) + 1);
  const others = [...versions].filter(([app]) => app !== appVersion(root));
  if (others.length && !v["other-app"]) notes.push(`${others.map(([app, n]) => `${n} pictures are from SolidCraft ${app}`).join(", ")}; --app counts them as due.`);
  // The panel shows the dark one then, so this is no picture to take, but one to draw.
  const dark = lessons.flatMap((l) => l.steps.filter((s) => is(`${l.id}/${s.id}`)).flatMap((s) => drawn(l, s)))
    .filter(([from]) => !from.endsWith(".light.png") && !fs.existsSync(path.join(root, from.replace(/\.png$/, ".light.png")))).map(([from]) => from);
  if (dark.length && wants("light")) notes.push(`Drawn by hand and without a light twin: ${[...new Set(dark)].sort().join(", ")}.`);

  if (v.words) {
    console.log([...new Set(due.map((d) => d.id))].join(" ") || "none");
    return;
  }
  if (v.json) {
    console.log(JSON.stringify({ due: due.map(({ id, theme, file, why }) => ({ step: id, theme, file, why })), copy, unused, broken, unsure, ...(parts ? { parts } : {}), notes }, null, 2));
    return;
  }

  // A step on a line, with both themes together where the reason is the same.
  const rows = new Map();
  for (const d of due) rows.set(d.id, { ...rows.get(d.id), [d.theme]: d.why.map((w) => WHY[w]).join(", ") });
  let lesson = "";
  for (const d of due) {
    const row = rows.get(d.id);
    if (!row) continue;
    rows.delete(d.id);
    if (d.lesson.id !== lesson) console.log(`${d.lesson.number} ${lesson = d.lesson.id}`);
    console.log(`  ${d.id}: ${row.dark === row.light ? row.dark : THEMES.filter((t) => row[t]).map((t) => `${t}: ${row[t]}`).join("; ")}`);
  }
  if (copy.length) console.log(`To copy again with node tools/drawn-pictures.mjs:\n${copy.map((c) => `  ${c.to}: ${c.why.map((w) => WHY[w])} (${c.from})`).join("\n")}`);
  if (unused.length) console.log(`No longer used:\n${unused.map((u) => `  git rm ${STEPS}/${u.file}`).join("\n")}`);
  if (unsure.length) {
    console.log("To look at, since they came in one commit with a change to what they show (--unsure counts them as due):");
    for (const u of unsure) console.log(`  ${u.file}: ${u.why.map((w) => WHY[w]).join(", ")} in ${u.commit.slice(0, 7)}`);
  }
  if (broken.length) console.log(`Can't be taken:\n${broken.map((b) => `  ${b}`).join("\n")}`);
  for (const [i, part] of (parts ?? []).entries()) {
    console.log(`\nPart ${i + 1} of ${parts.length}, about ${Math.max(1, Math.round(part.seconds / 60))} min:`);
    for (const t of THEMES) if (part[t].length) console.log(`  ${command(t, Number(v.port) + i, part[t])}`);
  }
  for (const note of notes) console.log(`Note: ${note}`);
  const count = (t) => due.filter((d) => d.theme === t).length;
  console.log(due.length ? `${due.length} pictures to take: ${count("dark")} dark, ${count("light")} light, in ${new Set(due.map((d) => d.lesson.id)).size} lessons` : "✓ no picture to take");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exitCode = 2;
  }
}
