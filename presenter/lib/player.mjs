// Plays one lesson in Watch or Your-turn mode against a session.
// It reads lesson data and reports what happens as events; it holds no lesson text
// and knows nothing about how the events are shown.
import { EventEmitter } from "node:events";
import { drawnReads, evaluate } from "./checks.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Seconds a narration stays up in Watch mode: about 2.5 words a second, never under 4 s. */
export function readingSeconds(text) {
  const words = text.trim().split(/\s+/).length;
  return Math.max(4, words / 2.5 + 1.5);
}

const CAMERA_KINDS = new Set(["camera_view", "camera_moved"]);

function kinds(check) {
  if (!check) return [];
  if (check.all) return check.all.flatMap(kinds);
  if (check.any) return check.any.flatMap(kinds);
  return [check.kind];
}

export class Player extends EventEmitter {
  constructor(session, lesson, { mode = "watch", pollMs = 600, firstHintAfterS = 30 } = {}) {
    super();
    this.session = session;
    this.lesson = lesson;
    this.mode = mode;
    this.pollMs = pollMs;
    this.firstHintAfterS = firstHintAfterS;
    this.index = -1;
    this.paused = false;
    this.token = 0; // bumps whenever the current step is abandoned
    this.waiters = [];
    this.queued = [];
  }

  state() {
    return {
      lesson: this.lesson.id,
      mode: this.mode,
      index: this.index,
      count: this.lesson.steps.length,
      paused: this.paused,
    };
  }

  /**
   * Prepare the design (fresh design, setup actions, earlier steps) and start at `index`. With `keepDesign` the
   * fresh design gets its own tab, and the open one stays as it is.
   */
  async start(index = 0, { keepDesign = false } = {}) {
    const t = ++this.token;
    this.#wake("stop");
    this.queued = [];
    await this.current?.catch(() => {}); // let an action already sent to SolidCraft land first
    if (t !== this.token) return;
    this.#emit("preparing", {});
    await this.session.agentCursor(false);
    if (this.lesson.setup?.fresh_design || keepDesign) await this.session.freshDesign({ keep: keepDesign });
    for (const a of this.lesson.setup?.actions ?? []) await this.session.run(a, { animate: false });
    for (const step of this.lesson.steps.slice(0, index)) {
      for (const a of step.demo ?? []) await this.session.run(a, { animate: false });
    }
    if (t !== this.token) return;
    this.#play(index);
  }

  pause() {
    this.paused = true;
    this.#emit("state", {});
  }

  resume() {
    this.paused = false;
    this.#emit("state", {});
    this.#wake("resume");
  }

  next() {
    if (this.index < this.lesson.steps.length - 1) this.start(this.index + 1);
  }

  prev() {
    this.start(Math.max(0, this.index - 1));
  }

  restart() {
    this.start(this.index);
  }

  /** Your turn: reveal the next hint. */
  hint() {
    this.#wake("hint");
  }

  /** Your turn: let SolidCraft do this step, then carry on. */
  showMe() {
    this.#wake("show");
  }

  /** Your turn: take back everything done since this step began, and nothing older. */
  startOver() {
    this.#wake("again");
  }

  /** Where that can't be done: this step again in a new design, once they have agreed. */
  startInNewDesign() {
    return this.start(Math.max(0, this.index), { keepDesign: true });
  }

  /** Continue past a read-only step. */
  continue() {
    this.#wake("continue");
  }

  stop() {
    this.token++;
    this.#wake("stop");
    this.session.agentCursor(false);
  }

  setMode(mode) {
    this.mode = mode;
    this.start(Math.max(0, this.index));
  }

