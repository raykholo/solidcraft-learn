// plugin check for learn-next.zip. That package asks for capabilities from the SolidCraft fork that
// no release has yet, so a released solidcraft-cli reports each as one it "does not have". Those
// errors, and only those, are expected: any other error fails as usual. Once a release has every
// capability in plugin.next.json (and room for as many files), the check passes outright. A released cli stops at the unknown
// capability, so until then the release package's own full check covers the shared manifest and code.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const cli = process.env.SOLIDCRAFT_CLI ?? "solidcraft-cli";
const extra = JSON.parse(readFileSync(new URL("../plugin/learn/plugin.next.json", import.meta.url), "utf8")).extra_capabilities ?? [];
const run = spawnSync(cli, ["plugin", "check", "plugin/dist/learn-next"], { encoding: "utf8" });
const out = `${run.stdout}${run.stderr}`;
process.stdout.write(out);
if (run.status === 0) process.exit(0);
const errors = out.split("\n").filter((l) => /^\s*error\s{2,}/.test(l));
// "capabilities: needs timer 0.1, which this version of SolidCraft does not have"
// The host with those capabilities takes as many files in a .zip as in a folder: 1024, where a release takes 256.
const files = readdirSync("plugin/dist/learn-next", { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length;
const expected = (l) => {
  if (/the package has more than 256 files/.test(l)) return files <= 1024;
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
