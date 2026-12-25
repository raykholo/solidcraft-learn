// What each step picture was taken from, and so which ones are out of date. tools/pictures-due.mjs is the command,
// tools/picture-sheet.mjs shows the pictures to a person, tools/step-pictures.mjs takes them.
//
// A picture's fingerprint has three or four parts with dots between them:
//   demo     everything SolidCraft ran before the picture: the lesson's setup, the demos of the steps before, and
//            its own demo as far as the picture's `when` goes
//   look     the button, the rings, the part of the window, the numbers drawn
//   drawing  the version of the drawing code it uses (DRAWING)
//   lines    only with numbers in it: a mark for each line of `do`, to notice that a number names another line now
// No part changes with text that isn't in the picture: titles, hints, a line said in other words.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { loadLessons } from "../../presenter/lib/lessons.mjs";

// The drawing code's versions, one for each thing it draws. Whoever changes tools/step-pictures.mjs so that pictures
// come out different raises the number of what looks different: only pictures with that in them are due then. "every"
// is for a change to all of them. Numbers only go up. Kept as JSON, since an older commit's are read from its file.
export const DRAWING = {"every": 1, "button": 1, "menu": 1, "then": 1, "design": 1, "window": 1, "history": 1, "part": 1, "rings": 1, "numbers": 1, "box": 1, "beside": 1};

export const STEPS = "plugin/learn/pictures/steps";
export const INDEX = `${STEPS}/index.json`;
export const THEMES = ["dark", "light"];

/** Why a picture is due, for people. */
export const WHY = {
  demo: "demo changed",
  rings: "rings changed",
  numbers: "a number names another line",
  drawing: "drawing code changed",
  app: "another SolidCraft version",
  image: "image missing",
  light: "light twin missing",
  unknown: "not known what it was taken from",
  other: "not the image that was marked",
  copy: "not the same as the file it is copied from",
  unused: "no longer used",
};

