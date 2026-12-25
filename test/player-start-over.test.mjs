import { test } from "node:test";
import assert from "node:assert/strict";
import { Player } from "../presenter/lib/player.mjs";
import { AppSession, HeadlessSession } from "../presenter/lib/session.mjs";

/** A design of numbers; the step is done when 7 is in it. */
class Fake {
  design = [1];
  other = false;
  forgotten = 0;
  fresh = [];
  hasCamera = false;
  async agentCursor() {}
  async highlight() { return []; }
  async revision() { return this.design.join(); }
  async snapshot() { return { inspect: { bodies: this.design.includes(7) ? [{}] : [] } }; }
  async run({ add }) { this.design.push(add); }
  async freshDesign(how) { this.fresh.push(how); this.design = []; this.other = false; }
  async mark() { return { design: [...this.design] }; }
  async changedSince(mark) { return this.design.join() !== mark.design.join(); }
  async goBack(mark) {
    if (this.other) return false;
    this.design = [...mark.design];
    return true;
  }
  async forget() { this.forgotten++; }
}

const lesson = {
  id: "a",
  setup: {},
  steps: [
    { id: "one", narration: "One.", check: { kind: "bodies", count: { min: 1 } }, demo: [{ add: 1 }] },
    { id: "two", narration: "Two.", check: { kind: "bodies", count: { equals: 1 } }, demo: [{ add: 7 }] },
  ],
};

const until = async (what) => {
  for (let i = 0; i < 200; i++) {
    if (what()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  assert.fail(`never came: ${what}`);
};

async function atStepTwo() {
  const session = new Fake();
  session.design = [];
  const player = new Player(session, lesson, { mode: "try", pollMs: 5 });
  const events = [];
  player.on("event", (e) => events.push(e));
  await player.start(1);
  await until(() => events.some((e) => e.type === "checked"));
  return { session, player, events };
}

test("Start over takes back what the step's try made and nothing older", async () => {
  const { session, player, events } = await atStepTwo();
  assert.equal(events.findLast((e) => e.type === "checked").again, false);
  session.design.push(3, 4);
  await until(() => events.findLast((e) => e.type === "checked").again);
  player.startOver();
  await until(() => events.some((e) => e.type === "restarted"));
  assert.deepEqual(session.design, [1]);
  await until(() => !events.findLast((e) => e.type === "checked").again);
  player.stop();
  await until(() => session.forgotten === 1);
});

test("where it can't, it asks, and the new design leaves theirs alone", async () => {
  const { session, player, events } = await atStepTwo();
  session.design.push(3);
  session.other = true;
  await until(() => events.findLast((e) => e.type === "checked").again);
  player.startOver();
  await until(() => events.some((e) => e.type === "needs_new_design"));
  assert.deepEqual(session.design, [1, 3], "nothing happens before they agree");
  await player.startInNewDesign();
  assert.deepEqual(session.fresh, [{ keep: true }]);
  assert.deepEqual(session.design, [1], "built up to the step");
  player.stop();
});

test("the app is asked for a checkpoint, and only in the same design", async () => {
  const session = new AppSession();
  const ran = [];
  let id = 5;
  session.client = {
    async execute(command, params) {
      ran.push([command, params]);
      return command === "edit.checkpoint" ? { checkpoint: 9 } : { document_id: id, revision: ran.length };
    },
  };
  const mark = await session.mark();
  assert.equal(await session.goBack(mark), true);
  assert.deepEqual(ran.find(([c]) => c === "edit.restore_checkpoint")[1], { checkpoint: 9, keep: true });
  assert.equal(await session.changedSince({ ...mark, revision: "other" }), true);
  id = 6;
  ran.length = 0;
  assert.equal(await session.goBack(mark), false);
  assert.ok(!ran.some(([c]) => c === "edit.restore_checkpoint"));
  await session.freshDesign({ keep: true });
  assert.deepEqual(ran.at(-1), ["file.new", { new_tab: true }]);
});

test("a replay goes back to the changes it had", async () => {
  const session = new HeadlessSession({ cli: "none" });
  session.queue([{ command: "sketch.create" }]);
  const mark = await session.mark();
  session.queue([{ command: "sketch.circle" }]);
  assert.equal(await session.changedSince(mark), true);
  assert.equal(await session.goBack(mark), true);
  assert.equal(await session.changedSince(mark), false);
});
