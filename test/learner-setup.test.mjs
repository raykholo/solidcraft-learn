// tools/learner-setup.sh against a stub SolidCraft: no network, no real app, and a home of its own.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const script = fileURLToPath(new URL("../tools/learner-setup.sh", import.meta.url));
const top = mkdtempSync(path.join(tmpdir(), "learner setup "));
after(() => rmSync(top, { recursive: true, force: true }));

const put = (file, text, mode) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  if (mode) chmodSync(file, mode);
};
const read = (file) => readFileSync(file, "utf8");

// Stand-ins for the tools whose answers depend on the computer. mv fails, or takes the whole script down with
// it, when its arguments match MV_FAIL.
const bin = path.join(top, "stubs");
const stub = (name, body) => put(path.join(bin, name), `#!/bin/sh\n${body}\n`, 0o755);
stub("uname", "echo x86_64");
stub("pgrep", '[ -n "$APP_OPEN" ]');
stub("df", "printf 'Filesystem K U Available C M\\nx 1 1 9000000 1%% /\\n'");
stub("xdg-user-dir", 'echo "$HOME/Documents"');
stub("mv", `if [ -n "$MV_FAIL" ]; then
  case "$*" in $MV_FAIL) [ -z "$MV_KILL" ] || kill -9 $PPID; exit 1 ;; esac
fi
exec /bin/mv "$@"`);

// A release to download: the app says its version, its CLI "installs" the zip, which is just the version text.
const releases = path.join(top, "releases");
function release(app, learn) {
  const dir = path.join(releases, `${app} ${learn}`);
  const name = `solidcraft-${app}-linux-x86_64`;
  const tree = path.join(dir, "tree");
  put(path.join(tree, name, "bin/solidcraft"), `#!/bin/sh\necho app ${app}\n`, 0o755);
  put(path.join(tree, name, "bin/solidcraft-cli"), `#!/bin/sh
exec python3 -I -c '
import json, os, sys
folder = sys.argv[sys.argv.index("--plugins-dir") + 1] + "/learn"
os.makedirs(folder, exist_ok=True)
version = open(json.load(sys.stdin)[0]["params"]["path"]).read()
json.dump({"version": version}, open(folder + "/plugin.json", "w"))
sys.exit(int(os.environ.get("CLI_FAIL", "0")))
' "$@"
`, 0o755);
  execFileSync("tar", ["-czf", path.join(dir, `${name}.tar.gz`), "-C", tree, name]);
  writeFileSync(path.join(dir, "SHA256SUMS.txt"), execFileSync("sha256sum", [`${name}.tar.gz`], { cwd: dir }));
  writeFileSync(path.join(dir, "learn.zip"), learn);
  return { SOLIDCRAFT_VERSION: app, LEARNER_SETUP_SOURCE: pathToFileURL(dir).href };
}
const old = release("1.0.0", "0.1.0");
const next = release("2.0.0", "0.2.0");

function computer(name, screen) {
  const home = path.join(top, name, "home of a learner");
  const data = path.join(home, ".local/share");
  const setup = path.join(data, "solidcraft-learn");
  const drm = path.join(top, name, "drm");
  mkdirSync(home, { recursive: true });
  if (screen) {
    put(path.join(drm, "card1-eDP-1/status"), "connected\n");
    put(path.join(drm, "card1-eDP-1/modes"), `${screen}\n1920x1080\n`);
  }
  const env = { PATH: `${bin}:${process.env.PATH}`, HOME: home, XDG_DATA_HOME: data, LEARNER_SETUP_DRM: drm };
  const run = (args, extra = {}) => {
    const r = spawnSync("bash", [script, ...args], { env: { ...env, ...old, ...extra }, encoding: "utf8", timeout: 15000 });
    return { status: r.status, signal: r.signal, out: r.stdout + r.stderr };
  };
  const ok = (args, extra) => {
    const r = run(args, extra);
    assert.equal(r.status, 0, r.out);
    return r.out;
  };
  const solidcraft = path.join(setup, "data/solidcraft");
  const version = () => [
    execFileSync(path.join(setup, "app/bin/solidcraft"), { encoding: "utf8" }).trim(),
    JSON.parse(read(path.join(solidcraft, "plugins/learn/plugin.json"))).version,
  ];
  const ron = path.join(solidcraft, "app.ron");
  return { home, data, setup, solidcraft, env, run, ok, version, ron };
}

