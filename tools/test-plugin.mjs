// npm run plugin:test: SolidCraft's own check of plugin/learn, then the plugin's test cases.
import { spawnSync } from "node:child_process";
import { forRelease } from "./package-files.mjs";

const cli = process.env.SOLIDCRAFT_CLI ?? "solidcraft-cli";
const dir = forRelease("plugin/learn");
for (const args of [["check", dir], ["test", dir, "--require-cases"]]) {
  const { status, error } = spawnSync(cli, ["plugin", ...args], { stdio: "inherit" });
  if (error) console.error(`${cli}: ${error.message}`);
  if (status !== 0) process.exit(status ?? 1);
}
