// Finds names in the lessons that the app doesn't have: a field its dialog lacks, an old button name, a tab
// where the tool isn't. The app's names are in content/app-names.json; how they are compared, in
// tools/lib/app-names.mjs.
//
//   node tools/app-names.mjs             all lessons, one line per finding, the surest first
//   node tools/app-names.mjs 61 9        only these lessons (number or id)
//   node tools/app-names.mjs --sure      only what is sure; ends with an error if there is any (for CI)
//   node tools/app-names.mjs doc         writes docs/ui-reference.md from the JSON
//   node tools/app-names.mjs source DIR  after a SolidCraft release: which names of the JSON are no longer in
//                                        the source checked out in DIR, and which buttons are new there
import fs from "node:fs";
import path from "node:path";
import { LEVELS, Names, checkAll, line, reference } from "./lib/app-names.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const data = JSON.parse(read("content/app-names.json"));
const args = process.argv.slice(2);

if (args[0] === "doc") {
  fs.writeFileSync(path.join(root, "docs/ui-reference.md"), reference(data));
  console.log(`docs/ui-reference.md: ${data.tabs.length} tabs, ${Object.keys(data.dialogs).length} dialogs, SolidCraft ${data.app}`);
} else if (args[0] === "source") {
  if (!args[1]) { console.error("usage: node tools/app-names.mjs source DIR"); process.exit(2); }
  const gone = compareWithSource(path.resolve(args[1]));
  gone.forEach((l) => console.log(l));
  console.log(gone.length ? `${gone.length} names to look at` : "every name is still in its file, and no button is new");
  process.exitCode = gone.length ? 1 : 0;
} else {
  const version = read(".solidcraft-version").trim();
  if (version !== data.app) console.error(`The names are from SolidCraft ${data.app}, the lessons are for ${version}: update content/app-names.json first.`);
  const only = args.filter((a) => !a.startsWith("--"));
  const all = fs.readdirSync(path.join(root, "content/lessons")).filter((f) => f.endsWith(".json")).sort()
    .map((f) => JSON.parse(read(`content/lessons/${f}`)));
  const asked = (l, a) => a === l.id || Number(a) === l.number;
  const missing = only.filter((a) => !all.some((l) => asked(l, a)));
  if (missing.length) { console.error(`no lesson ${missing.join(", ")}`); process.exit(2); }
  const lessons = all.filter((l) => !only.length || only.some((a) => asked(l, a)));
  const found = checkAll(new Names(data), lessons);
  for (const level of args.includes("--sure") ? ["sure"] : LEVELS) {
    const these = found.filter((f) => f.level === level);
    if (these.length) console.log(`\n${level} (${these.length})\n${these.map((f) => `  ${line(f)}`).join("\n")}`);
  }
  const sure = found.filter((f) => f.level === "sure").length;
  console.log(`\n${lessons.length} lessons, ${found.length} findings, ${sure} of them sure`);
  if (args.includes("--sure") && sure) process.exitCode = 1;
}

/** Names that are neither in the files their entry names, nor there as an id the catalog translates; and
 *  buttons the source has that the JSON lacks. */
function compareWithSource(dir) {
  const locales = path.join(dir, "assets/locales"), pending = path.join(locales, "pending");
  const english = JSON.parse(fs.readFileSync(path.join(locales, "en.json"), "utf8"));
  if (fs.existsSync(pending)) for (const f of fs.readdirSync(pending)) if (f.endsWith(".json")) {
    for (const [id, text] of Object.entries(JSON.parse(fs.readFileSync(path.join(pending, f), "utf8")).en ?? {})) english[id] ??= text;
  }
  const ids = new Map();
  for (const [id, text] of Object.entries(english)) ids.set(text, [...(ids.get(text) ?? []), id]);
  const out = [];
  const look = (where, from, labels) => {
    from.filter((f) => !fs.existsSync(path.join(dir, f))).forEach((f) => out.push(`${where}: no file ${f}`));
    const text = from.flatMap((f) => filesIn(path.join(dir, f))).map((f) => fs.readFileSync(f, "utf8")).join("\n");
    const catalog = from.some((f) => f.startsWith("assets/locales"));
    for (const label of new Set(labels)) {
      if (text.includes(`"${label}"`) || (ids.get(label) ?? []).some((id) => text.includes(`"${id}"`)) || (catalog && ids.has(label))) continue;
      out.push(`${where}: ${label}`);
    }
  };
  const numbers = (c) => !/^\d+$/.test(c) && !/^[+−-][XYZ]$/.test(c);
  for (const [id, d] of Object.entries(data.dialogs)) look(id, d.from, [d.dialog, ...d.fields.flatMap((f) => [f.label, ...(f.choices ?? []).filter(numbers)])]);
  for (const [id, w] of Object.entries(data.windows)) look(id, w.from, [w.name, ...w.labels]);
  for (const e of data.elsewhere) look("elsewhere", [e.from], e.labels);
  look("commands", data.source.tabs_from, Object.values(data.commands).flatMap((c) => [c.name, c.button]).filter(Boolean));
  // The tabs: every button must still be listed for its group.
  const ribbon = fs.readFileSync(path.join(dir, "crates/engine/src/ribbon.rs"), "utf8");
  for (const tab of data.tabs) for (const g of tab.groups) {
    if (!ribbon.includes(`panel: "${g.key}"`)) out.push(`${tab.name}: no group ${g.key}`);
    for (const id of g.buttons) if (!ribbon.includes(`"${id}"`)) out.push(`${tab.name}, ${g.name}: no button ${id}`);
  }
  // The other way round: what is new in a tab the JSON has.
  let sections = 0;
  const table = ribbon.match(/\bSECTIONS: &\[Section\] = &\[([\s\S]*?)\n\];/)?.[1] ?? "";
  for (const [, key, panel, shown, ids] of table.matchAll(/Section \{\s*tab: "([^"]+)",\s*panel: "([^"]+)",\s*promoted: (\d+),\s*ids: &\[([^\]]*)\]/g)) {
    sections++;
    const tab = data.tabs.find((t) => t.key === key);
    if (!tab) continue;
    const group = tab.groups.find((g) => g.key === panel);
    if (!group) { out.push(`${tab.name}: new group ${panel}`); continue; }
    const now = [...ids.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    now.filter((id) => !group.menu.includes(id)).forEach((id) => out.push(`${tab.name}, ${group.name}: new command ${id}`));
    const buttons = now.slice(0, Number(shown));
    if (buttons.join() !== group.buttons.join()) out.push(`${tab.name}, ${group.name}: the buttons are now ${buttons.join(", ") || "none"}`);
  }
  if (!sections) out.push("crates/engine/src/ribbon.rs: its groups are written differently now, so new buttons weren't looked for");
  return out;
}

/** A file, or every source file below a folder. */
function filesIn(at) {
  if (!fs.existsSync(at)) return [];
  if (fs.statSync(at).isFile()) return [at];
  return fs.readdirSync(at, { recursive: true, encoding: "utf8" }).filter((f) => /\.(rs|json)$/.test(f)).map((f) => path.join(at, f));
}
