#!/usr/bin/env node
// Builds the Learn plugin package: plugin/learn/learn.wasm and plugin/dist/learn.zip.
//
//   node tools/build-plugin.mjs                 cargo build, then wrap and zip
//   LEARN_MODULE=path/to/learn_src.wasm node tools/build-plugin.mjs   wrap and zip a module built elsewhere
//
// Needs Rust with the wasm32-unknown-unknown target, wasm-tools and zip. Before building it checks
// that the manifest lists every command the lessons run, since a plugin may run only those.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = join(root, "plugin", "learn");
const manifest = JSON.parse(readFileSync(join(pkg, "plugin.json"), "utf8"));

// Every command and standard view the lessons use must be in runtime.commands.
const used = new Set();
const VIEW = { iso: "view.isometric" };
const walk = (x) => {
  if (Array.isArray(x)) return x.forEach(walk);
  if (x && typeof x === "object") {
    if (typeof x.command === "string") used.add(x.command);
    if (typeof x.view === "string") used.add(VIEW[x.view] ?? `view.${x.view}`);
    Object.values(x).forEach(walk);
  }
};
const lessonsDir = join(root, "content", "lessons");
for (const f of readdirSync(lessonsDir).filter((f) => f.endsWith(".json"))) walk(JSON.parse(readFileSync(join(lessonsDir, f), "utf8")));
const listed = new Set(manifest.runtime.commands);
const missing = [...used].filter((c) => !listed.has(c));
if (missing.length) {
  console.error(`✗ plugin/learn/plugin.json must list these commands in runtime.commands: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`✓ the manifest lists all ${used.size} commands the lessons use`);

let module = process.env.LEARN_MODULE;
if (!module) {
  const crate = join(root, "plugin", "learn-src");
  execFileSync("cargo", ["build", "--release", "--target", "wasm32-unknown-unknown", "--manifest-path", join(crate, "Cargo.toml")], { stdio: "inherit" });
  const target = process.env.CARGO_TARGET_DIR ?? join(crate, "target");
  module = join(target, "wasm32-unknown-unknown", "release", "learn_src.wasm");
}
if (!existsSync(module)) {
  console.error(`✗ no module at ${module}`);
  process.exit(1);
}
execFileSync("wasm-tools", ["component", "new", module, "-o", join(pkg, manifest.runtime.module)], { stdio: "inherit" });
const dist = join(root, "plugin", "dist");
mkdirSync(dist, { recursive: true });
rmSync(join(dist, "learn.zip"), { force: true });
// The package is the manifest and the component; tests stay out of it.
execFileSync("zip", ["-q", "-X", join(dist, "learn.zip"), "plugin.json", manifest.runtime.module], { cwd: pkg, stdio: "inherit" });
console.log(`✓ plugin/dist/learn.zip`);
