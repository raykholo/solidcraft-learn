// What goes into the plugin's zip: files only, since an entry for each folder would count, too. Our own app build
// takes 1024 entries, as many as an installed plugin folder; SolidCraft 0.69 takes 256, and its package has no pictures.
import { cpSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

export const MAX_ENTRIES = 1024;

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

/**
 * The package folder a release's `plugin check` and `plugin test` can look at: `dir`, or if it has too many files,
 * a copy without the pictures of single steps, so that this limit doesn't hide what else is wrong. The copy is
 * gone when this process ends. pictures/welcome.png stays: the panel is declared with it.
 */
export function forRelease(dir) {
  const files = packageFiles(dir, readdirSync(dir));
  if (files.length <= RELEASE_ENTRIES) return dir;
  const temp = mkdtempSync(join(tmpdir(), "learn-check-"));
  process.on("exit", () => rmSync(temp, { recursive: true, force: true }));
  const copy = join(temp, basename(dir));
  cpSync(dir, copy, { recursive: true, filter: (from) => !/^[\\/]pictures[\\/][^\\/]+[\\/]/.test(from.slice(dir.length)) });
  console.log(`${dir}: ${files.length} files; checked without the pictures of single steps`);
  return copy;
}
