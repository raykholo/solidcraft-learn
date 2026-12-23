// tools/check-next.mjs with a stand-in for solidcraft-cli that lists the files it was given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const script = resolve("tools/check-next.mjs");

function check(pictures, error = "") {
  const dir = mkdtempSync(join(tmpdir(), "learn-check-test-"));
  try {
    const steps = join(dir, "plugin/dist/learn-next/pictures/steps");
    mkdirSync(steps, { recursive: true });
    writeFileSync(join(steps, "../../plugin.json"), "{}");
    writeFileSync(join(steps, "../welcome.png"), "");
    for (let i = 0; i < pictures; i++) writeFileSync(join(steps, `${i}.png`), "");
    const cli = join(dir, "cli");
    writeFileSync(cli, `#!/bin/sh\ncd "$3" && find . -type f | sort | head -5\n${error ? `echo "error   ${error}"; exit 1` : ""}\n`, { mode: 0o755 });
    const run = spawnSync(process.execPath, [script], { cwd: dir, encoding: "utf8", env: { ...process.env, SOLIDCRAFT_CLI: cli } });
    return { status: run.status, out: run.stdout + run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check-next: a package within a release's limit is checked as it is", () => {
  const { status, out } = check(3);
  assert.equal(status, 0, out);
  assert.match(out, /steps\/2\.png/);
});

test("check-next: with more than 256 files, everything but the step pictures is still checked", () => {
  const { status, out } = check(300);
  assert.equal(status, 0, out);
  assert.match(out, /302 files/);
  assert.match(out, /plugin\.json/);
  assert.match(out, /welcome\.png/);
  assert.doesNotMatch(out, /steps\//);
  assert.equal(check(300, "entries: something else is wrong").status, 1);
});

test("check-next: more files than our own build takes fails", () => {
  assert.equal(check(1100).status, 1);
});
