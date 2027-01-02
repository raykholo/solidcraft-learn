// Puts a published version into the Homebrew and Scoop entries, with the checksums of the files that are really there.
//   node tools/packages.mjs 0.1.16
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);

/** Both entries with the new version and checksums. `sums` is the text of the release's SHA256SUMS.txt. */
export function entries({ cask, manifest, version, sums }) {
  const sum = (file) => {
    const line = sums.split("\n").find((l) => l.endsWith(` ${file}`) || l.endsWith(`*${file}`));
    if (!/^[0-9a-f]{64} /.test(line ?? "")) throw new Error(`${file} is not in SHA256SUMS.txt`);
    return line.slice(0, 64);
  };
  const setup = `SolidCraft-Learn-${version}-windows-setup.exe`;
  const json = JSON.parse(manifest);
  json.version = version;
  json.architecture["64bit"] = {
    url: `https://github.com/raykholo/solidcraft-learn/releases/download/v${version}/${setup}`,
    hash: sum(setup),
  };
  return {
    cask: cask
      .replace(/^ {2}version ".*"$/m, `  version "${version}"`)
      .replace(/^ {2}sha256 ".*"$/m, `  sha256 "${sum(`SolidCraft-Learn-${version}-macos.dmg`)}"`),
    manifest: `${JSON.stringify(json, null, 4)}\n`,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = process.argv[2];
  if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) throw new Error("usage: node tools/packages.mjs <version>");
  const from = `https://github.com/raykholo/solidcraft-learn/releases/download/v${version}/SHA256SUMS.txt`;
  const answer = await fetch(from);
  if (!answer.ok) throw new Error(`${from}: ${answer.status}`);
  const files = { cask: new URL("Casks/solidcraft-learn.rb", root), manifest: new URL("bucket/solidcraft-learn.json", root) };
  const now = entries({
    cask: fs.readFileSync(files.cask, "utf8"), manifest: fs.readFileSync(files.manifest, "utf8"), version, sums: await answer.text(),
  });
  for (const [name, file] of Object.entries(files)) fs.writeFileSync(file, now[name]);
  console.log(`Homebrew and Scoop now give ${version}.`);
}
