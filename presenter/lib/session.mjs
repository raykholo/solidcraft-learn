// Two ways to reach SolidCraft behind one interface:
//   AppSession      - the running app, over its control channel (Watch and Your turn)
//   HeadlessSession - solidcraft-cli, replaying every change from scratch (CI)
// Both give the player: run(action), snapshot(), freshDesign(), isEmpty().
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { connectToApp } from "./control.mjs";

// A drawing view's id is random, so a lesson names the view by its label instead: {"$view": "Front"}
// anywhere in a command's params stands for that view's id, looked up just before the command runs.
const isViewRef = (x) => x !== null && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length === 1 && typeof x.$view === "string";

/** The view labels a value names with {"$view": label}. */
export function viewRefs(x, into = []) {
  if (isViewRef(x)) into.push(x.$view);
  else if (x !== null && typeof x === "object") for (const y of Object.values(x)) viewRefs(y, into);
  return into;
}

/** The value with each {"$view": label} replaced by that view's id in a drawing.inspect reply. */
export function resolveViews(x, drawing) {
  const views = (drawing?.sheets ?? []).flatMap((s) => s.views ?? []);
  const walk = (y) => {
    if (isViewRef(y)) {
      const v = views.find((v) => v.label === y.$view);
      if (!v) throw new Error(`the open drawing has no view labeled ${y.$view}`);
      return v.id;
    }
    if (Array.isArray(y)) return y.map(walk);
    if (y !== null && typeof y === "object") return Object.fromEntries(Object.entries(y).map(([k, z]) => [k, walk(z)]));
    return y;
  };
  return walk(x);
}

// A step in History has a number for an id, and a step made again after Undo gets a new one. Its name is whatever
// the learner left it. So a lesson names it by its place: {"$feature": 4} is the fourth step in History, looked up
// just before the command runs. {"$feature": "4"} gives the id as a string, for the commands that want one.
const isFeatureRef = (x) => x !== null && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length === 1 && "$feature" in x;

/** The places in History a value names with {"$feature": place}. */
export function featureRefs(x, into = []) {
  if (isFeatureRef(x)) into.push(Number(x.$feature));
  else if (x !== null && typeof x === "object") for (const y of Object.values(x)) featureRefs(y, into);
  return into;
}

/** The value with each {"$feature": place} replaced by the id of that step; ids: the steps' ids in History's order. */
export function resolveFeatures(x, ids) {
  if (isFeatureRef(x)) {
    const id = ids[Number(x.$feature) - 1];
    if (id === undefined) throw new Error(`History has no step ${x.$feature}`);
    return typeof x.$feature === "string" ? String(id) : id;
  }
  if (Array.isArray(x)) return x.map((y) => resolveFeatures(y, ids));
  if (x !== null && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, resolveFeatures(y, ids)]));
  return x;
}

const HISTORY = { command: "document.inspect", params: { timeline: "summary" } };
const idsIn = (inspect) => (inspect.timeline ?? []).map((f) => f.id);
// Played from an empty design, these number the steps 1, 2, 3 without a gap, so a replay needn't look. Making a
// component takes numbers too, and so does a canceled sketch.
const NO_GAPS = /^(sketch\.(?!cancel)|solid\.|surface\.|construct\.|sheet\.|frame\.|plastic\.|parameters\.|view\.|material\.)/;

const READ_ONLY = /^(document\.inspect|assembly\.mass_properties|explode\.list|material\.list|drawing\.(inspect|view\.inspect|list|status)$|parameters\.list|config\.table|component\.list|joint\.list|sketch\.inspect|sketch\.solve|timeline\.inspect|inspect\.|selection\.get)/;