/** JSON with every object's keys in order, so that moving a key around changes nothing. */
export function canonical(x) {
  if (Array.isArray(x)) return `[${x.map((y) => canonical(y ?? null)).join(",")}]`;
  if (x !== null && typeof x === "object") return `{${Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(x[k])}`).join(",")}}`;
  return JSON.stringify(x);
}

const hash = (text, length) => crypto.createHash("sha256").update(text).digest("hex").slice(0, length);

/** The id git gives these bytes, so that a file on disk and one in a commit can be compared. */
export const blobId = (bytes) => crypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

// ---------------------------------------------------------------- what a picture is taken from

// The design is fitted into the picture and looked at from where the demo left the camera: how near it was and how
// far it was slid doesn't show, and neither does a turn before the last standard view.
function turnsThatShow(actions, picture) {
  const part = picture.part ?? "design";
  // Only a button or a row of a window: no camera shows.
  if (part === false) return actions.filter((a) => a.command);
  // The axis view or the bottom bar with the design behind it, as it is.
  if (part !== "design" && part !== "history") return actions;
  const out = [];
  let turned = Boolean(picture.view);
  for (const a of [...actions].reverse()) {
    if (a.command) out.push(a);
    else if (turned) continue;
    else if (a.view) { out.push(a); turned = true; }
    else {
      const { orbit_deg, tilt_deg } = a.camera ?? {};
      if (orbit_deg || tilt_deg) out.push({ camera: { orbit_deg: orbit_deg ?? 0, tilt_deg: tilt_deg ?? 0 } });
    }
  }
  return out.reverse();
}

/** The step whose result the picture shows: its own, or the one `of` names. -1: there is none. */
function shownStep(lesson, step) {
  const own = lesson.steps.indexOf(step), { of } = step.picture;
  if (!of) return own;
  const at = lesson.steps.findIndex((s) => s.id === of);
  return at === own ? -1 : at;
}

/** What SolidCraft ran before the last shot for this picture. */
export function actionsBefore(lesson, step) {
  const p = step.picture, at = Math.max(shownStep(lesson, step), 0);
  const own = lesson.steps[at].demo ?? [];
  const found = own.findLastIndex((a) => a.command && a.command === p.then), then = found < 0 ? own.length : found;
  // The window of the step's feature is opened after the demo, the second button is photographed on the way.
  const reach = [0];
  if (p.box) reach.push(own.length);
  if (p.then) reach.push(then);
  if ((p.part ?? "design") !== false && p.when !== "before") reach.push(p.when === "then" ? then : own.length);
  return [...(lesson.setup?.actions ?? []), ...lesson.steps.slice(0, at).flatMap((s) => s.demo ?? []), ...own.slice(0, Math.max(...reach))];
}

/** What is drawn, with the defaults filled in and without the fields that do nothing here. */
export function look(lesson, step, blob = () => null) {
  const p = step.picture, part = p.part ?? "design";
  const design = part === "design" || part === "history";
  const hasButton = p.button !== false && !p.box;
  const rings = part === false ? [] : p.rings ?? [];
  // The numbers, dealt out as the drawing code does: the box's rows or the button first, then the rings.
  const numbers = [];
  if ((step.do?.length ?? 0) > 1 && !p.beside) {
    const all = p.numbers ?? [1, 2, 3, 4, 5];
    const first = p.box ? p.box.length : hasButton ? 1 : 0;
    if (p.box || (hasButton && !p.menu && !p.then)) numbers.push(...all.slice(0, first));
    numbers.push(...all.slice(first, first + rings.filter((r) => !r.history).length));
  }
  const out = { part, tab: p.tab, menu: p.menu, rings, numbers };
  // Two squares side by side leave no room for the button.
  if (hasButton && !p.beside) Object.assign(out, { button: p.button ?? step.points_at?.[0] ?? step.demo?.find((a) => a.command)?.command, then: p.then });
  if (p.box) out.box = p.box;
  if (p.beside) out.beside = { ring: p.beside.ring, file: blob(p.beside.file) };
  if (part !== false) out.view = p.view;
  if (design) {
    // Nothing drawn yet: the planes are shown from a fixed distance.
    const until = lesson.steps.slice(0, lesson.steps.indexOf(step) + (p.when === "before" ? 0 : 1)).flatMap((s) => s.demo ?? []);
    const empty = ![...(lesson.setup?.actions ?? []), ...until].some((a) => a.command && !/^sketch\.(create|finish)$|^edit\./.test(a.command));
    Object.assign(out, { empty, turn: p.turn || undefined, zoom: p.zoom ?? 1, width: p.width ?? 330, center: p.center, open: p.open, field: p.field });
  }
  return out;
}

/** The sum of the versions of all that is drawn. They only go up, so a raised one always shows in it. */
function drawingVersion(seen, drawing) {
  const design = seen.part === "design" || seen.part === "history";
  const kinds = {
    every: true, button: seen.button, menu: seen.menu, then: seen.then, design, window: seen.open, history: seen.part === "history",
    part: seen.part !== false && !design, rings: seen.rings.length, numbers: seen.numbers.length, box: seen.box, beside: seen.beside,
  };
  return Object.keys(kinds).filter((k) => kinds[k]).reduce((sum, k) => sum + (drawing[k] ?? 1), 0);
}

/**
 * The pictures of a lesson that are photographed: [{id: "lesson/step", lesson, step, print, numbers, broken}].
 * `blob` gives the git id of a file of the repository, for a picture that takes in another one.
 */
export function photographed(lesson, blob = () => null, drawing = DRAWING) {
  return lesson.steps.filter((step) => step.picture && !step.picture.file).map((step) => {
    const seen = look(lesson, step, blob);
    const print = [
      hash(canonical(turnsThatShow(actionsBefore(lesson, step), step.picture)), 8),
      hash(canonical(seen), 8),
      drawingVersion(seen, drawing),
      ...(seen.numbers.length ? [step.do.map((line) => hash(line.text, 4)).join("")] : []),
    ].join(".");
    const broken = shownStep(lesson, step) < 0 ? `\`of\` names ${step.picture.of}, which is no other step of this lesson` : null;
    return { id: `${lesson.id}/${step.id}`, lesson, step, print, numbers: seen.numbers, broken };
  });
}

