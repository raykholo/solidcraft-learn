// Proves the content/presentation split: no text from any lesson or the glossary
// appears in any presenter's code or pages. The presenter may only learn what to
// say by reading content/ at run time.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

// Every prose string in the content: titles, narration, tasks, hints, summaries, definitions.
const PROSE = new Set(["title", "summary", "narration", "task", "text", "goal", "slow", "outro", "hints", "term", "definition"]);
const phrases = [];
function collect(node, key) {
  if (typeof node === "string") {
    if (PROSE.has(key)) phrases.push(node);
  } else if (Array.isArray(node)) {
    for (const x of node) collect(x, key);
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) collect(v, k);
  }
}
for (const f of walk(path.join(root, "content"))) {
  if (f.endsWith(".json")) collect(JSON.parse(fs.readFileSync(f, "utf8")), null);
}

// Prose is compared on runs of 5 words, so a copied sentence is caught even when
// re-wrapped. A short string of 2-4 words (a title, a term) counts only as a whole, exact literal
// ("Draw a circle" in quotes or between tags), so ordinary vocabulary is not a leak.
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const shingles = new Map();
const shorts = [];
for (const p of phrases) {
  const w = norm(p).split(" ");
  if (w.length < 5) {
    if (w.length >= 2) shorts.push(p); // a lone word is vocabulary, not content
    continue;
  }
  for (let i = 0; i + 5 <= w.length; i++) shingles.set(w.slice(i, i + 5).join(" "), p);
}

// Every presenter: the development window, the tutor tool and skill, and the SolidCraft plugin.
const PRESENTERS = ["presenter", "tutor", "tools/tutor.mjs", "plugin/learn-src/src", "plugin/learn-src/build.rs", "plugin/learn/plugin.json"];
const files = PRESENTERS.flatMap((p) => {
  const full = path.join(root, p);
  return fs.statSync(full).isDirectory() ? [...walk(full)] : [full];
});
const leaks = [];
for (const f of files) {
  if (!/\.(mjs|js|html|css|json|rs|md)$/.test(f)) continue;
  const raw = fs.readFileSync(f, "utf8");
  const text = " " + norm(raw) + " ";
  for (const [sh, src] of shingles) {
    if (text.includes(` ${sh} `)) leaks.push(`${path.relative(root, f)} contains lesson text "${sh}" (from: "${src.slice(0, 60)}…")`);
  }
  for (const t of shorts) {
    if ([`"${t}"`, `'${t}'`, `\`${t}\``, `>${t}<`].some((q) => raw.includes(q))) {
      leaks.push(`${path.relative(root, f)} contains the content string "${t}"`);
    }
  }
}

if (leaks.length) {
  console.error(leaks.map((l) => `✗ ${l}`).join("\n"));
  process.exit(1);
}
console.log(`✓ no presenter (${files.length} files) holds any of the ${phrases.length} content strings`);