async function snapshotWith(execute, camera) {
  const inspect = await execute("document.inspect", { measure: true, timeline: "summary", sketch_counts: true });
  const sketches = [];
  for (const s of inspect.sketches ?? []) {
    sketches.push(await execute("sketch.inspect", { sketch: s.id }));
  }
  const parameters = await execute("parameters.list", { filter: "user" });
  const config = await execute("config.table", { reply: "short" });
  const components = await execute("component.list", {});
  const joints = await execute("joint.list", {});
  const holes = await execute("inspect.holes", {});
  const explode = await execute("explode.list", {});
  const mass = await execute("assembly.mass_properties", {});
  const drawings = await execute("drawing.list", {});
  const drawing = (drawings.drawings ?? []).some((d) => d.open) ? await execute("drawing.inspect", {}) : {};
  for (const sheet of drawing.sheets ?? []) {
    for (const view of sheet.views ?? []) {
      if (view.kind === "base") view.breaks = (await execute("drawing.view.inspect", { view: view.id })).breaks;
    }
  }
  const interference = await execute("inspect.interference", {});
  return { interference, inspect, sketches, camera: camera ? await camera() : null, parameters, config, components, joints, holes, mass, drawing, explode };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class AppSession {
  static async open(opts) {
    const s = new AppSession();
    s.client = await connectToApp(opts);
    return s;
  }

  get hasCamera() {
    return true;
  }

  close() {
    this.client.close();
  }

  camera() {
    return this.client.call("ui.camera", {});
  }

  /**
   * A cheap fingerprint that changes whenever a check could change. document.revision
   * alone stays put when a sketch is opened or finished, so the open sketch is part of it.
   */
  async revision() {
    const r = await this.client.execute("document.inspect", { measure: false, timeline: false, bodies: false });
    return `${r.revision}:${r.active_sketch}:${r.undo}:${r.redo}`;
  }

  snapshot() {
    return snapshotWith((c, p) => this.client.execute(c, p), () => this.camera());
  }

  async isEmpty() {
    const r = await this.client.execute("document.inspect", { measure: false, timeline: "summary", bodies: false });
    return (r.timeline ?? []).length === 0 && r.active_sketch == null;
  }

  async freshDesign() {
    await this.client.execute("file.new", {});
  }

  /** Show or hide SolidCraft's agent cursor, which glides to each command's button before it runs. */
  async agentCursor(show, speed = 1) {
    try {
      await this.client.call("ui.agent_cursor", { show, speed });
    } catch {
      // Older releases lack it; the demo still runs without the cursor.
    }
  }

  async highlight(commandIds) {
    if (!commandIds?.length) return [];
    const handles = await this.client.call("ui.handles", { prefix: "toolbar:" });
    const list = Array.isArray(handles) ? handles : handles?.handles ?? [];
    return list.filter((h) => commandIds.some((id) => h.name === `toolbar:${id}`));
  }

  async run(action, { animate = true } = {}) {
    if (action.command) {
      let params = action.params ?? {};
      if (viewRefs(params).length) params = resolveViews(params, await this.client.execute("drawing.inspect", {}));
      if (featureRefs(params).length) params = resolveFeatures(params, idsIn(await this.client.execute(HISTORY.command, HISTORY.params)));
      return this.client.execute(action.command, params);
    }
    if (action.view) {
      const r = await this.client.call("ui.view", { view: action.view, animate });
      if (animate) await this.#settle();
      return r;
    }
    if (action.camera) return this.#moveCamera(action.camera, animate);
    throw new Error(`unknown action ${JSON.stringify(action)}`);
  }

  /** Wait until an animated camera move has finished (two equal readings), at most 3 s. */
  async #settle() {
    let prev = null;
    for (let i = 0; i < 60; i++) {
      const c = JSON.stringify(await this.camera());
      if (c === prev) return;
      prev = c;
      await sleep(50);
    }
  }

  async #moveCamera({ orbit_deg = 0, tilt_deg = 0, zoom = 1 }, animate) {
    const from = await this.camera();
    const to = {
      yaw: from.yaw + (orbit_deg * Math.PI) / 180,
      pitch: Math.max(-1.55, Math.min(1.55, from.pitch + (tilt_deg * Math.PI) / 180)),
      distance: from.distance / zoom,
    };
    const frames = animate ? 24 : 1;
    for (let i = 1; i <= frames; i++) {
      const t = i / frames;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      await this.client.call("ui.camera", {
        yaw: from.yaw + (to.yaw - from.yaw) * e,
        pitch: from.pitch + (to.pitch - from.pitch) * e,
        distance: from.distance * Math.pow(to.distance / from.distance, e),
      });
      if (animate) await sleep(30);
    }
  }
}