  async #play(index) {
    const t = this.token;
    for (let i = index; i < this.lesson.steps.length; i++) {
      if (t !== this.token) return;
      this.index = i;
      const step = this.lesson.steps[i];
      this.#emit("step", { step });
      try {
        const advance = this.mode === "watch" || step.auto
          ? await this.#watchStep(step, t)
          : await this.#tryStep(step, t);
        if (!advance || t !== this.token) return;
      } catch (err) {
        this.#emit("error", { message: err.message, step: step.id });
        return;
      }
    }
    if (t === this.token) this.#emit("finished", {});
  }

  async #watchStep(step, t) {
    await this.session.agentCursor(this.session.hasCamera && this.mode === "watch", 1);
    const reading = sleep(readingSeconds(step.narration) * 1000);
    const base = step.check ? await this.session.snapshot({ drawn: drawnReads(step.check) }) : null;
    for (const a of step.demo ?? []) {
      if (t !== this.token) return false;
      this.#emit("action", { action: a });
      this.current = this.session.run(a);
      await this.current;
      await sleep(250);
    }
    if (step.check) {
      const r = evaluate(step.check, await this.session.snapshot({ drawn: drawnReads(step.check) }), base);
      this.#emit("checked", { ok: r.ok, missing: r.missing, by: "demo" });
      if (r.ok === false) throw new Error(`the demo for step ${step.id} did not pass its own check: ${r.missing.join("; ")}`);
    }
    await reading;
    return this.#holdWhilePaused(t);
  }

  async #holdWhilePaused(t) {
    while (this.paused && t === this.token) {
      const why = await this.#wait();
      if (why === "stop") return false;
    }
    return t === this.token;
  }

  async #tryStep(step, t) {
    await this.session.agentCursor(false);
    const highlights = await this.session.highlight(step.points_at);
    this.#emit("task", { highlights });
    if (!step.check) {
      while (t === this.token) {
        const why = await this.#wait();
        if (why === "continue") return true;
        if (why === "stop") return false;
      }
      return false;
    }

    const drawn = drawnReads(step.check);
    const base = await this.session.snapshot({ drawn });
    const mark = await this.#mark();
    try {
      return await this.#tryUntilDone(step, t, base, mark, drawn);
    } finally {
      await this.session.forget?.(mark);
    }
  }

  /** How the design is as the step begins, or null: the step works without it, only not its Start over. */
  async #mark() {
    try {
      return (await this.session.mark?.()) ?? null;
    } catch {
      return null;
    }
  }

  async #tryUntilDone(step, t, base, mark, drawn) {
    const ks = kinds(step.check);
    const needsCamera = ks.some((k) => CAMERA_KINDS.has(k));
    const needsDesign = ks.some((k) => !CAMERA_KINDS.has(k));
    let hintsShown = 0;
    const started = Date.now();
    let lastRevision = null;
    let snap = base;

    while (t === this.token) {
      if (needsDesign) {
        // Re-read the design only when it changed: document.revision is cheap.
        const rev = await this.session.revision();
        if (rev !== lastRevision) {
          lastRevision = rev;
          snap = await this.session.snapshot({ drawn });
        }
      }
      if (needsCamera) snap = { ...snap, camera: await this.session.camera() };
      const r = evaluate(step.check, snap, base);
      const again = mark ? await this.session.changedSince(mark) : false;
      this.#emit("checked", { ok: r.ok, missing: r.missing, by: "learner", again });
      if (r.ok) {
        this.#emit("passed", {});
        await sleep(1500);
        return t === this.token;
      }
      if (hintsShown === 0 && step.hints?.length && Date.now() - started > this.firstHintAfterS * 1000) {
        this.#emit("hint", { hint: hintsShown++ });
      }
      const why = await this.#wait(this.pollMs);
      if (why === "hint" && step.hints && hintsShown < step.hints.length) this.#emit("hint", { hint: hintsShown++ });
      if (why === "show") {
        this.#emit("showing", {});
        for (const a of step.demo ?? []) await this.session.run(a);
      }
      if (why === "again" && (await this.session.changedSince?.(mark))) {
        if (await this.session.goBack(mark)) {
          lastRevision = null;
          this.#emit("restarted", {});
        } else {
          this.#emit("needs_new_design", {});
        }
      }
      if (why === "continue") return true;
      if (why === "stop") return false;
    }
    return false;
  }

  #wait(ms) {
    // A button pressed while the player was busy (reading the design) waits here.
    if (this.queued.length) return Promise.resolve(this.queued.shift());
    return new Promise((resolve) => {
      const w = { resolve };
      this.waiters.push(w);
      if (ms) {
        setTimeout(() => {
          this.waiters = this.waiters.filter((x) => x !== w);
          resolve("tick");
        }, ms);
      }
    });
  }

  #wake(why) {
    const ws = this.waiters;
    this.waiters = [];
    if (ws.length === 0 && why !== "resume") {
      if (why === "stop") this.queued = [];
      else this.queued.push(why);
    }
    for (const w of ws) w.resolve(why);
  }

  #emit(type, data) {
    this.emit("event", { type, ...this.state(), ...data });
  }
}
