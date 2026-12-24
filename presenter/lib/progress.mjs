// Learner progress: who is learning on this computer and how far each person got.
// The shape is schema/progress.schema.json. The plugin's Rust port (plugin/learn-src/src/progress.rs)
// runs the same cases in test/progress-cases.json, so both presenters agree.

export const FORMAT = "solidcraft-learn-progress";
export const MAX_LEARNERS = 20;
export const MAX_NAME = 40;

/** A name as stored: trimmed, single spaces, at most 40 characters, or the default. */
export function cleanName(name, fallback = "Me") {
  const s = String(name ?? "").replace(/\s+/g, " ").trim();
  return [...s].slice(0, MAX_NAME).join("") || fallback;
}

/** The first run: one learner, called "Me" until they give a name. */
export function newLearners(now = 0) {
  return { v: 1, current: "a", list: [{ id: "a", name: "Me", created: now }] };
}

export function emptyProgress() {
  return { v: 1, lessons: {} };
}

/** Ids are short base-36 numbers: a, b, ... z, 10, 11 ... One more than the largest in use. */
function nextId(learners) {
  const top = Math.max(9, ...learners.list.map((l) => parseInt(l.id, 36)));
  return (top + 1).toString(36);
}

/** Adds a learner and makes them current. Returns the new id, or null when the list is full. */
export function addLearner(learners, name, now = 0) {
  if (learners.list.length >= MAX_LEARNERS) return null;
  const id = nextId(learners);
  learners.list.push({ id, name: cleanName(name, `Learner ${learners.list.length + 1}`), created: now });
  learners.current = id;
  return id;
}

export function renameLearner(learners, id, name) {
  const l = learners.list.find((x) => x.id === id);
  if (l) l.name = cleanName(name, l.name);
}

/** Removes a learner; the last one stays. Returns whether one was removed. */
export function removeLearner(learners, id) {
  if (learners.list.length <= 1) return false;
  const i = learners.list.findIndex((x) => x.id === id);
  if (i < 0) return false;
  learners.list.splice(i, 1);
  if (learners.current === id) learners.current = learners.list[0].id;
  return true;
}

function entry(progress, lesson) {
  return (progress.lessons[lesson] ??= { steps: 0, last: 0 });
}

// A finished lesson is only a short code in `done`, a space-separated list: every step then counts as
// done and Start passes it by, so nothing else about it is kept. The code is "~" and four base-36
// digits of a hash of the lesson id, so 20 learners take about 6 bytes per lesson each, well inside the
// host's 64 KiB for a course of several hundred lessons; the tests fail if two lessons share a code.
// Progress saved before this kept full ids in `done`, and before that lessons[id] = {done: time};
// both still count, and become codes on the next change.

const isCode = (s) => /^~[0-9a-z]{4}$/.test(s);

/** The code `done` keeps for a finished lesson (FNV-1a of the id, four base-36 digits). */
export function doneCode(lesson) {
  if (isCode(lesson)) return lesson;
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(lesson)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return "~" + (h % 36 ** 4).toString(36).padStart(4, "0");
}

/** The lessons listed under a key, as codes. */
const codes = (progress, key) => (progress[key] ? progress[key].split(" ").map(doneCode) : []);
const doneCodes = (progress) => codes(progress, "done");

/** Moves finished lessons kept an older way, as full ids in `done` or as {done: time}, into codes. */
function tidy(progress) {
  if (progress.done && progress.done.split(" ").some((e) => !isCode(e))) progress.done = [...new Set(doneCodes(progress))].join(" ");
  for (const [lesson, e] of Object.entries(progress.lessons ?? {})) {
    if (e?.done !== undefined) markDone(progress, lesson);
  }
}

/** `lesson` is a lesson id, or a code from another computer's `done`. */
function markDone(progress, lesson) {
  delete progress.lessons[lesson];
  const all = doneCodes(progress);
  const code = doneCode(lesson);
  if (!all.includes(code)) progress.done = [...all, code].join(" ");
}

/** The learner is on this step, in this mode ("w" or "t"). */
export function at(progress, lesson, step, mode) {
  tidy(progress);
  progress.at = lesson;
  if (isDone(progress, lesson)) return;
  const e = entry(progress, lesson);
  e.last = step;
  if (mode) e.mode = mode;
}

/** A step is done. Steps past 52 are not recorded, since JSON numbers hold 53 bits exactly. */
export function stepDone(progress, lesson, step) {
  tidy(progress);
  if (step > 52 || isDone(progress, lesson)) return;
  const e = entry(progress, lesson);
  e.steps = Number(BigInt(e.steps) | (1n << BigInt(step)));
}

export function isStepDone(progress, lesson, step) {
  if (isDone(progress, lesson)) return true;
  const e = progress.lessons[lesson];
  return !!e && step <= 52 && (BigInt(e.steps) >> BigInt(step)) % 2n === 1n;
}

