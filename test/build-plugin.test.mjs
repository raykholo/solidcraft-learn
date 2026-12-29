import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_ENTRIES, casesForOthers, forRelease, packageFiles, tooMany } from "../tools/package-files.mjs";

const source = fileURLToPath(new URL("../plugin/learn/", import.meta.url));

test("a package lists its files and no folders", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learn-package-"));
  fs.mkdirSync(path.join(dir, "pictures", "steps"), { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), "{}");
  fs.writeFileSync(path.join(dir, "pictures", "steps", "a.png"), "");
  assert.deepEqual(packageFiles(dir, ["plugin.json", "pictures"]), ["plugin.json", "pictures/steps/a.png"]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a test case for an entry the package lacks is left out", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learn-cases-"));
  fs.mkdirSync(path.join(dir, "tests"));
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ runtime: { entries: [{ name: "next" }] } }));
  fs.writeFileSync(path.join(dir, "tests", "a.json"), JSON.stringify({ entry: "next" }));
  assert.equal(forRelease(dir), dir, "nothing to leave out");
  fs.writeFileSync(path.join(dir, "tests", "b.json"), JSON.stringify({ entry: "again" }));
  assert.deepEqual(casesForOthers(dir), ["tests/b.json"]);
  assert.deepEqual(fs.readdirSync(path.join(forRelease(dir), "tests")), ["a.json"]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("Start over has its entry, and only in the next build", () => {
  assert.deepEqual(casesForOthers(source).filter((f) => !f.includes("again")), []);
  const next = JSON.parse(fs.readFileSync(path.join(source, "plugin.next.json"), "utf8"));
  assert.ok(next.extra_entries.some((e) => e.name === "again" && e.effect === "edit"));
  const stock = JSON.parse(fs.readFileSync(path.join(source, "plugin.json"), "utf8")).runtime.commands;
  for (const c of ["timeline.delete", "edit.checkpoint", "edit.restore_checkpoint", "component.activate", "drawing.close"]) assert.ok([...stock, ...next.extra_commands].includes(c), c);
  assert.deepEqual(next.extra_commands.filter((c) => stock.includes(c)), []);
});

test("above the limit the build says so", () => {
  assert.equal(tooMany(Array(MAX_ENTRIES).fill("f")), null);
  assert.match(tooMany(Array(MAX_ENTRIES + 1).fill("f")), new RegExp(`${MAX_ENTRIES + 1} entries.*at most ${MAX_ENTRIES}`));
});

test("the pictures, the manifest and the module still fit", () => {
  // The module is built by CI, so it is counted here without being there.
  const files = [...packageFiles(source, ["plugin.json", "pictures"]), "learn.wasm"];
  assert.equal(tooMany(files), null);
});

test("the credits name every package in the module", () => {
  const lock = fs.readFileSync(new URL("../plugin/learn-src/Cargo.lock", import.meta.url), "utf8");
  const needs = new Map(lock.split("[[package]]").slice(1).map((p) => [
    p.match(/^name = "(.+)"$/m)[1],
    [...(p.match(/^dependencies = \[([\s\S]*?)\]/m)?.[1] ?? "").matchAll(/"([^" ]+)[^"]*"/g)].map((m) => m[1]),
  ]));
  // These run while building and leave nothing of themselves in the module.
  const buildOnly = ["serde_derive", "wit-bindgen-rust-macro"];
  const inside = new Set();
  const add = (name) => needs.get(name).filter((n) => !buildOnly.includes(n) && !inside.has(n)).forEach((n) => { inside.add(n); add(n); });
  add("learn-src");
  assert.ok(inside.size > 3);
  const credits = fs.readFileSync(path.join(source, "CREDITS.txt"), "utf8");
  for (const n of inside) assert.match(credits, new RegExp(`[ ,]${n}[:,]`), n);
});

test("each version has its release notes, in words for learners", () => {
  for (const f of ["plugin.json", "plugin.next.json"]) {
    const { version } = JSON.parse(fs.readFileSync(path.join(source, f), "utf8"));
    const notes = fs.readFileSync(new URL(`../docs/releases/v${version}.md`, import.meta.url), "utf8");
    assert.ok(notes.trim().length > 40, version);
    assert.doesNotMatch(notes, /What's Changed|Full Changelog|\/pull\//, version);
  }
});

test("the build leaves folder entries out of the zip", () => {
  const build = fs.readFileSync(new URL("../tools/build-plugin.mjs", import.meta.url), "utf8");
  assert.match(build, /\["-q", "-X", "-D", "-r"/);
});

test("entry names are ones SolidCraft takes, and every button has its entry", () => {
  // A released solidcraft-cli stops before it looks at the next manifest's names.
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../plugin/learn/${f}`, import.meta.url), "utf8"));
  const next = read("plugin.next.json");
  const names = [...read("plugin.json").runtime.entries, ...next.extra_entries].map((e) => e.name);
  for (const n of names) assert.match(n, /^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/);
  for (const node of next.runtime_ui.panels[0].layout.nodes) for (const b of node.widget.toolbar ?? []) assert.ok(names.includes(b.entry), b.entry);
});
