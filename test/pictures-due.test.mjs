// Which step pictures are out of date, on a small course made up for it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import {
  DRAWING, INDEX, STEPS, actionsBefore, blobId, canonical, changes, difference, drawingIn, formatIndex, imageSize, indexFromGit, look, markPictures, movedNumbers,
  oneColor, parseIndex, photographed, diskSize, pixels, readIndex, splitWork, whatIsDue, work,
} from "../tools/lib/pictures-due.mjs";
import { cells, sheet } from "../tools/picture-sheet.mjs";

const course = () => [
  {
    id: "disk", number: 1, title: "A disk", setup: { actions: [{ command: "file.units", params: { units: "mm" } }] },
    steps: [
      { id: "hello", title: "Hello", short: "Nothing to do." },
      { id: "sheet", title: "A sheet", do: [{ text: "Press New." }, { text: "Pick the floor." }], points_at: ["sketch.create"],
        demo: [{ command: "sketch.create", params: { plane: "XY" } }, { view: "top" }], picture: { when: "before", rings: [{ plane: "XY" }] } },
      { id: "round", title: "Round", do: [{ text: "Press Circle." }, { text: "Click the dot." }], demo: [{ command: "sketch.circle.center", params: { center: [0, 0], radius: 5 } }],
        picture: { rings: [{ sketch: [0, 0] }] } },
      { id: "thick", title: "Thick", do: [{ text: "Press Extrude." }], demo: [{ command: "sketch.finish" }, { view: "home" }, { command: "solid.extrude", params: { distance: 3 } }],
        picture: { when: "before", button: "solid.extrude" } },
      { id: "mouse", title: "Mouse", short: "Turn it.", picture: { file: "tools/pictures/mouse.png" } },
    ],
  },
  {
    id: "ball", number: 2, title: "A ball",
    steps: [{ id: "ball", title: "Ball", task: "Make it.", demo: [{ command: "solid.sphere", params: { radius: 4 } }], picture: {} }],
  },
];
const prints = (lessons) => new Map(lessons.flatMap((l) => photographed(l)).map((p) => [p.id, p]));
/** For each picture, why it is due after `change`. */
function after(change) {
  const before = prints(course()), lessons = course();
  change(lessons);
  return Object.fromEntries([...prints(lessons)].map(([id, p]) => [id, changes(before.get(id).print, p)]).filter(([, why]) => why.length));
}
const step = (lessons, id) => lessons[0].steps.find((s) => s.id === id);

test("nothing changed: nothing is due, whatever the order of the keys", () => {
  assert.deepEqual(after(() => {}), {});
  assert.equal(canonical({ b: 1, a: [{ d: undefined, c: null }] }), '{"a":[{"c":null}],"b":1}');
});

test("text that isn't in the picture changes nothing", () => {
  assert.deepEqual(after((l) => {
    l[0].title = "Another"; l[0].number = 9;
    for (const s of l[0].steps) { s.title = "Another"; s.narration = "Why."; s.hints = ["Look."]; s.goal = "A goal."; s.check = { kind: "sketch" }; }
    step(l, "sheet").do[0].text = "Click New.";
    step(l, "round").do[1].when = { tool: "sketch.circle", points: 1 };
  }), {});
});

test("a changed demo is due in its own step, if it shows there, and in all after it", () => {
  assert.deepEqual(after((l) => { step(l, "round").demo[0].params.radius = 6; }), { "disk/round": ["demo"], "disk/thick": ["demo"] });
  // Taken before its demo, which changes the last step only.
  assert.deepEqual(after((l) => { step(l, "thick").demo[2].params.distance = 4; }), {});
  assert.deepEqual(Object.keys(after((l) => { l[0].setup.actions[0].params.units = "in"; })), ["disk/sheet", "disk/round", "disk/thick"]);
});

test("how near the camera was and how it was turned before a standard view doesn't show in a design", () => {
  const camera = (id, move, picture) => after((l) => { step(l, id).demo.push({ camera: move }); Object.assign(step(l, "round").picture, picture); });
  assert.deepEqual(camera("sheet", { zoom: 0.5, pan: [10, 0] }), {});
  // "round" and "thick" are both looked at from the top still: the demo of "thick" turns home only after its picture.
  assert.deepEqual(camera("sheet", { orbit_deg: 30 }), { "disk/round": ["demo"], "disk/thick": ["demo"] });
  assert.deepEqual(after((l) => { step(l, "sheet").demo.splice(1, 0, { camera: { orbit_deg: 30 } }); }), {});
  // The bottom bar has the design behind it, as near as it is.
  const l = course(), s = step(l, "round");
  s.picture = { part: "bar" };
  const before = photographed(l[0]).find((p) => p.id === "disk/round").print;
  step(l, "sheet").demo.push({ camera: { zoom: 0.5 } });
  assert.deepEqual(changes(before, photographed(l[0]).find((p) => p.id === "disk/round")), ["demo"]);
});