export function finish(progress, lesson) {
  tidy(progress);
  markDone(progress, lesson);
}

export function isDone(progress, lesson) {
  return doneCodes(progress).includes(doneCode(lesson)) || progress.lessons[lesson]?.done !== undefined;
}

// `again` lists the lessons whose part they made without the steps, in the same codes. It says nothing
// about the lesson itself: Start and `done` don't look at it.

/** They made this lesson's part again, from its picture and sizes. `lesson` is an id or a code. */
export function again(progress, lesson) {
  const all = codes(progress, "again");
  const code = doneCode(lesson);
  if (!all.includes(code)) progress.again = [...all, code].join(" ");
}

export function isAgain(progress, lesson) {
  return codes(progress, "again").includes(doneCode(lesson));
}

/**
 * Where Start takes the learner: the lesson they were on if it isn't finished, at the step they
 * were on; else the first lesson not finished, at its last step (0 if never started); else the first.
 * `lessons` is the course's lessons in order, each with id and steps.
 */
export function resumePoint(progress, lessons) {
  const ids = lessons.map((l) => l.id);
  const stepsIn = (id) => lessons.find((l) => l.id === id)?.steps?.length ?? 1;
  const place = (id) => ({ lesson: id, step: Math.min(progress.lessons[id]?.last ?? 0, stepsIn(id) - 1) });
  if (progress.at && ids.includes(progress.at) && !isDone(progress, progress.at)) return place(progress.at);
  // On from the lesson they were in; what they skipped before it comes last.
  const from = ids.indexOf(progress.at) + 1;
  const open = [...ids.slice(from), ...ids.slice(0, from)].find((id) => !isDone(progress, id));
  return open ? place(open) : { lesson: ids[0], step: 0 };
}

/** Lessons finished, for the learner list ("Ana · 3 of 12 lessons"). */
export function doneCount(progress, lessons) {
  return lessons.filter((l) => isDone(progress, l.id)).length;
}

/** The export file: every learner with their progress. */
export function exportFile(learners, progressOf) {
  return {
    format: FORMAT,
    v: 1,
    learners: learners.list.map((learner) => ({ learner: { ...learner }, progress: structuredClone(progressOf(learner.id) ?? emptyProgress()) })),
  };
}

function mergeLesson(progress, lesson, from) {
  if (isDone(progress, lesson)) return;
  const into = entry(progress, lesson);
  into.steps = Number(BigInt(into.steps) | BigInt(from.steps));
  into.last = Math.max(into.last, from.last);
  if (from.mode && !into.mode) into.mode = from.mode;
}

/**
 * Reads an export file into the learners on this computer. A learner with the same name (ignoring
 * case) gets the file's progress merged into theirs: steps done on either computer count, and a
 * lesson finished on either is finished. Anyone else is added, while there is room.
 * Returns {added, merged, skipped} names, or throws when the file isn't a progress export.
 */
export function importFile(learners, progressOf, setProgress, file) {
  if (file?.format !== FORMAT || file.v !== 1 || !Array.isArray(file.learners)) throw new Error("not a SolidCraft Learn progress file");
  const result = { added: [], merged: [], skipped: [] };
  for (const item of file.learners) {
    const name = cleanName(item?.learner?.name, "");
    const from = item?.progress;
    if (!name || from?.v !== 1 || typeof from.lessons !== "object") continue;
    const mine = learners.list.find((l) => l.name.toLowerCase() === name.toLowerCase());
    let id = mine?.id;
    if (!id) {
      if (learners.list.length >= MAX_LEARNERS) {
        result.skipped.push(name);
        continue;
      }
      const current = learners.current;
      id = addLearner(learners, name, item.learner.created ?? 0);
      learners.current = current;
      result.added.push(name);
    } else {
      result.merged.push(name);
    }
    const into = structuredClone(progressOf(id) ?? emptyProgress());
    tidy(into);
    const plain = (lesson) => /^[a-z0-9-]+$/.test(lesson);
    // Finished lessons first, from `done` or kept the old way, so a lesson finished on either computer
    // stays finished whatever order the file lists it in.
    const listed = (key) => (typeof from[key] === "string" ? from[key].split(" ").filter((l) => plain(l) || isCode(l)) : []);
    const finished = listed("done");
    for (const [lesson, e] of Object.entries(from.lessons)) {
      if (plain(lesson) && Number.isInteger(e?.done) && e.done >= 0) finished.push(lesson);
    }
    for (const lesson of finished) markDone(into, lesson);
    for (const lesson of listed("again")) again(into, lesson);
    for (const [lesson, e] of Object.entries(from.lessons)) {
      if (!plain(lesson) || !Number.isInteger(e?.steps) || !Number.isInteger(e?.last)) continue;
      mergeLesson(into, lesson, e);
    }
    if (!into.at && from.at) into.at = from.at;
    setProgress(id, into);
  }
  return result;
}
