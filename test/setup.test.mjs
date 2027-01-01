// The downloads keep the promises in setup/README.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const release = read('.github/workflows/release.yml');

test('learn.zip is the only zip a release gets', () => {
  // SolidCraft takes exactly one .zip from a release. The -next release is another one and has its own.
  const zips = [...release.matchAll(/[\w*.-]+\.zip/g)].map((m) => m[0]);
  assert.ok(zips.length > 3);
  assert.deepEqual([...new Set(zips)].sort(), ['learn-next.zip', 'learn.zip']);
  assert.match(release, /downloads\/\*\.\{dmg,exe,AppImage,zsync,deb\}/);
});

test('the files are called the same everywhere', () => {
  const readme = read('setup/README.md');
  const scripts = read('setup/package/linux.sh') + read('setup/package/windows.py') + read('.github/workflows/setup.yml');
  for (const end of ['-macos.dmg', '-windows-setup', '-linux-x86_64.AppImage', '_amd64.deb']) {
    for (const [name, text] of Object.entries({ readme, scripts, release })) assert.ok(text.includes(end), `${end} in ${name}`);
  }
});

test('only one place starts other programs', () => {
  // That place keeps the console window away on Windows.
  const root = new URL('../setup/app/src/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.rs'));
  const starts = files.flatMap((f) => [...readFileSync(new URL(f, root), 'utf8').matchAll(/Command::new\(/g)].map(() => f));
  assert.deepEqual(starts, ['solidcraft.rs']);
  assert.match(read('setup/app/src/solidcraft.rs'), /creation_flags\(CREATE_NO_WINDOW\)/);
});
