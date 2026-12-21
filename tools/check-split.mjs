// Proves the content/presentation split: no text from any lesson or the glossary
// appears in the presenter's code or pages. The presenter may only learn what to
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
const PROSE = new Set(["title", "summary", "narration", "task", "hints", "term", "definition"]);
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

// Compare on runs of 5 words, so a copied sentence is caught even when re-wrapped,
// while ordinary UI words ("Next", "Show me") are not.
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const shingles = new Map();
for (const p of phrases) {
  const w = norm(p).split(" ");
  if (w.length < 5) {
    if (w.length >= 3) shingles.set(w.join(" "), p);
    continue;
  }
  for (let i = 0; i + 5 <= w.length; i++) shingles.set(w.slice(i, i + 5).join(" "), p);
}

const leaks = [];
for (const f of walk(path.join(root, "presenter"))) {
  if (!/\.(mjs|js|html|css|json)$/.test(f)) continue;
  const text = " " + norm(fs.readFileSync(f, "utf8")) + " ";
  for (const [sh, src] of shingles) {
    if (text.includes(` ${sh} `)) leaks.push(`${path.relative(root, f)} contains lesson text "${sh}" (from: "${src.slice(0, 60)}…")`);
  }
}

if (leaks.length) {
  console.error(leaks.map((l) => `✗ ${l}`).join("\n"));
  process.exit(1);
}
console.log(`✓ presenter holds none of the ${phrases.length} content strings`);
