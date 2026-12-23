// What goes into the plugin's zip: files only, since an entry for each folder would count, too. Our own app build
// takes 1024 entries, as many as an installed plugin folder; SolidCraft 0.69 takes 256, and its package has no pictures.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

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
