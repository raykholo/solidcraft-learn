// What goes into the plugin's zip: files only, since an entry for each folder would count, too. Our own app build
// takes 4096 entries (from 0.69.0-learn.8); SolidCraft 0.69 takes 256, and its package has no pictures.
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

export const MAX_ENTRIES = 4096;

/** The files under each of `names` in `dir`, as zip will list them. */
export function packageFiles(dir, names) {
  return names.flatMap((name) => {
    if (!statSync(join(dir, name)).isDirectory()) return [name];
    return packageFiles(dir, readdirSync(join(dir, name)).map((child) => `${name}/${child}`));
  });
}

/** Why a package of these files is refused, or null. */
export function tooMany(files) {
  if (files.length <= MAX_ENTRIES) return null;
  return `The package would have ${files.length} entries, and SolidCraft takes at most ${MAX_ENTRIES}: remove some pictures.`;
}

// As many as a SolidCraft release takes.
const RELEASE_ENTRIES = 256;

/** The test cases in `dir` for an entry its manifest doesn't declare: those are for the next build only. */
export function casesForOthers(dir) {
  const read = (file) => JSON.parse(readFileSync(join(dir, file), "utf8"));
  if (!existsSync(join(dir, "tests"))) return [];
  const names = (read("plugin.json").runtime?.entries ?? []).map((e) => e.name);
  return readdirSync(join(dir, "tests")).filter((f) => f.endsWith(".json")).map((f) => `tests/${f}`).filter((f) => {
    const { entry } = read(f);
    return entry !== undefined && !names.includes(entry);
  });
}

/**
 * The package folder a release's `plugin check` and `plugin test` can look at: `dir`, or if it has too many files,
 * a copy without the pictures of single steps, so that this limit doesn't hide what else is wrong. Test cases for
 * an entry this package doesn't have are left out of the copy, too. The copy is gone when this process ends.
 * pictures/welcome.png stays: the panel is declared with it.
 */
export function forRelease(dir) {
  const files = packageFiles(dir, readdirSync(dir));
  const many = files.length > RELEASE_ENTRIES;
  const others = casesForOthers(dir);
  if (!many && !others.length) return dir;
  const temp = mkdtempSync(join(tmpdir(), "learn-check-"));
  process.on("exit", () => rmSync(temp, { recursive: true, force: true }));
  const copy = join(temp, basename(dir));
  const left = (name) => (many && /^pictures\/[^/]+\//.test(name)) || others.includes(name);
  cpSync(dir, copy, { recursive: true, filter: (from) => !left(from.slice(dir.length + 1).replaceAll("\\", "/")) });
  if (many) console.log(`${dir}: ${files.length} files; checked without the pictures of single steps`);
  if (others.length) console.log(`${dir}: without ${others.join(", ")}, for an entry only the next build has`);
  return copy;
}