test("a picture shows the demo as far as `when`, `then`, `box` and `of` say", () => {
  const lesson = course()[0], s = lesson.steps[3], count = (picture) => { s.picture = picture; return actionsBefore(lesson, s).length; };
  assert.equal(count({ when: "before" }), 4);
  assert.equal(count({}), 7);
  assert.equal(count({ when: "then", then: "solid.extrude" }), 6);
  assert.equal(count({ when: "before", then: "solid.extrude" }), 6);
  assert.equal(count({ when: "before", box: ["Distance"] }), 7);
  assert.equal(count({ part: false }), 4);
  assert.equal(count({ of: "round" }), 4);
  assert.equal(count({ of: "sheet" }), 3);
  s.picture = { of: "nowhere" };
  assert.match(photographed(lesson).find((p) => p.id === "disk/thick").broken, /nowhere/);
});

test("rings, buttons and places are the look; a default written out is the same", () => {
  assert.deepEqual(after((l) => { step(l, "round").picture.rings[0].sketch = [1, 0]; }), { "disk/round": ["rings"] });
  assert.deepEqual(after((l) => { step(l, "sheet").points_at = ["sketch.edit"]; }), { "disk/sheet": ["rings"] });
  assert.deepEqual(after((l) => { Object.assign(step(l, "round").picture, { zoom: 1, width: 330, part: "design", when: "after", numbers: [1, 2] }); }), {});
  assert.deepEqual(after((l) => { step(l, "round").picture.numbers = [1, 3]; }), { "disk/round": ["rings"] });
  // One line needs no number.
  assert.deepEqual(after((l) => { step(l, "thick").picture.numbers = [1]; }), {});
});

test("the numbers are dealt out as they are drawn", () => {
  const lesson = course()[0], s = lesson.steps[2], numbers = (picture) => { s.picture = picture; return look(lesson, s).numbers; };
  const rings = [{ sketch: [0, 0] }, { sketch: [1, 0] }];
  assert.deepEqual(numbers({ rings }), [1, 2, 3]);
  assert.deepEqual(numbers({ rings, button: false }), [1, 2]);
  assert.deepEqual(numbers({ rings, menu: ["panel:MODEL:CREATE"] }), [2, 3]);
  assert.deepEqual(numbers({ rings: rings.slice(1), box: ["Direction", "Quantity"] }), [1, 2, 3]);
  assert.deepEqual(numbers({ rings: [{ history: 2 }, ...rings], numbers: [4, 5, 5] }), [4, 5, 5]);
  assert.deepEqual(numbers({ rings, part: false }), [1]);
  assert.deepEqual(numbers({ rings, beside: { file: "tools/pictures/a.png", ring: [0.5, 0.5] } }), []);
});

test("a number that names another line is noticed, a line in new words is not", () => {
  assert.deepEqual(after((l) => { step(l, "round").do.unshift({ text: "Look first." }); }), { "disk/round": ["numbers"] });
  assert.deepEqual(after((l) => { step(l, "round").do.push({ text: "Press Esc." }); }), {});
  assert.deepEqual(movedNumbers("aaaabbbb", "bbbbaaaa", [2]), [2]);
  assert.deepEqual(movedNumbers("aaaabbbb", "ccccbbbb", [1, 2]), []);
  // The same words in another line, which was there before.
  assert.deepEqual(movedNumbers("aaaabbbbaaaa", "ccccbbbbaaaa", [1]), []);
  assert.deepEqual(movedNumbers(undefined, undefined, []), []);
  // The line is gone, and the next one has its number.
  assert.deepEqual(movedNumbers("aaaabbbbcccc", "aaaacccc", [1, 2]), [2]);
  assert.deepEqual(movedNumbers("aaaabbbbcccc", "aaaabbbb", [2, 3]), [3]);
  // A number that named no line before is no news.
  assert.deepEqual(movedNumbers("aaaabbbb", "aaaabbbbcccc", [3]), []);
});

