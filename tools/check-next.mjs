// plugin check for learn-next.zip. That package asks for capabilities from the SolidCraft fork that
// no release has yet, so a released solidcraft-cli reports each as one it "does not have". Those
// errors, and only those, are expected: any other error fails as usual. Once a release has every
// capability in plugin.next.json, the check passes outright. A released cli stops at the unknown
// capability, so until then the release package's own full check covers the shared manifest and code.
// A release also takes at most 256 files, and our own build 1024. A package with more is checked as a copy
// without the pictures of single steps, so that this limit doesn't hide what else is wrong.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packageFiles, tooMany } from "./package-files.mjs";

const cli = process.env.SOLIDCRAFT_CLI ?? "solidcraft-cli";
const extra = JSON.parse(readFileSync(new URL("../plugin/learn/plugin.next.json", import.meta.url), "utf8")).extra_capabilities ?? [];
const RELEASE_ENTRIES = 256;
const pkg = "plugin/dist/learn-next";
const files = packageFiles(pkg, readdirSync(pkg));
if (tooMany(files)) {
  console.error(`✗ ${tooMany(files)}`);
  process.exit(1);
}
let checked = pkg;
if (files.length > RELEASE_ENTRIES) {
  const temp = mkdtempSync(join(tmpdir(), "learn-check-"));
  process.on("exit", () => rmSync(temp, { recursive: true, force: true }));
  checked = join(temp, "learn-next");
  // pictures/welcome.png stays: the panel is declared with it.
  cpSync(pkg, checked, { recursive: true, filter: (from) => !/[\\/]pictures[\\/][^\\/]+[\\/]/.test(from.slice(pkg.length)) });
  console.log(`${files.length} files; checked without the pictures of single steps`);
}
const run = spawnSync(cli, ["plugin", "check", checked], { encoding: "utf8" });
const out = `${run.stdout}${run.stderr}`;
process.stdout.write(out);
if (run.status === 0) process.exit(0);
const errors = out.split("\n").filter((l) => /^\s*error\s{2,}/.test(l));
// "capabilities: needs timer 0.1, which this version of SolidCraft does not have"
const expected = (l) => {
  const m = l.match(/capabilities: needs (\S+) (\d+\.\d+), which this version of SolidCraft does not have/);
  return m && extra.includes(`${m[1]}@${m[2]}`);
};
const other = errors.filter((l) => !expected(l));
if (errors.length && other.length === 0) {
  console.log(`✓ learn-next: only the fork capabilities this release lacks (${extra.join(", ")})`);
  process.exit(0);
}
console.error(other.length ? "✗ learn-next has errors besides the fork capabilities" : "✗ plugin check failed");
process.exit(1);
