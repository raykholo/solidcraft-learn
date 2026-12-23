import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_ENTRIES, packageFiles, tooMany } from "../tools/package-files.mjs";

const source = fileURLToPath(new URL("../plugin/learn/", import.meta.url));

test("a package lists its files and no folders", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learn-package-"));
  fs.mkdirSync(path.join(dir, "pictures", "steps"), { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), "{}");
  fs.writeFileSync(path.join(dir, "pictures", "steps", "a.png"), "");
  assert.deepEqual(packageFiles(dir, ["plugin.json", "pictures"]), ["plugin.json", "pictures/steps/a.png"]);
  fs.rmSync(dir, { recursive: true, force: true });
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

test("the build leaves folder entries out of the zip", () => {
  const build = fs.readFileSync(new URL("../tools/build-plugin.mjs", import.meta.url), "utf8");
  assert.match(build, /\["-q", "-X", "-D", "-r"/);
});