test("a new version of the drawing code is due only where it draws", () => {
  const lesson = course()[0], ids = (kind) => {
    const before = new Map(photographed(lesson).map((p) => [p.id, p.print]));
    return photographed(lesson, undefined, { ...DRAWING, [kind]: DRAWING[kind] + 1 }).filter((p) => changes(before.get(p.id), p).includes("drawing")).map((p) => p.step.id);
  };
  assert.deepEqual(ids("every"), ["sheet", "round", "thick"]);
  assert.deepEqual(ids("rings"), ["sheet", "round"]);
  assert.deepEqual(ids("box"), []);
  // A ring more is a change of the rings, not of the drawing code.
  assert.deepEqual(after((l) => { step(l, "thick").picture.rings = [{ world: [0, 0, 0] }]; }), { "disk/thick": ["rings"] });
  // Before there were versions, all were 1.
  assert.deepEqual(photographed(lesson, undefined, {}).map((p) => p.print), photographed(lesson, undefined, Object.fromEntries(Object.keys(DRAWING).map((k) => [k, 1]))).map((p) => p.print));
  // An older commit's versions are read from the file.
  assert.deepEqual(drawingIn(fs.readFileSync(new URL("../tools/lib/pictures-due.mjs", import.meta.url), "utf8")), DRAWING);
  assert.equal(drawingIn("nothing"), null);
});

test("the index comes back as it was written, always in the same order", () => {
  const entry = (print) => ({ print, app: "0.70.0", size: "436x336" });
  const index = new Map([["b/two", { dark: entry("1.2.3"), light: entry("1.2.4") }], ["a/one", { dark: entry("1.2.3.abcd"), light: entry("1.2.3.abcd") }], ["a/three", { light: entry("5.6.7") }]]);
  const text = formatIndex(index);
  assert.equal(text, formatIndex(new Map([...index].reverse())));
  assert.deepEqual([...parseIndex(text)].sort(), [...index].sort());
  assert.match(text, /"a\/one": \{"both":"1\.2\.3\.abcd 0\.70\.0 436x336"\}/);
  assert.equal(parseIndex(formatIndex(new Map())).size, 0);
  assert.throws(() => parseIndex('{"format": 2, "pictures": {}}'), /format 2/);
});

test("what is due, and why", () => {
  const lessons = course(), index = new Map(lessons.flatMap((l) => photographed(l)).map((p) => [p.id, { dark: { print: p.print, app: "0.70.0" }, light: { print: p.print, app: "0.70.0" } }]));
  const images = ["sheet", "round", "thick"].flatMap((s) => [`disk/${s}.png`, `disk/${s}.light.png`]).concat("disk/mouse.png", "ball/ball.png", "ball/ball.light.png");
  const copies = [["tools/pictures/mouse.png", "disk/mouse.png", true]];
  const list = (more) => { const d = whatIsDue({ lessons, images, index, copies, ...more }); return [...d.due.map((x) => `${x.file} ${x.why}`), ...d.copy.map((x) => `${x.to} ${x.why}`), ...d.unused.map((x) => `${x.file} ${x.why}`)]; };
  assert.deepEqual(list(), []);
  assert.deepEqual(list({ app: "0.71.0" }).length, 8);
  assert.deepEqual(list({ images: images.filter((f) => f !== "disk/round.light.png" && f !== "ball/ball.png") }), ["disk/round.light.png light", "ball/ball.png image"]);
  assert.deepEqual(list({ images: [...images, "disk/old.png", "disk/round.touchpad.png"] }), ["disk/old.png unused", "disk/round.touchpad.png unused"]);
  assert.deepEqual(list({ copies: [["tools/pictures/mouse.png", "disk/mouse.png", false]] }), ["disk/mouse.png copy"]);
  assert.deepEqual(list({ index: new Map([...index].slice(0, 3)) }), ["ball/ball.png unknown", "ball/ball.light.png unknown"]);
  assert.deepEqual(list({ images: images.map((f) => f.replace("round.png", "round.webp")) }), []);
  // Two copies to one place: the second is the one that stays.
  assert.deepEqual(list({ copies: [["tools/pictures/other.png", "disk/mouse.png", false], ...copies] }), []);
});