/**
 * Which of `numbers` name another line now: theirs is in another place, or gone with another one in its place, or there
 * are fewer lines than that. A line in new words is no reason.
 */
export function movedNumbers(before = "", now = "", numbers = []) {
  const cut = (s) => s.match(/.{4}/g) ?? [];
  const was = cut(before), is = cut(now);
  return [...new Set(numbers)].filter((n) => {
    const line = was[n - 1];
    if (!line || line === is[n - 1]) return false;
    const moved = (l, from, to) => to.some((x, i) => x === l && from[i] !== l);
    return !is[n - 1] || moved(line, was, is) || moved(is[n - 1], is, was);
  });
}

/** Why a picture with the fingerprint `before` isn't right anymore: keys of WHY, none if it still is. */
export function changes(before, picture) {
  const [demo, seen, drawing, lines] = before.split("."), now = picture.print.split(".");
  return [
    demo !== now[0] && "demo",
    seen !== now[1] && "rings",
    // The sum also changes with what is drawn, and that is said already.
    drawing !== now[2] && seen === now[1] && "drawing",
    movedNumbers(lines, now[3], picture.numbers).length > 0 && "numbers",
  ].filter(Boolean);
}

// ---------------------------------------------------------------- the index

/** What the index says: Map "lesson/step" -> {dark: {print, app, size}, light: ...}. */
export function parseIndex(text) {
  const { format, pictures } = JSON.parse(text);
  if (format !== 1) throw new Error(`${INDEX} has format ${format}; this tool reads format 1`);
  const read = (entry) => { const [print, app, size] = entry.split(" "); return { print, app, size }; };
  return new Map(Object.entries(pictures).map(([id, { both, ...themes }]) =>
    [id, Object.fromEntries(THEMES.map((t) => [t, themes[t] ?? both]).filter(([, e]) => e).map(([t, e]) => [t, read(e)]))]));
}

/** The index as text: a step on a line, in alphabetical order; the two themes as one when they say the same. */
export function formatIndex(index) {
  const lines = [...index].filter(([, themes]) => THEMES.some((t) => themes[t])).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([id, themes]) => {
    const [dark, light] = THEMES.map((t) => themes[t] && `${themes[t].print} ${themes[t].app} ${themes[t].size}`);
    const entry = dark === light ? { both: dark } : { ...(dark ? { dark } : {}), ...(light ? { light } : {}) };
    return `    ${JSON.stringify(id)}: ${JSON.stringify(entry)}`;
  });
  return `{\n  "format": 1,\n  "pictures": {${lines.length ? `\n${lines.join(",\n")}\n  ` : ""}}\n}\n`;
}

export function readIndex(root) {
  const file = path.join(root, INDEX);
  return fs.existsSync(file) ? parseIndex(fs.readFileSync(file, "utf8")) : new Map();
}

