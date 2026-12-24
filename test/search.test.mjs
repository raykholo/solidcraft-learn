import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { MOST, nearly, search } from "../presenter/lib/search.mjs";
import { FILE, TOPICS, buildIndex, text } from "../tools/index-lessons.mjs";

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const index = read("content/index.json");
const lessons = loadLessons();

test("content/index.json is what the lessons give now", () => {
  assert.ok(fs.readFileSync(FILE, "utf8") === text(buildIndex()), "content/index.json is out of date: run npm run index and commit it");
});

test("every lesson is in it, with a topic, its minutes and the step for each command", () => {
  assert.deepEqual(index.lessons.map((l) => l.id), lessons.map((l) => l.id));
  for (const [i, l] of index.lessons.entries()) {
    assert.ok(l.topics.length && l.topics.every((t) => TOPICS[t]), `${l.id}: topics`);
    assert.equal(l.minutes, lessons[i].estimated_minutes);
    for (const [command, step] of Object.entries(l.tools)) assert.ok(lessons[i].steps[step - 1].demo.some((a) => a.command === command), `${l.id} step ${step} runs no ${command}`);
  }
  for (const t of Object.keys(TOPICS)) assert.ok(index.lessons.some((l) => l.topics.includes(t)), `no lesson for ${t}`);
});

test("a single step is there, and no text has a tab in it, which the plugin's lines are split at", () => {
  for (const s of index.steps) assert.ok(lessons[s.lesson - 1].steps[s.step - 1] && TOPICS[s.topic], `${s.name} ${s.lesson}/${s.step}`);
  assert.ok(!/\\t/.test(fs.readFileSync(FILE, "utf8")));
});

test("a single step has a topic its lesson has, so choosing that topic does not hide it", () => {
  for (const s of index.steps) assert.ok(index.lessons[s.lesson - 1].topics.includes(s.topic), `${s.name} ${s.lesson}/${s.step}: ${s.topic}`);
});

test("the words are ones a search can match: small letters, plurals as one, none twice", () => {
  for (const x of [...index.lessons, ...index.steps]) {
    const words = x.words.split(" ").filter(Boolean);
    assert.ok(words.every((w) => /^[a-z0-9]+$/.test(w)) && new Set(words).size === words.length, x.title ?? x.name);
  }
});

for (const { typed, topic = "", found } of read("test/search-cases.json").cases) {
  test(`search: ${typed || "(nothing)"}${topic && `, ${topic}`}`, () => {
    const rows = search(index, typed, topic);
    assert.deepEqual(rows.map((r) => (r.step ? `${r.lesson}/${r.step}` : `${r.lesson}`)), found);
    if (typed) assert.ok(rows.length <= MOST);
  });
}

test("one typing mistake, and no more", () => {
  for (const w of ["filet", "filllet", "fallet", "fillte"]) assert.ok(nearly(w, "fillet"), w);
  for (const w of ["filt", "flilte", "pallet"]) assert.ok(!nearly(w, "fillet"), w);
});

test("both panels have the field and the same choice of topics", () => {
  const next = read("plugin/learn/plugin.next.json").runtime_ui, release = read("plugin/learn/plugin.json").runtime;
  for (const ui of [next, release.ui]) {
    const { nodes } = ui.panels[0].layout;
    const at = nodes.findIndex((n) => n.widget.form?.bind === "/find");
    const [words, topic] = nodes[at].widget.form.fields;
    assert.deepEqual(topic.choices, ["All topics", ...Object.values(TOPICS)]);
    for (const f of [words, topic]) assert.ok(release.entries.some((e) => e.name === f.on_change), f.on_change);
    // The field stands right above the list.
    const group = nodes.find((n) => n.widget.group?.includes(at)).widget.group;
    assert.equal(nodes[group[group.indexOf(at) + 1]].widget["item-list"].bind, "/lessons");
  }
});