// The settings string as SolidCraft's own writer leaves it: a RON map, not JSON.
const prefsOf = (ron) => JSON.parse(JSON.parse(read(ron).match(/"solidcraft\.prefs": ("(?:\\.|[^"\\])*")/)[1]));

test("install: first-start settings, larger text only on a sharp screen", () => {
  const sharp = computer("sharp", "3840x2400");
  const out = sharp.ok(["install"]);
  assert.match(out, /Done\./);
  assert.match(out, /Learning now: nobody has started yet/);
  const look = prefsOf(sharp.ron).preferences;
  assert.deepEqual(
    [look.browser_width, look.browser_collapsed, look.show_donate_button, look.show_discord_button, look.ui_scale],
    [400, true, false, false, 1.25],
  );
  assert.equal(look.designs_folder, path.join(sharp.home, "Documents/SolidCraft Learn"));
  for (const [name, screen] of [["plain", "1920x1080"], ["unknown", null]]) {
    const c = computer(name, screen);
    c.ok(["install"]);
    assert.equal(prefsOf(c.ron).preferences.ui_scale, undefined, name);
  }
});

test("the menu entry has our own picture, and an older setup gets it with an update", () => {
  const c = computer("entry", null);
  const entry = path.join(c.data, "applications/solidcraft-learn.desktop");
  const icon = path.join(c.setup, "icon.svg");
  c.ok(["install"]);
  const fresh = read(entry);
  assert.ok(fresh.includes(`\nIcon=${icon}\n`), fresh);
  assert.match(fresh, /\nStartupWMClass=io\.tangencylabs\.solidcraft\n$/);
  assert.match(read(icon), /^<svg [\s\S]*<\/svg>\n$/);
  // As setups from before have it.
  rmSync(icon);
  writeFileSync(entry, fresh.replace(icon, `${c.setup}/app/share/icons/hicolor/256x256/apps/io.tangencylabs.solidcraft.png`));
  // With a SolidCraft of their own in the menu, its windows stay its own.
  put(path.join(c.data, "applications/io.tangencylabs.solidcraft.desktop"), "[Desktop Entry]\n");
  c.ok(["update"], next);
  assert.equal(read(entry), fresh.replace(/StartupWMClass=.*\n/, ""));
  assert.ok(existsSync(icon));
  c.ok(["remove"]);
  assert.ok(!existsSync(entry) && !existsSync(c.setup));
});

const pc = computer("main", "3840x2160");
let installed = false;
function fresh() {
  if (!installed) pc.ok(["install"]);
  else {
    rmSync(pc.setup, { recursive: true });
    cpSync(`${pc.setup}.kept`, pc.setup, { recursive: true });
    return;
  }
  cpSync(pc.setup, `${pc.setup}.kept`, { recursive: true });
  installed = true;
}

test("update: a failure at any step leaves the version from before", () => {
  const before = ["app 1.0.0", "0.1.0"];
  const failures = {
    "installing Learn": { CLI_FAIL: "1" },
    "writing start.sh": { MV_FAIL: "*/start.sh.new *" },
    "keeping the old plugins": { MV_FAIL: "*/download/undo *" },
    "putting the old app aside": { MV_FAIL: "*/undo/app" },
    "moving the new app in": { MV_FAIL: "*/download/solidcraft-2.0.0-* *" },
    "the last step": { MV_FAIL: "*/download/done" },
  };
  for (const [what, extra] of Object.entries(failures)) {
    fresh();
    const r = pc.run(["update"], { ...next, ...extra });
    assert.notEqual(r.status, 0, what);
    assert.match(r.out, /version from before is still there/, what);
    assert.deepEqual(pc.version(), before, what);
    assert.ok(!existsSync(path.join(pc.setup, "undo")), what);
  }
  pc.ok(["update"], next);
  assert.deepEqual(pc.version(), ["app 2.0.0", "0.2.0"]);
});

test("update: killed partway, the next start or the next update puts it back", () => {
  // Between the two moves of the app there is none; start.sh brings the old one back.
  for (const at of ["*/download/solidcraft-2.0.0-* *", "*/download/done"]) {
    fresh();
    const r = pc.run(["update"], { ...next, MV_FAIL: at, MV_KILL: "1" });
    assert.equal(r.signal, "SIGKILL", r.out);
    assert.match(pc.run(["check"]).out, /An update stopped partway/);
    const started = execFileSync(path.join(pc.setup, "start.sh"), { env: pc.env, encoding: "utf8" });
    assert.equal(started.trim(), "app 1.0.0");
    assert.deepEqual(pc.version(), ["app 1.0.0", "0.1.0"]);
  }
  fresh();
  pc.run(["update"], { ...next, MV_FAIL: "*/download/done", MV_KILL: "1" });
  // The same versions again, and failing: what the script put back first is what stays.
  const r = pc.run(["update"], { ...next, CLI_FAIL: "1" });
  assert.match(r.out, /stopped partway; putting the version from before back/);
  assert.deepEqual(pc.version(), ["app 1.0.0", "0.1.0"]);
});

test("update --layout: only then, and app.ron is kept", () => {
  fresh();
  // As SolidCraft rewrites it: RON escapes, a saved panel layout, settings of their own.
  const saved = { dark: false, note: "Zoë's \"own\"", preferences: { browser_width: 250, theme: "light" }, panel_layout: { version: 1 } };
  const theirs = `{\n    "window": "(x:1)",\n    "solidcraft.prefs": ${JSON.stringify(JSON.stringify(saved)).replace("ë", "\\u{eb}").replace("'", "\\'")},\n}`;
  writeFileSync(pc.ron, theirs);
  pc.ok(["update"], next);
  assert.equal(read(pc.ron), theirs);
  pc.ok(["update", "--layout"], next);
  const now = prefsOf(pc.ron);
  assert.equal(now.preferences.browser_width, 400);
  assert.equal(now.preferences.theme, "light");
  assert.equal(now.note, saved.note);
  assert.ok(!("panel_layout" in now));
  assert.match(read(pc.ron), /"window": "\(x:1\)",/);
  const backups = path.join(pc.setup, "backups");
  assert.equal(read(path.join(backups, readdirSync(backups)[0], "app.ron")), theirs);

  writeFileSync(pc.ron, theirs);
  assert.notEqual(pc.run(["update", "--layout"], { ...next, MV_FAIL: "*/app.ron.new *" }).status, 0);
  assert.equal(read(pc.ron), theirs);
});

const learnJson = () => path.join(pc.solidcraft, "plugin-user-data/learn.json");
const people = () => {
  const d = JSON.parse(read(learnJson()));
  return { d, l: typeof d.learners === "string" ? JSON.parse(d.learners) : d.learners };
};
function started(asText) {
  fresh();
  const learners = { v: 1, current: "a", list: [{ id: "a", name: "Me", created: 1 }] };
  put(learnJson(), JSON.stringify({
    learners: asText ? JSON.stringify(learners) : learners,
    "p.a": JSON.stringify({ v: 1, at: "x", lessons: {} }),
    state: "{}", here: '"x"', "back.left": "{}", panel: '"x"',
  }));
  put(path.join(pc.solidcraft, "recovery/1700000000-42-0.json"), "{}");
  put(path.join(pc.solidcraft, "recovery/open-designs-42-1.json"), "{}");
  put(path.join(pc.solidcraft, "crashes/one.txt"), "x");
}
const backup = () => path.join(pc.setup, "backups", readdirSync(path.join(pc.setup, "backups")).at(-1));

test("new-learner: an empty learner, everyone else kept, everything backed up", () => {
  for (const asText of [true, false]) {
    started(asText);
    const design = path.join(pc.home, "Documents/SolidCraft Learn/theirs.scprt");
    put(design, "a design");
    const before = read(learnJson());
    assert.match(pc.ok(["check"]), /Learning now: Me \(1 on this computer\)\nUnsaved designs waiting in recovery: 1\n/);
    const out = pc.ok(["new-learner"]);
    assert.match(out, /New learner is learning now/);
    assert.match(out, /Kept, with their progress: Me\./);
    const { d, l } = people();
    assert.equal(typeof d.learners, asText ? "string" : "object");
    assert.deepEqual(l.list.map((x) => [x.id, x.name]), [["a", "Me"], ["b", "New learner"]]);
    assert.equal(l.current, "b");
    assert.deepEqual(Object.keys(d).sort(), ["learners", "p.a"]);
    assert.ok(!existsSync(path.join(pc.solidcraft, "recovery")));
    assert.ok(!existsSync(path.join(pc.solidcraft, "crashes")));
    assert.ok(existsSync(path.join(backup(), "recovery/1700000000-42-0.json")));
    assert.equal(read(path.join(backup(), "data/solidcraft/plugin-user-data/learn.json")), before);
    assert.equal(read(design), "a design");
  }
  // Unused, it is taken again; once it has progress, the next one gets a number.
  pc.ok(["new-learner"]);
  assert.equal(people().l.list.length, 2);
  const { d } = people();
  writeFileSync(learnJson(), JSON.stringify({ ...d, "p.b": JSON.stringify({ v: 1, lessons: { x: { last: 1 } } }) }));
  pc.ok(["new-learner"]);
  assert.deepEqual(people().l.list.map((x) => x.name), ["Me", "New learner", "New learner 2"]);
});

test("new-learner: refuses while open, and a failure changes nothing", () => {
  started(true);
  const before = read(learnJson());
  assert.match(pc.run(["new-learner"], { APP_OPEN: "1" }).out, /is open\. Close it first/);
  assert.ok(!existsSync(path.join(pc.setup, "backups")));
  for (const at of ["*/backups/partial *", "*/recovery */backups/*", "*/crashes */backups/*", "*/learn.json.new *"]) {
    assert.notEqual(pc.run(["new-learner"], { MV_FAIL: at }).status, 0, at);
    assert.equal(read(learnJson()), before, at);
    assert.ok(existsSync(path.join(pc.solidcraft, "recovery/1700000000-42-0.json")), at);
    assert.ok(existsSync(path.join(pc.solidcraft, "crashes/one.txt")), at);
  }
  writeFileSync(learnJson(), "not json");
  assert.match(pc.run(["new-learner"]).out, /couldn't read .*nothing changed/);
  assert.equal(read(learnJson()), "not json");
  assert.ok(existsSync(path.join(pc.solidcraft, "recovery")));
});