/** Runs `work` while no other process does it for the same file: several apps may finish at once. */
function alone(file, work) {
  const lock = path.join(os.tmpdir(), `learn-${hash(path.resolve(file), 12)}.lock`);
  for (let tries = 0; ; tries++) {
    try {
      fs.closeSync(fs.openSync(lock, "wx"));
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      if (tries > 300) throw new Error(`another run is still writing the index; if there is none, delete ${lock}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
  try {
    return work();
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

/** Changes the index on disk: `change` gets the Map and changes it. */
export function changeIndex(root, change) {
  const file = path.join(root, INDEX);
  return alone(file, () => {
    const index = readIndex(root);
    const result = change(index);
    fs.writeFileSync(`${file}.new`, formatIndex(index));
    fs.renameSync(`${file}.new`, file);
    return result;
  });
}

/** The version of SolidCraft the repository is made for. */
export const appVersion = (root) => fs.readFileSync(path.join(root, ".solidcraft-version"), "utf8").trim();

/**
 * Writes into the index that these pictures were just taken: `ids` ("lesson/step") in `theme`, from `lessons` as they
 * were read before the first shot, since someone may have edited one meanwhile. Those in `missed` were taken without
 * one of their rings: they leave the index, so that they stay due. Returns how many it wrote.
 */
export function markPictures({ root, lessons, ids, missed = [], theme, app = appVersion(root) }) {
  const all = new Map(lessons.flatMap((l) => photographed(l, diskBlob(root))).map((p) => [p.id, p]));
  const files = byStem(imagesOnDisk(root));
  const entries = [...new Set(ids)].filter((id) => !missed.includes(id)).map((id) => {
    const file = files.get(stem(id, theme));
    if (!all.has(id)) throw new Error(`${id}: no step with a photographed picture`);
    if (!file) throw new Error(`${id}: no ${theme} picture to mark`);
    const size = diskSize(root)(file);
    if (!size) throw new Error(`${STEPS}/${file} is no PNG or WebP image`);
    return [id, { print: all.get(id).print, app, size }];
  });
  changeIndex(root, (index) => {
    for (const [id, entry] of entries) index.set(id, { ...index.get(id), [theme]: entry });
    for (const id of missed) if (index.has(id)) index.set(id, { ...index.get(id), [theme]: undefined });
    // A step that is gone leaves the index with the next picture taken.
    for (const id of index.keys()) if (!all.has(id)) index.delete(id);
  });
  return entries.length;
}

// ---------------------------------------------------------------- the files

/** Every image under pictures/steps, as "lesson/step.light.png". */
export function imagesOnDisk(root) {
  const dir = path.join(root, STEPS);
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory())
    .flatMap((e) => fs.readdirSync(path.join(dir, e.name)).filter((f) => /\.(png|webp)$/.test(f)).map((f) => `${e.name}/${f}`)).sort();
}

export const diskBlob = (root) => (file) => (fs.existsSync(path.join(root, file)) ? blobId(fs.readFileSync(path.join(root, file))) : null);

/** The size of an image under pictures/steps as the index has it, "436x336"; null for a file that is no image. */
export const diskSize = (root) => (file) => {
  const head = Buffer.alloc(64), from = fs.openSync(path.join(root, STEPS, file), "r");
  try {
    const { width, height } = imageSize(head.subarray(0, fs.readSync(from, head, 0, head.length, 0)));
    return `${width}x${height}`;
  } catch {
    return null;
  } finally {
    fs.closeSync(from);
  }
};

export const stem = (id, theme) => `${id}${theme === "light" ? ".light" : ""}`;
const withoutType = (file) => file.replace(/\.(png|webp)$/, "");
export const byStem = (files) => new Map(files.map((f) => [withoutType(f), f]));

/**
 * What is due.
 *   lessons   as they are now
 *   images    the files there are, as imagesOnDisk lists them
 *   index     what each was taken from
 *   copies    [from, to, same]: pictures copied from tools/pictures, and whether both are the same now
 *   app       with a version: pictures taken with another one are due, too
 *   size      gives an image's size, as diskSize does: one of another size than the marked one was put there since
 * A picture that can't be taken is in `broken` and not in `due`.
 * Returns {due: [{id, lesson, step, theme, file, why}], copy: [{from, to, why}], unused: [{file, why}], broken}.
 */
export function whatIsDue({ lessons, images, index, copies = [], blob, app, size }) {
  const files = byStem(images), used = new Set(), due = [], broken = [];
  for (const lesson of lessons) {
    for (const picture of photographed(lesson, blob)) {
      const { id, step } = picture;
      if (picture.broken) {
        broken.push(`${id}: ${picture.broken}`);
        for (const theme of THEMES) used.add(stem(id, theme));
        continue;
      }
      for (const theme of THEMES) {
        used.add(stem(id, theme));
        const there = files.get(stem(id, theme)), was = index.get(id)?.[theme];
        const why = !there ? [theme === "light" ? "light" : "image"] : !was ? ["unknown"] : [...changes(was.print, picture), ...(size && was.size !== size(there) ? ["other"] : []), ...(app && was.app !== app ? ["app"] : [])];
        if (why.length) due.push({ id, lesson, step, theme, file: there ?? `${stem(id, theme)}.png`, why });
      }
    }
  }
  // A photograph of the same name is made after the copies and stays; of two copies to one place, the second does.
  const copied = [...new Map(copies.map((c) => [c[1], c])).values()].filter(([, to]) => !used.has(withoutType(to)));
  const copy = copied.filter(([, to, same]) => !same || !files.has(withoutType(to))).map(([from, to]) => ({ from, to, why: [files.has(withoutType(to)) ? "copy" : "image"] }));
  for (const [, to] of copied) used.add(withoutType(to));
  return { due, copy, unused: images.filter((f) => !used.has(withoutType(f))).map((file) => ({ file, why: ["unused"] })), broken };
}

// ---------------------------------------------------------------- git, for the time before there was an index

function git(root, args, input) {
  const r = spawnSync("git", ["-c", "core.quotePath=false", ...args], { cwd: root, input, maxBuffer: 1 << 30 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr.toString().trim()}`);
  return r.stdout;
}

const lines = (buffer) => buffer.toString("utf8").split("\n").filter(Boolean);

/** Map of path -> git id of the files under `paths` in a commit. */
function tree(root, commit, paths) {
  return new Map(lines(git(root, ["ls-tree", "-r", "--full-tree", commit, "--", ...paths])).map((l) => {
    const [info, file] = l.split("\t");
    return [file, info.split(" ")[2]];
  }));
}

/** The contents of many blobs in one go. */
function blobs(root, ids) {
  if (!ids.length) return [];
  const out = git(root, ["cat-file", "--batch"], ids.join("\n") + "\n");
  let at = 0;
  return ids.map((id) => {
    const end = out.indexOf(10, at), size = Number(out.toString("latin1", at, end).split(" ")[2]);
    if (!Number.isInteger(size)) throw new Error(`git has no file ${id}`);
    at = end + 1 + size + 1;
    return out.subarray(end + 1, end + 1 + size);
  });
}

/** The DRAWING of an older copy of this file; null when it has none: every version was 1 then. */
export function drawingIn(source) {
  const found = source.match(/^export const DRAWING = (\{[^}]*\});/m);
  return found && JSON.parse(found[1]);
}

const CODE = "tools/step-pictures.mjs", SELF = "tools/lib/pictures-due.mjs";

/** The repository's state at a commit, as far as pictures go: {pictures: Map id -> photographed picture, app, code}. */
function stateAt(root, commit) {
  const files = tree(root, commit, ["content/lessons", "tools/pictures", CODE, SELF, ".solidcraft-version"]);
  const wanted = [...files.keys()].filter((f) => (f.startsWith("content/lessons/") && f.endsWith(".json")) || f === ".solidcraft-version" || f === SELF);
  const text = new Map(blobs(root, wanted.map((f) => files.get(f))).map((bytes, i) => [wanted[i], bytes.toString("utf8")]));
  const drawing = (text.has(SELF) && drawingIn(text.get(SELF))) || {};
  const lessons = wanted.filter((f) => f.startsWith("content/")).map((f) => JSON.parse(text.get(f)));
  return {
    pictures: new Map(lessons.flatMap((l) => photographed(l, (f) => files.get(f) ?? null, drawing)).map((p) => [p.id, p])),
    app: text.get(".solidcraft-version")?.trim() ?? "unknown",
    code: files.get(CODE) ?? null,
  };
}

/**
 * The commit each image under pictures/steps came with: Map "lesson/step.png" -> commit, or "now" for one that isn't
 * committed yet. With `since`, an image not changed after that commit counts as right at that commit.
 */
export function takenAt(root, since) {
  if (!since && git(root, ["rev-parse", "--is-shallow-repository"]).toString().trim() === "true") throw new Error("this copy of the repository has no full history; run git fetch --unshallow");
  if (since?.startsWith("-")) throw new Error(`${since} is no commit`);
  const base = since && git(root, ["rev-parse", "--verify", `${since}^{commit}`]).toString().trim();
  const short = (f) => f.slice(STEPS.length + 1), isImage = (f) => /\.(png|webp)$/.test(f);
  const head = tree(root, "HEAD", [STEPS]), first = base ? tree(root, base, [STEPS]) : new Map();
  const taken = new Map();
  // The newest commit that brought the very image that is there now. A merge that takes one side's brings none itself.
  let commit;
  for (const l of lines(git(root, ["log", "--topo-order", "--format=commit %H", "--raw", "--no-abbrev", "--no-renames", base ? `${base}..HEAD` : "HEAD", "--", STEPS]))) {
    if (l.startsWith("commit ")) { commit = l.slice(7); continue; }
    const [info, file] = l.split("\t");
    if (file && isImage(file) && !taken.has(short(file)) && head.get(file) === info.split(" ")[3]) taken.set(short(file), commit);
  }
  for (const [file, id] of first) if (isImage(file) && !taken.has(short(file)) && head.get(file) === id) taken.set(short(file), base);
  const changed = [...lines(git(root, ["diff", "--name-only", "HEAD", "--", STEPS])), ...lines(git(root, ["ls-files", "--others", "--full-name", "--", STEPS]))];
  for (const file of changed) if (isImage(file)) taken.set(short(file), "now");
  return taken;
}

/**
 * An index made from git: each image was right for the lessons of the commit it came with. A picture taken again that
 * came out the same to the last byte leaves no commit, and counts from the one before.
 * Returns {index, unsure, older}. `unsure` lists the pictures ({id, theme, file, commit, why}) whose own commit also
 * changed what they show: nothing says whether they were taken before that change or after it. `older` counts the
 * pictures whose commit had another tools/step-pictures.mjs.
 */
export function indexFromGit(root, since) {
  const states = new Map(), index = new Map(), files = byStem(imagesOnDisk(root)), taken = takenAt(root, since);
  const code = diskBlob(root)(CODE);
  const now = () => ({ pictures: new Map(loadLessons(path.join(root, "content")).flatMap((l) => photographed(l, diskBlob(root))).map((p) => [p.id, p])), app: appVersion(root), code });
  const state = (commit) => {
    if (!states.has(commit)) states.set(commit, commit === "now" ? now() : stateAt(root, commit));
    return states.get(commit);
  };
  // The commits before each one, none for the very first.
  const parents = new Map(lines(git(root, ["log", "--format=%H %P", "HEAD"])).map((l) => { const [commit, ...before] = l.split(" ").filter(Boolean); return [commit, before]; }));
  const base = since && lines(git(root, ["rev-parse", "--verify", `${since}^{commit}`]))[0];
  const firstParent = (commit) => (parents.get(commit)?.length ? state(parents.get(commit)[0]) : null);
  const unsure = [];
  const sizeOf = diskSize(root);
  let older = 0;
  for (const [name, file] of files) {
    // Not one of the variants for a touchpad or a view control: those are copies.
    const [, id, light] = name.match(/^([^.]+)(\.light)?$/) ?? [];
    const commit = taken.get(file);
    const size = sizeOf(file);
    // Left out of the index, a file that is no image is due.
    if (!id || !commit || !size) continue;
    const { pictures, app, code: then } = state(commit), theme = light ? "light" : "dark";
    if (!pictures.has(id)) continue;
    // What the caller names is taken as right; an image that isn't committed yet is taken as new.
    const before = commit === "now" || commit === base ? null : firstParent(commit)?.pictures.get(id);
    // A picture taken again with new drawing code, in one commit, is nothing to doubt.
    const why = before ? changes(before.print, pictures.get(id)).filter((w) => w !== "drawing") : [];
    if (why.length) unsure.push({ id, theme, file, commit, why });
    if (then !== code) older++;
    index.set(id, { ...index.get(id), [theme]: { print: pictures.get(id).print, app, size } });
  }
  return { index, unsure, older };
}

// ---------------------------------------------------------------- the order to take them in

// Seconds, added up from the waits in tools/step-pictures.mjs. Only their proportions matter, to split the work.
const SECONDS = { lesson: 2, command: 0.5, view: 1.5, camera: 1, button: 0.6, click: 0.9, design: 3.5, part: 2.5, window: 1.5, box: 7 };

/** About how long it takes to replay a lesson and take these pictures of it, in seconds. */
export function work(lesson, steps) {
  const last = Math.max(...steps.map((s) => Math.max(shownStep(lesson, s), lesson.steps.indexOf(s))));
  const actions = [...(lesson.setup?.actions ?? []), ...lesson.steps.slice(0, last + 1).flatMap((s) => s.demo ?? [])];
  const pictures = steps.reduce((sum, { picture: p }) => {
    const part = p.part ?? "design", clicks = !p.menu ? 0 : Array.isArray(p.menu[0]) ? p.menu.length : 1;
    return sum + (p.box ? SECONDS.box : p.button === false ? 0 : SECONDS.button) + clicks * SECONDS.click + (p.then ? SECONDS.button : 0) + (p.open ? SECONDS.window : 0)
      + (part === false ? 0 : part === "design" || part === "history" ? SECONDS.design : SECONDS.part);
  }, 0);
  return SECONDS.lesson + actions.reduce((sum, a) => sum + (a.command ? SECONDS.command : a.view ? SECONDS.view : SECONDS.camera), 0) + pictures;
}

/**
 * The pictures to take, for `n` SolidCraft windows at the same time: each lesson is replayed once for a theme, by one
 * of them, and all get about the same to do. Returns [{seconds, dark: ["lesson/step"], light: [...]}], in the order of
 * the course.
 */
export function splitWork(due, n = 1) {
  if (!Number.isInteger(n) || n < 1) throw new Error("the number of parts must be 1 or more");
  const units = new Map();
  for (const d of due) {
    const key = `${d.theme} ${d.lesson.id}`;
    if (!units.has(key)) units.set(key, { theme: d.theme, lesson: d.lesson, steps: [] });
    units.get(key).steps.push(d.step);
  }
  // The longest first, always to whoever has the least so far.
  const all = [...units.values()].map((u) => ({ ...u, seconds: work(u.lesson, u.steps) }))
    .sort((a, b) => b.seconds - a.seconds || a.lesson.number - b.lesson.number || (a.theme < b.theme ? -1 : 1));
  const parts = Array.from({ length: Math.min(n, all.length) }, () => ({ seconds: 0, units: [] }));
  for (const unit of all) {
    const part = parts.reduce((least, p) => (p.seconds < least.seconds ? p : least));
    part.units.push(unit);
    part.seconds += unit.seconds;
  }
  return parts.map(({ seconds, units: mine }) => {
    const ids = (theme) => mine.filter((u) => u.theme === theme).sort((a, b) => a.lesson.number - b.lesson.number)
      .flatMap((u) => u.steps.map((s) => `${u.lesson.id}/${s.id}`));
    return { seconds: Math.round(seconds), dark: ids("dark"), light: ids("light") };
  });
}

// ---------------------------------------------------------------- images

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
export const isPng = (b) => b.length > 24 && b.subarray(0, 8).equals(PNG);

/** {width, height} of a PNG or WebP file. */
export function imageSize(b) {
  if (isPng(b)) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length >= 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
    if (kind === "VP8L" && b[20] === 0x2f) {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (kind === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  throw new Error("neither a PNG nor a WebP image");
}

const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** The pixels of a PNG as {width, height, rgb}: three bytes each, row by row. Transparency is left out. */
export function pixels(b) {
  if (!isPng(b)) throw new Error("not a PNG image");
  const { width, height } = imageSize(b), depth = b[24], type = b[25], channels = CHANNELS[type];
  if (!channels) throw new Error(`PNG color type ${type}`);
  if (b[28] !== 0) throw new Error("an interlaced PNG");
  let palette;
  const data = [];
  for (let at = 8; at + 12 <= b.length;) {
    const length = b.readUInt32BE(at), kind = b.toString("latin1", at + 4, at + 8), body = b.subarray(at + 8, at + 8 + length);
    if (kind === "PLTE") palette = body;
    if (kind === "IDAT") data.push(body);
    if (kind === "IEND") break;
    at += 12 + length;
  }
  if (type === 3 && !palette) throw new Error("a PNG without its palette");
  const raw = zlib.inflateSync(Buffer.concat(data));
  const row = Math.ceil((width * channels * depth) / 8), step = Math.max(1, (channels * depth) >> 3);
  if (raw.length < (row + 1) * height) throw new Error("a PNG that ends too early");
  const rgb = new Uint8Array(width * height * 3);
  let above = new Uint8Array(row);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)], line = Uint8Array.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let i = 0; i < row && filter; i++) {
      const left = i >= step ? line[i - step] : 0, up = above[i], corner = i >= step ? above[i - step] : 0;
      if (filter === 1) line[i] += left;
      else if (filter === 2) line[i] += up;
      else if (filter === 3) line[i] += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner, a = Math.abs(p - left), u = Math.abs(p - up), c = Math.abs(p - corner);
        line[i] += a <= u && a <= c ? left : u <= c ? up : corner;
      } else throw new Error(`PNG filter ${filter}`);
    }
    above = line;
    // The nth value in the row, as it is written; of 16 bits the upper 8.
    const value = (n) => (depth === 8 ? line[n] : depth === 16 ? line[n * 2] : (line[(n * depth) >> 3] >> (8 - depth - ((n * depth) & 7))) & ((1 << depth) - 1));
    const gray = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
    for (let x = 0; x < width; x++) {
      const to = (y * width + x) * 3;
      if (type === 3) { const at = value(x) * 3; rgb[to] = palette[at]; rgb[to + 1] = palette[at + 1]; rgb[to + 2] = palette[at + 2]; }
      else if (channels >= 3) for (let k = 0; k < 3; k++) rgb[to + k] = value(x * channels + k);
      else rgb.fill(Math.round(value(x * channels) * gray), to, to + 3);
    }
  }
  return { width, height, rgb };
}

/** How much of the picture from row `from` on has nearly its most common color, from 0 to 1. */
export function oneColor({ width, height, rgb }, from = 0) {
  const start = from * width * 3, count = new Map();
  for (let i = start; i < rgb.length; i += 3) {
    const key = (rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2];
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  let most = 0, times = 0, near = 0;
  for (const [key, n] of count) if (n > times) { most = key; times = n; }
  for (const [key, n] of count) if ([16, 8, 0].every((s) => Math.abs(((key >> s) & 255) - ((most >> s) & 255)) <= 12)) near += n;
  return near / ((height - from) * width);
}

/** How much of two pictures is different, from 0 to 1; pictures of different sizes are different altogether. */
export function difference(a, b) {
  if (a.width !== b.width || a.height !== b.height) return 1;
  let other = 0;
  for (let i = 0; i < a.rgb.length; i += 3) {
    if (Math.abs(a.rgb[i] - b.rgb[i]) > 24 || Math.abs(a.rgb[i + 1] - b.rgb[i + 1]) > 24 || Math.abs(a.rgb[i + 2] - b.rgb[i + 2]) > 24) other++;
  }
  return other / (a.width * a.height);
}
