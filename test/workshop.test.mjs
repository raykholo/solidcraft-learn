// The SolidCraft Workshop lists each release by itself, from solidcraft-workshop.json. What it says has to be what the plugin is.
// The rules: https://workshop.solidcraft.io/docs/publishing.md
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const at = (file) => new URL(`../${file}`, import.meta.url);
const read = (file) => JSON.parse(fs.readFileSync(at(file), "utf8"));
const page = read("solidcraft-workshop.json");
const plugin = read("plugin/learn/plugin.json");

/** What the Workshop calls the things a plugin.json asks for. */
function permissions({ capabilities, runtime }) {
  const asked = runtime.permissions ?? {};
  const files = asked.files ?? [];
  return [
    ...(asked.clock ? ["clock"] : []),
    ...(asked.input_folder ? ["input_folder"] : []),
    ...(files.some((f) => f.read) ? ["files:read"] : []),
    ...(files.some((f) => f.write) ? ["files:write"] : []),
    // The learner's progress: SolidCraft keeps it with its settings, for each person.
    ...(capabilities.some((c) => c.startsWith("user-storage@")) ? ["settings"] : []),
    ...[...runtime.commands, ...(asked.command_groups ?? [])].map((c) => `commands:${c.split(".")[0]}`),
  ];
}

test("the Workshop page has the plugin's id, version, and oldest SolidCraft", () => {
  assert.deepEqual([page.id, page.version, page.min_app_version], [plugin.id, plugin.version, plugin.min_host_version]);
});

test("the Workshop page asks for what the plugin asks for, no more and no less", () => {
  assert.deepEqual([...page.permissions].sort(), [...new Set(permissions(plugin))].sort());
});

test("folders and command groups would show on the page, too", () => {
  const asks = { files: [{ name: "out", read: true, write: true }], command_groups: ["file"], input_folder: true };
  assert.deepEqual(permissions({ capabilities: [], runtime: { commands: ["sketch.line"], permissions: asks } }),
    ["input_folder", "files:read", "files:write", "commands:sketch", "commands:file"]);
});

test("the Workshop takes the release's learn.zip and pictures it can show", () => {
  assert.deepEqual(page.files.filter((f) => f.role !== "image"), [{ asset: "learn.zip", role: "package" }]);
  const pictures = page.files.filter((f) => f.role === "image");
  assert.ok(pictures.length > 0 && page.files.length <= 20);
  for (const { path } of pictures) {
    const file = fs.readFileSync(at(path));
    assert.ok(file.length < 10e6, `${path} is too large`);
    if (path.endsWith(".webp")) { assert.equal(file.subarray(8, 12).toString(), "WEBP", path); continue; }
    assert.equal(file.subarray(1, 4).toString(), "PNG", path);
    const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)];
    assert.ok(width >= 1200 && width * 3 === height * 4, `${path} is ${width} x ${height}, not 4:3 and at least 1200 wide`);
  }
  assert.match(pictures[0].path, /\.png$/, "the first picture is the cover");
});

test("the page's words fit, and its pictures are in the list", () => {
  assert.ok(page.summary.length >= 4 && page.summary.length <= 160, `${page.summary.length} characters`);
  assert.ok(page.tags.length <= 10);
  const text = fs.readFileSync(at(page.description), "utf8");
  assert.ok(Buffer.byteLength(text) < 200e3);
  for (const [, picture] of text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) assert.ok(page.files.some((f) => f.path === picture), picture);
});

test("the README's downloads are this version's", () => {
  const links = [...fs.readFileSync(at("README.md"), "utf8").matchAll(/releases\/download\/v([\d.]+)\/(\S+?)\)/g)];
  assert.equal(links.length, 4);
  for (const [, version, name] of links) assert.ok(version === plugin.version && name.includes(plugin.version), name);
});
