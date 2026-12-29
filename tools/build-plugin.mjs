#!/usr/bin/env node
// Builds the Learn plugin package: plugin/learn/learn.wasm and plugin/dist/learn.zip.
//
//   node tools/build-plugin.mjs                 cargo build, then wrap and zip
//   LEARN_MODULE=path/to/learn_src.wasm node tools/build-plugin.mjs   wrap and zip a module built elsewhere
//
// Needs Rust with the wasm32-unknown-unknown target, wasm-tools and zip. Before building it checks
// that the manifest lists every command the lessons run, since a plugin may run only those.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, cpSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LIMIT, commandsUsed } from "./commands-used.mjs";
import { packageFiles, tooMany } from "./package-files.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const next = process.argv.includes("--next");
const source = join(root, "plugin", "learn");
const dist = join(root, "plugin", "dist");
const name = next ? "learn-next" : "learn";
const pkg = next ? join(dist, name) : source;
const manifest = JSON.parse(readFileSync(join(source, "plugin.json"), "utf8"));

let nextPictures;
if (next) {
  const { extra_capabilities = [], drop_capabilities = [], extra_entries = [], extra_listeners = [], extra_commands = [], runtime_ui, pictures, extra_files = [], optional_files = [], ...overlay } = JSON.parse(readFileSync(join(source, "plugin.next.json"), "utf8"));
  Object.assign(manifest, overlay, { capabilities: [...new Set([...manifest.capabilities, ...extra_capabilities])] });
  // One ui@ capability: the next build's panel (ui@0.4 with ui-controls@0.1) replaces ui@0.1.
  manifest.capabilities = manifest.capabilities.filter((c) => !drop_capabilities.includes(c));
  // The next build's Lesson tab is the app's own controls; describe() in lib.rs returns the same.
  if (runtime_ui) manifest.runtime.ui = runtime_ui;
  // Export and Import progress are in the next build only. A released host keeps Install greyed out
  // until a folder is typed for every files permission, so the release package asks for none. The next
  // build's host has deferred-folders@0.1: it asks for the folder the first time one of them runs.
  manifest.runtime.permissions = { files: extra_files, ...manifest.runtime.permissions };
  for (const file of extra_files) if (optional_files.includes(file.name)) file.optional = true;
  nextPictures = pictures;
  // Export and Import, and entries only the next build's host calls (a timer's tick), the latter with "host_ui": false so no menu or
  // ribbon shows them. The release manifest leaves them out, since nothing there calls them.
  manifest.runtime.entries.push(...extra_entries);
  manifest.runtime.listeners.push(...extra_listeners);
  // Host commands only the fork has (plugin.undo_own), kept sorted with the rest.
  manifest.runtime.commands = [...new Set([...manifest.runtime.commands, ...extra_commands])].sort();
  delete manifest.extra_capabilities;
}

