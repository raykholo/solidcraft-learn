// npm run plugin:test: SolidCraft's own check of plugin/learn and of the zip people install, then the plugin's test cases.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { forRelease } from "./package-files.mjs";

const cli = process.env.SOLIDCRAFT_CLI ?? "solidcraft-cli";
const dir = forRelease("plugin/learn");
const zip = "plugin/dist/learn.zip";
for (const args of [["check", dir], ...(existsSync(zip) ? [["check", zip]] : []), ["test", dir, "--require-cases"]]) {
  const { status, error } = spawnSync(cli, ["plugin", ...args], { stdio: "inherit" });
  if (error) console.error(`${cli}: ${error.message}`);
  if (status !== 0) process.exit(status ?? 1);
}