export class HeadlessSession {
  constructor({ cli = process.env.SOLIDCRAFT_CLI ?? "solidcraft-cli" } = {}) {
    this.cli = cli;
    this.history = [];
    this.orders = new Map();
  }

  get hasCamera() {
    return false;
  }

  close() {}

  /** The steps with every {"$feature": place} looked up. */
  #placed(steps) {
    const out = [];
    for (const s of steps) {
      if (!featureRefs(s.params).length) {
        out.push(s);
        continue;
      }
      let ids = out.every((b) => NO_GAPS.test(b.command)) ? Array.from({ length: 999 }, (_, i) => i + 1) : null;
      if (!ids) {
        const key = JSON.stringify(out);
        if (!this.orders.has(key)) this.orders.set(key, idsIn(this.#replay([HISTORY], out).at(-1)));
        ids = this.orders.get(key);
      }
      out.push({ ...s, params: resolveFeatures(s.params, ids) });
    }
    return out;
  }

  /**
   * Every change so far plus extra, from scratch. A step naming a drawing view by label needs that
   * view's id, which is new in every run: the replay stops before it, saves the design, reads the
   * ids from the saved drawing and carries on from the file, where they stay the same.
   */
  #replay(extra, before = this.history) {
    const all = this.#placed([...before, ...extra]);
    if (!all.some((s) => viewRefs(s.params).length)) return this.#run(all);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learn-replay-"));
    try {
      const out = [];
      let from = null;
      let open = null;
      let start = 0;
      const reopen = () => (open ? [{ command: "drawing.open", params: { drawing: open } }] : []);
      for (let i = 0; i <= all.length; i++) {
        const labels = i < all.length ? viewRefs(all[i].params) : [];
        if (i < all.length && !labels.length) continue;
        const save = i < all.length ? path.join(dir, `${i}.sc`) : null;
        const prefix = reopen();
        out.push(...this.#run([...prefix, ...all.slice(start, i)], { from, save }).slice(prefix.length));
        if (!save) break;
        from = save;
        // The drawing that has every view the step names; drawing.inspect needs it open.
        const { drawings = [] } = this.#run([{ command: "drawing.list", params: {} }], { from })[0];
        const found = drawings
          .map((d) => ({ id: d.id, drawing: this.#run([{ command: "drawing.open", params: { drawing: d.id } }, { command: "drawing.inspect", params: {} }], { from }).at(-1) }))
          .find(({ drawing }) => labels.every((l) => (drawing.sheets ?? []).some((s) => (s.views ?? []).some((v) => v.label === l))));
        if (!found) throw new Error(`${all[i].command} failed at step ${i + 1}: no drawing has a view labeled ${labels.join(", ")}`);
        open = found.id;
        all[i] = { ...all[i], params: resolveViews(all[i].params, found.drawing) };
        start = i;
      }
      return out;
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  #run(commands, { from = null, save = null } = {}) {
    const script = JSON.stringify({ commands });
    const args = ["run", "-", "--results", "--quiet", ...(from ? ["--in", from] : []), ...(save ? ["--save", save] : [])];
    const r = spawnSync(this.cli, args, { input: script, encoding: "utf8", maxBuffer: 256 << 20 });
    let out;
    try {
      out = JSON.parse(r.stdout);
    } catch {
      throw new Error(`solidcraft-cli run failed (${r.status}): ${r.stderr.trim() || r.stdout.slice(0, 400)}`);
    }
    if (!Array.isArray(out)) {
      const e = out.error ?? {};
      throw new Error(`${e.command ?? "command"} failed at step ${e.step}: ${e.error ?? JSON.stringify(out).slice(0, 400)}`);
    }
    return out;
  }

  async execute(command, params = {}) {
    const step = { command, params };
    const out = this.#replay([step]);
    if (!READ_ONLY.test(command)) this.history.push(step);
    return out[out.length - 1];
  }

  /** Adds changes without running them: the next snapshot replays them all at once, and fails if one does. */
  queue(actions) {
    for (const { command, params = {} } of actions) {
      if (command && !READ_ONLY.test(command)) this.history.push({ command, params });
    }
  }

  /**
   * What the design is now. Asked again before anything changes, it is the same answer, not another replay.
   * With `overlaps: false` the overlap analysis, a replay of its own, is left out: for a check that doesn't ask.
   */
  async snapshot({ overlaps = true } = {}) {
    const now = JSON.stringify([overlaps, this.history]);
    if (this.seen?.now !== now) this.seen = { now, snap: await this.#look(overlaps) };
    return structuredClone(this.seen.snap);
  }

  async #look(overlaps) {
    // One replay for the document, one for its sketches: ids come from the first.
    const [inspect, parameters, config, components, joints, holes, mass, drawings, explode, sheet_rules] = this.#replay([
      { command: "document.inspect", params: { measure: true, timeline: "summary", sketch_counts: true } },
      { command: "parameters.list", params: { filter: "user" } },
      { command: "config.table", params: {} },
      { command: "component.list", params: {} },
      { command: "joint.list", params: {} },
      { command: "inspect.holes", params: {} },
      { command: "assembly.mass_properties", params: {} },
      { command: "drawing.list", params: {} },
      { command: "explode.list", params: {} },
      { command: "sheet.rules", params: {} },
    ]).slice(-10);
    const ids = (inspect.sketches ?? []).map((s) => s.id);
    const made = (inspect.timeline ?? []).filter((f) => f.type !== "Sketch").map((f) => f.id);
    const reads = [...ids.map((id) => ({ command: "sketch.inspect", params: { sketch: id } })), ...made.map((id) => ({ command: "timeline.inspect", params: { feature: id } }))];
    const read = reads.length ? this.#replay(reads).slice(-reads.length) : [];
    const sketches = read.slice(0, ids.length);
    const definitions = read.slice(ids.length);
    // drawing.inspect is refused while no drawing is open, so it is read only when one is.
    const drawing = (drawings.drawings ?? []).some((d) => d.open) ? this.#replay([{ command: "drawing.inspect", params: {} }]).at(-1) : {};
    for (const sheet of drawing.sheets ?? []) {
      for (const view of sheet.views ?? []) {
        if (view.kind === "base") view.breaks = this.#replay([{ command: "drawing.view.inspect", params: { view: { $view: view.label } } }]).at(-1).breaks;
      }
    }
    const interference = overlaps ? this.#replay([{ command: "inspect.interference", params: {} }]).at(-1) : null;
    return { interference, inspect, sketches, definitions, sheet_rules, camera: null, parameters, config, components, joints, holes, mass, drawing, explode };
  }

  /**
   * Saves the design so far as a .sc file (for a lesson's picture). Steps that edit a drawing view
   * by label are left out: they need ids only a replay finds, and they don't change the model.
   */
  saveTo(file) {
    const steps = this.#placed(this.history.filter((s) => !viewRefs(s.params).length));
    this.#run(steps, { save: file });
  }

  async isEmpty() {
    return this.history.length === 0;
  }

  async revision() {
    return this.history.length;
  }

  async camera() {
    return null;
  }

  async freshDesign() {
    this.history = [];
  }

  async agentCursor() {}

  async highlight() {
    return [];
  }

  async run(action) {
    if (action.command) return this.execute(action.command, action.params ?? {});
    return null; // camera moves mean nothing without a window
  }
}