test("an image of another size than the marked one is due", () => {
  const lessons = course().slice(1), { print } = photographed(lessons[0])[0], was = { print, app: "0.70.0", size: "436x336" };
  const due = (size) => whatIsDue({ lessons, images: ["ball/ball.png", "ball/ball.light.png"], index: new Map([["ball/ball", { dark: was, light: was }]]), size }).due.map((d) => `${d.file} ${d.why}`);
  assert.deepEqual(due(() => "436x336"), []);
  assert.deepEqual(due((f) => (f === "ball/ball.png" ? "436x118" : "436x336")), ["ball/ball.png other"]);
  // A file that is no image has no size.
  assert.deepEqual(due((f) => (f === "ball/ball.png" ? "436x336" : null)), ["ball/ball.light.png other"]);
});

test("a picture that can't be taken is said to be so, and isn't handed out", () => {
  const lessons = course();
  step(lessons, "round").picture = { of: "nowhere" };
  const found = whatIsDue({ lessons, images: ["disk/round.png"], index: new Map() });
  assert.equal(found.broken.length, 1);
  assert.match(found.broken[0], /^disk\/round: .*nowhere/);
  assert.ok(!found.due.some((d) => d.id === "disk/round"));
  assert.deepEqual(found.unused, []);
});

test("the work is split by lesson and theme, evenly", () => {
  const lessons = [1, 2, 3, 4].map((n) => ({ id: `l${n}`, number: n, steps: [{ id: "a", demo: Array(n * 20).fill({ command: "x.y" }), picture: {} }, { id: "b", picture: { button: false } }] }));
  const due = lessons.flatMap((lesson) => ["dark", "light"].flatMap((theme) => lesson.steps.map((s) => ({ id: `${lesson.id}/${s.id}`, lesson, step: s, theme }))));
  const parts = splitWork(due, 3);
  assert.equal(parts.length, 3);
  assert.deepEqual(parts.flatMap((p) => [...p.dark.map((i) => `dark ${i}`), ...p.light.map((i) => `light ${i}`)]).sort(), due.map((d) => `${d.theme} ${d.id}`).sort());
  // A lesson's steps stay together, in the lesson's order.
  for (const p of parts) for (const ids of [p.dark, p.light]) for (const [i, id] of ids.entries()) if (id.endsWith("/a")) assert.equal(ids[i + 1], id.replace("/a", "/b"));
  const seconds = parts.map((p) => p.seconds);
  assert.ok(Math.max(...seconds) - Math.min(...seconds) <= Math.max(...lessons.map((l) => work(l, l.steps))));
  assert.equal(splitWork(due.slice(0, 2), 5).length, 1);
  assert.deepEqual(splitWork([], 2), []);
  assert.throws(() => splitWork(due, 0), /1 or more/);
});

// ---------------------------------------------------------------- images

/** A PNG of one row filter, from rows of bytes. */
function png(width, height, depth, type, rows, { palette, filter = 0 } = {}) {
  const chunk = (kind, body) => { const b = Buffer.alloc(12 + body.length); b.writeUInt32BE(body.length, 0); b.write(kind, 4, "latin1"); Buffer.from(body).copy(b, 8); return b; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = depth; head[9] = type;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), ...(palette ? [chunk("PLTE", palette)] : []),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows.map((r) => Buffer.from([filter, ...r]))))), chunk("IEND", [])]);
}
const flat = (width, height, color = [9, 9, 9]) => png(width, height, 8, 3, Array.from({ length: height }, () => Array(width).fill(0)), { palette: color });