// Every command and standard view the lessons use must be in runtime.commands.
const lessonsDir = join(root, "content", "lessons");
const lessons = readdirSync(lessonsDir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(lessonsDir, f), "utf8")));
const used = commandsUsed(lessons, { next });
// A host takes at most 128 runtime.commands items. The next build's host has command namespaces
// (RFC 0015 4p): an item "drawing.view.*" grants every command under it, expanded at install. A
// pattern also grants commands the lessons never run, and some of those need permissions this
// plugin doesn't ask for (assembly.* reaches assembly.propagate, which writes files; the host
// refuses the package). So only as few namespaces as needed are collapsed, the narrowest first.
if (next && manifest.runtime.commands.length > LIMIT) {
  let list = manifest.runtime.commands;
  while (list.length > LIMIT) {
    const prefixes = new Map();
    for (const c of list.filter((c) => !c.endsWith(".*"))) {
      const parts = c.split(".");
      for (let i = 1; i < parts.length; i++) {
        const ns = parts.slice(0, i).join(".");
        prefixes.set(ns, [...(prefixes.get(ns) ?? []), c]);
      }
    }
    // The deepest namespace that saves anything; the most commands among equals.
    const [ns, cs] = [...prefixes].filter(([, cs]) => cs.length > 1).sort(([a, x], [b, y]) => b.split(".").length - a.split(".").length || y.length - x.length)[0] ?? [];
    if (!ns) break;
    list = [...list.filter((c) => !cs.includes(c)), `${ns}.*`].sort();
  }
  manifest.runtime.commands = list;
  manifest.capabilities = [...new Set([...manifest.capabilities, "command-namespaces@0.1"])];
}
if (manifest.runtime.commands.length > LIMIT) {
  console.error(`✗ runtime.commands has ${manifest.runtime.commands.length} items; a host takes at most ${LIMIT}. Mark a lesson that needs more with host_needs ["command-namespaces"] and move its commands to plugin.next.json.`);
  process.exit(1);
}
const patterns = manifest.runtime.commands.filter((c) => c.endsWith(".*")).map((c) => c.slice(0, -1));
const listed = { has: (c) => manifest.runtime.commands.includes(c) || patterns.some((p) => c.startsWith(p)) };
const missing = [...used].filter((c) => !listed.has(c));
if (missing.length) {
  console.error(`✗ plugin/learn/plugin.json must list these commands in runtime.commands: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`✓ the manifest lists all ${used.size} commands the lessons use`);

let module = next ? process.env.LEARN_NEXT_MODULE : process.env.LEARN_MODULE;
if (!module) {
  const crate = join(root, "plugin", "learn-src");
  execFileSync("cargo", ["build", "--release", "--target", "wasm32-unknown-unknown", "--manifest-path", join(crate, "Cargo.toml"), ...(next ? ["--features", "next"] : [])], { stdio: "inherit" });
  const target = process.env.CARGO_TARGET_DIR ?? join(crate, "target");
  module = join(target, "wasm32-unknown-unknown", "release", "learn_src.wasm");
}
if (!existsSync(module)) {
  console.error(`✗ no module at ${module}`);
  process.exit(1);
}
if (next) {
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(pkg, "plugin.json"), JSON.stringify(manifest, null, 2) + "\n");
  cpSync(join(source, "tests"), join(pkg, "tests"), { recursive: true });
}
execFileSync("wasm-tools", ["component", "new", module, "-o", join(pkg, manifest.runtime.module)], { stdio: "inherit" });
mkdirSync(dist, { recursive: true });
rmSync(join(dist, `${name}.zip`), { force: true });
// Whoever has only the zip can read what it may be used for: our license, the lessons' and the packages' in the module.
const text = (...at) => readFileSync(join(root, ...at), "utf8").trim();
writeFileSync(join(pkg, "LICENSES.txt"), [
  "SolidCraft Learn: the code", text("LICENSE"),
  "SolidCraft Learn: the lessons, by the SolidCraft Learn authors", text("content", "LICENSE.md"),
  text("plugin", "learn", "CREDITS.txt"),
].join("\n\n") + "\n");
// The package is the manifest, the component and the licenses; tests stay out of it.
// The next package carries the pictures its panel declares (PNG, at most 512 KiB each).
const packed = ["plugin.json", manifest.runtime.module, "LICENSES.txt"];
if (next && nextPictures) {
  // The Lesson tab names pictures/lessons/<id>.png for every lesson (tools/lesson-pictures.mjs).
  const missing = readdirSync(new URL("../content/lessons/", import.meta.url)).filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(new URL(`../content/lessons/${f}`, import.meta.url), "utf8")).id)
    .filter((id) => !existsSync(join(source, nextPictures, "lessons", `${id}.png`)));
  if (missing.length) throw new Error(`no picture for ${missing.join(", ")}: run node tools/lesson-pictures.mjs ${missing.join(" ")}`);
  // steps/index.json says what each picture shows, for tools/pictures-due.mjs only.
  cpSync(join(source, nextPictures), join(pkg, "pictures"), { recursive: true, filter: (from) => !from.endsWith("index.json") });
  packed.push("pictures");
}
const refusal = tooMany(packageFiles(pkg, packed));
if (refusal) {
  console.error(`✗ ${refusal}`);
  process.exit(1);
}
// -D: no entry for a folder, since each would count against that limit.
execFileSync("zip", ["-q", "-X", "-D", "-r", join(dist, `${name}.zip`), ...packed], { cwd: pkg, stdio: "inherit" });
console.log(`✓ plugin/dist/${name}.zip`);
