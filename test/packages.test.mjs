import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { entries } from "../tools/packages.mjs";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const cask = read("Casks/solidcraft-learn.rb");
const manifest = read("bucket/solidcraft-learn.json");
const [mac, windows] = ["a".repeat(64), "b".repeat(64)];
const sums = `${mac}  SolidCraft-Learn-9.8.7-macos.dmg\n${windows}  SolidCraft-Learn-9.8.7-windows-setup.exe\n`;

test("a new version goes into both entries with its own checksums", () => {
  const now = entries({ cask, manifest, version: "9.8.7", sums });
  assert.match(now.cask, /^ {2}version "9\.8\.7"$/m);
  assert.ok(now.cask.includes(`sha256 "${mac}"`));
  const json = JSON.parse(now.manifest);
  assert.equal(json.version, "9.8.7");
  assert.equal(json.architecture["64bit"].hash, windows);
  assert.ok(json.architecture["64bit"].url.endsWith("/v9.8.7/SolidCraft-Learn-9.8.7-windows-setup.exe"));
});

test("a file without a checksum stops it", () => {
  assert.throws(() => entries({ cask, manifest, version: "9.8.8", sums }), /is not in SHA256SUMS/);
});

test("both entries give the same version, with real checksums", () => {
  const json = JSON.parse(manifest);
  assert.ok(cask.includes(`version "${json.version}"`));
  for (const sum of [cask.match(/sha256 "(.*)"/)[1], json.architecture["64bit"].hash]) assert.match(sum, /^(?!0{64})[0-9a-f]{64}$/);
});
