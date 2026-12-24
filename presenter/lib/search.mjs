// Finds lessons and single steps by the words someone types. plugin/learn-src/src/search.rs is the same matcher, and
// both run the cases in test/search-cases.json: change the two together.

export const MOST = 8;
// Single steps keep at least this many of the rows, however many lessons there are.
const STEPS = 4;
const SMALL = new Set("a an the to how do does i my me it is are in on of for with and or make add use want into can what put get need some this that from you your".split(" "));

/** Without the s of a plural: "holes" and "hole" are one word. */
const single = (w) => (w.length >= 4 && w.endsWith("s") && !/[siu]s$/.test(w) ? w.slice(0, -1) : w);

/** The words of a text, small letters, plurals as one. Accents and signs end a word. */
export const normal = (text) => (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(single);

/** What someone typed, without the small words, unless there are only those. */
function asked(query) {
  const all = normal(query);
  const telling = all.filter((w) => !SMALL.has(w));
  return telling.length ? telling : all;
}

/** Whether one typing mistake makes `a` into `b`: a letter too many, too few, a wrong one, or two swapped. */
export function nearly(a, b) {
  if (a.length > b.length) return nearly(b, a);
  if (b.length - a.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** How well a typed word fits one of ours: the whole word, the beginning of it, or one mistake away. */
function fit(typed, ours) {
  if (typed.near) return typed.word.length >= 5 && ours.length >= 5 && nearly(typed.word, ours) ? 2 : 0;
  return typed.word === ours ? 6 : ours.startsWith(typed.word) ? 4 : 0;
}

/** The best fit of a typed word in an item: its name counts most, then the everyday words, then what it is about. */
function points(typed, item) {
  const best = (words) => words.reduce((most, w) => Math.max(most, fit(typed, w)), 0);
  return Math.max(best(item.name) * 4, best(item.words) * 2, best(item.about));
}

/**
 * The lessons, then the steps, that fit best: [{ lesson }] and [{ lesson, step, name }], at most MOST in all.
 * With nothing typed, every lesson of the topic. `topic` is an id of the index's topics, or "" for all of them.
 */
export function search(index, query, topic = "") {
  const typed = asked(query).map((word) => ({ word, near: false }));
  const lessons = index.lessons.filter((l) => !topic || l.topics.includes(topic));
  if (!typed.length) return lessons.map((l) => ({ lesson: l.number }));
  const items = [
    ...lessons.map((l) => ({ row: { lesson: l.number }, name: normal(l.title), words: l.words.split(" "), about: l.about.split(" ") })),
    ...index.steps.filter((s) => !topic || s.topic === topic)
      .map((s) => ({ row: { lesson: s.lesson, step: s.step, name: s.name }, name: normal(s.name), words: s.words.split(" "), about: [] })),
  ];
  // A word that is nowhere as typed may have a mistake in it. One that is somewhere has none.
  for (const t of typed) t.near = !items.some((item) => points(t, item));
  for (const item of items) {
    const each = typed.map((t) => points(t, item));
    item.found = each.filter(Boolean).length;
    // Of two steps that fit alike, the one whose name says nothing else: "Hole" before "Tapped hole".
    item.points = each.reduce((a, b) => a + b, 0) * 8 - (item.row.step ? Math.min(item.name.length, 7) : 0);
  }
  // Only what fits as many of the words as anything does.
  const most = Math.max(...items.map((i) => i.found), 0);
  if (!most) return [];
  const rows = items.filter((i) => i.found === most).sort((a, b) => b.points - a.points).map((i) => i.row);
  // Two names for one step are one row.
  const steps = rows.filter((r, i) => r.step && rows.findIndex((o) => o.lesson === r.lesson && o.step === r.step) === i);
  const whole = rows.filter((r) => !r.step).slice(0, MOST - Math.min(steps.length, STEPS));
  return [...whole, ...steps.slice(0, MOST - whole.length)];
}