test("sizes of PNG and WebP", () => {
  assert.deepEqual(imageSize(flat(43, 7)), { width: 43, height: 7 });
  const webp = (kind, body) => { const b = Buffer.alloc(40); b.write("RIFF", 0, "latin1"); b.write(`WEBP${kind}`, 8, "latin1"); Buffer.from(body).copy(b, 20); return b; };
  assert.deepEqual(imageSize(webp("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, 0xb4, 0x01, 0x50, 0x01])), { width: 436, height: 336 });
  assert.deepEqual(imageSize(webp("VP8X", [0, 0, 0, 0, 0xb3, 0x01, 0, 0x4f, 0x01, 0])), { width: 436, height: 336 });
  const bits = 435 + 335 * 2 ** 14;
  assert.deepEqual(imageSize(webp("VP8L", [0x2f, bits & 255, (bits >>> 8) & 255, (bits >>> 16) & 255, (bits >>> 24) & 255])), { width: 436, height: 336 });
  assert.throws(() => imageSize(Buffer.from("GIF89a")), /neither/);
});

test("pixels of a PNG, for each kind of row", () => {
  const rgb = (b) => [...pixels(b).rgb];
  const two = [[10, 20, 30, 40, 50, 60], [11, 22, 33, 44, 55, 66]];
  assert.deepEqual(rgb(png(2, 2, 8, 2, two)), two.flat());
  assert.deepEqual(rgb(png(2, 2, 8, 2, [[10, 20, 30, 30, 30, 30], [11, 22, 33, 33, 33, 33]], { filter: 1 })), two.flat());
  assert.deepEqual(rgb(png(2, 2, 8, 2, [[10, 20, 30, 40, 50, 60], [1, 2, 3, 4, 5, 6]], { filter: 2 })), two.flat());
  assert.deepEqual(rgb(png(2, 2, 8, 2, [[10, 20, 30, 35, 40, 45], [6, 12, 18, 19, 19, 20]], { filter: 3 })), two.flat());
  assert.deepEqual(rgb(png(2, 2, 8, 2, [[10, 20, 30, 30, 30, 30], [1, 2, 3, 4, 5, 6]], { filter: 4 })), two.flat());
  // Three pixels of two bits each: colors 2, 1, 0.
  assert.deepEqual(rgb(png(3, 1, 2, 3, [[0b10010000]], { palette: [1, 1, 1, 2, 2, 2, 3, 3, 3] })), [3, 3, 3, 2, 2, 2, 1, 1, 1]);
  assert.deepEqual(rgb(png(2, 1, 1, 0, [[0b01000000]])), [0, 0, 0, 255, 255, 255]);
  assert.deepEqual(rgb(png(1, 1, 8, 6, [[7, 8, 9, 0]])), [7, 8, 9]);
});

test("a picture of nearly one color, and two that are alike", () => {
  const a = pixels(flat(20, 20)), b = pixels(flat(20, 20, [200, 9, 9]));
  assert.equal(oneColor(a), 1);
  assert.equal(difference(a, a), 0);
  assert.equal(difference(a, b), 1);
  assert.equal(difference(a, pixels(flat(20, 21))), 1);
  const half = pixels(png(2, 2, 8, 0, [[90, 255], [90, 95]]));
  assert.equal(oneColor(half), 0.75);
  assert.equal(oneColor(half, 1), 1);
});

test("the sheet shows both themes with the step's lines and says what looks wrong", () => {
  const lessons = course();
  lessons[0].steps[1].do[0].text = "Press <New>.";
  const read = (name) => (name === "disk/thick.light" ? null : { file: `${name}.png`, bytes: flat(43, 30) });
  const all = cells(lessons, (id) => id.startsWith("disk/"), read, new Map([["disk/round", "dark: demo changed"]]));
  assert.deepEqual(all.map((c) => c.id), ["disk/sheet", "disk/round", "disk/thick", "disk/mouse"]);
  assert.match(all[0].notes.join(), /dark: nearly one color/);
  assert.match(all[1].notes.join(), /dark and light: nearly the same as the step before/);
  assert.match(all[2].notes.join(), /no light picture/);
  assert.doesNotMatch(all[3].notes.join(), /step before/);
  // Compared with the step before it, though that one isn't asked for.
  assert.match(cells(lessons, (id) => id === "disk/round", read)[0].notes.join(), /step before/);
  const page = sheet(all);
  assert.match(page, /Press &lt;New&gt;\./);
  assert.match(page, /demo changed/);
  // Only a photographed picture can be marked as right.
  assert.match(page, /value="disk\/round" data-right="1"/);
  assert.match(page, /value="disk\/mouse">/);
  assert.doesNotMatch(page, /(src|href)="(?!data:)/);
});

// ---------------------------------------------------------------- with files and git

function madeUp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "learn-due-"));
  const write = (file, data) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), data); };
  const git = (...args) => { const r = spawnSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const lessons = (list) => { for (const l of list) write(`content/lessons/0${l.number}-${l.id}.json`, JSON.stringify(l)); };
  const commit = () => { git("add", "-A"); git("commit", "-q", "-m", "x"); return git("rev-parse", "HEAD"); };
  return { root, write, git, lessons, commit, gone: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test("from git: a picture is right for the lessons it was committed with", () => {
  const { root, write, git, lessons, commit, gone } = madeUp();
  try {
    git("init", "-q");
    const now = course();
    lessons(now); write(".solidcraft-version", "0.70.0\n");
    for (const s of ["sheet", "round", "thick"]) for (const t of ["", ".light"]) write(`${STEPS}/disk/${s}${t}.png`, flat(43, 30));
    const first = commit();
    // Another disk; only the dark picture of the circle is taken again, and the last step's isn't committed yet.
    step(now, "round").demo[0].params.radius = 6;
    lessons(now); write(`${STEPS}/disk/round.png`, flat(43, 31)); write(".solidcraft-version", "0.71.0\n");
    commit();
    write(`${STEPS}/disk/thick.png`, flat(43, 32));
    for (const since of [first, undefined]) {
      const { index } = indexFromGit(root, since);
      const { due } = whatIsDue({ lessons: now, images: ["sheet", "round", "thick"].flatMap((s) => [`disk/${s}.png`, `disk/${s}.light.png`]), index });
      assert.deepEqual(due.filter((d) => d.lesson.id === "disk").map((d) => `${d.file} ${d.why}`), ["disk/round.light.png demo", "disk/thick.light.png demo"]);
      assert.deepEqual([index.get("disk/round").light.app, index.get("disk/round").dark.app, index.get("disk/round").dark.size], ["0.70.0", "0.71.0", "43x31"]);
    }
    assert.deepEqual(indexFromGit(root, first).unsure.map((u) => `${u.file} ${u.why}`), ["disk/round.png demo"]);
    assert.throws(() => indexFromGit(root, "--all"), /no commit/);
    assert.equal(blobId(fs.readFileSync(path.join(root, ".solidcraft-version"))), git("hash-object", ".solidcraft-version"));
  } finally {
    gone();
  }
});

test("from git: a file that is no image stays out of the index", () => {
  const { root, write, git, lessons, commit, gone } = madeUp();
  try {
    git("init", "-q");
    lessons(course()); write(".solidcraft-version", "0.70.0\n");
    write(`${STEPS}/disk/sheet.png`, "half a file"); write(`${STEPS}/disk/round.png`, flat(43, 30));
    commit();
    assert.deepEqual([...indexFromGit(root).index.keys()], ["disk/round"]);
    assert.equal(diskSize(root)("disk/sheet.png"), null);
    assert.equal(diskSize(root)("disk/round.png"), "43x30");
  } finally {
    gone();
  }
});

test("a picture taken without one of its rings leaves the index in its theme", () => {
  const { root, write, gone } = madeUp();
  try {
    const now = course();
    write(".solidcraft-version", "0.70.0\n");
    for (const s of ["sheet", "round"]) for (const t of ["", ".light"]) write(`${STEPS}/disk/${s}${t}.png`, flat(43, 30));
    for (const theme of ["dark", "light"]) markPictures({ root, lessons: now, ids: ["disk/sheet", "disk/round"], theme });
    assert.equal(markPictures({ root, lessons: now, ids: ["disk/sheet", "disk/round"], missed: ["disk/round"], theme: "dark" }), 1);
    const index = readIndex(root);
    assert.deepEqual(Object.keys(index.get("disk/sheet")), ["dark", "light"]);
    assert.deepEqual(Object.keys(index.get("disk/round")), ["light"]);
    write(`${STEPS}/disk/sheet.png`, "half a file");
    assert.throws(() => markPictures({ root, lessons: now, ids: ["disk/sheet"], theme: "dark" }), /no PNG or WebP/);
  } finally {
    gone();
  }
});

test("marking writes down only what was taken, and forgets steps that are gone", () => {
  const { root, write, gone } = madeUp();
  try {
    const now = course();
    write(".solidcraft-version", "0.70.0\n");
    write(`${STEPS}/disk/round.png`, flat(43, 30));
    write(INDEX, formatIndex(new Map([["disk/gone", { dark: { print: "1.2.3", app: "0.1.0", size: "1x1" } }]])));
    assert.equal(markPictures({ root, lessons: now, ids: ["disk/round"], theme: "dark" }), 1);
    assert.deepEqual([...readIndex(root)], [["disk/round", { dark: { print: prints(now).get("disk/round").print, app: "0.70.0", size: "43x30" } }]]);
    assert.throws(() => markPictures({ root, lessons: now, ids: ["disk/round"], theme: "light" }), /no light picture/);
    assert.throws(() => markPictures({ root, lessons: now, ids: ["disk/mouse"], theme: "dark" }), /no step with a photographed picture/);
  } finally {
    gone();
  }
});
