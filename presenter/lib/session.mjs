// Two ways to reach SolidCraft behind one interface:
//   AppSession      - the running app, over its control channel (Watch and Your turn)
//   HeadlessSession - solidcraft-cli, replaying every change from scratch (CI)
// Both give the player: run(action), snapshot(), freshDesign(), isEmpty(), and mark(), changedSince(mark), goBack(mark),
// forget(mark) for starting one step over.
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
// {"$part": 2} is the second part placed in the assembly, likewise. A configuration names a step inside a key:
// "suppress:$feature:3".
const isPlaceRef = (x, key) => x !== null && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length === 1 && key in x;

const keyPlace = (k, key) => (k.includes(`:${key}:`) ? Number(k.slice(k.indexOf(`:${key}:`) + key.length + 2)) : null);

/** The places a value names with {"$feature": place}, or with another key. */
export function placeRefs(x, key = "$feature", into = []) {
  if (isPlaceRef(x, key)) into.push(Number(x[key]));
  else if (x !== null && typeof x === "object") {
    for (const [k, y] of Object.entries(x)) {
      if (keyPlace(k, key)) into.push(keyPlace(k, key));
      placeRefs(y, key, into);
    }
  }
  return into;
}

/** The value with each {"$feature": place} replaced by the id at that place; ids: in the order the app lists them. */
export function resolvePlaces(x, ids, key = "$feature") {
  const at = (place) => {
    const id = ids[Number(place) - 1];
    if (id === undefined) throw new Error(key === "$part" ? `the assembly has no part ${place}` : `History has no step ${place}`);
    return id;
  };
  const named = (k) => (keyPlace(k, key) ? k.slice(0, k.indexOf(`:${key}:`) + 1) + at(keyPlace(k, key)) : k);
  if (isPlaceRef(x, key)) return typeof x[key] === "string" ? String(at(x[key])) : at(x[key]);
  if (Array.isArray(x)) return x.map((y) => resolvePlaces(y, ids, key));
  if (x !== null && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, y]) => [named(k), resolvePlaces(y, ids, key)]));
  return x;
}

// Where a size was the learner's own to choose, a later demo has to follow their part and not ours:
// {"$box": "max.x", "plus": 12} is 12 mm past the first body's far side along X.
const isBoxRef = (x) => x !== null && typeof x === "object" && typeof x.$box === "string";

export function namesBox(x) {
  return isBoxRef(x) || (x !== null && typeof x === "object" && Object.values(x).some(namesBox));
}

/** The value with each {"$box": corner.axis} replaced by that place on the body's bounding box. */
export function resolveBox(x, bbox) {
  if (isBoxRef(x)) {
    const [corner, axis] = x.$box.split(".");
    const at = bbox?.[corner]?.["xyz".indexOf(axis)];
    if (typeof at !== "number") throw new Error(`no body to take ${x.$box} from`);
    // The kernel leaves 19.999999999999996 where 20 is meant.
    return Math.round((at + (x.plus ?? 0)) * 1e6) / 1e6;
  }
  if (Array.isArray(x)) return x.map((y) => resolveBox(y, bbox));
  if (x !== null && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, resolveBox(y, bbox)]));
  return x;
}

const BOX_READ = { command: "document.inspect", params: { measure: true, bodies: true, timeline: false } };

// Gusset and End Cap want a face's number beside its point, and another version of SolidCraft may number the same
// faces differently. So a lesson says {"face": [0, 18, 0], "body": "Tube", "index": "$face"}: the number of the face
// the point is on, looked up just before the command runs.
const isFaceRef = (x) => x !== null && typeof x === "object" && x.index === "$face";

/** The bodies whose faces a value names by a point. */
export function faceBodies(x, into = new Set()) {
  if (isFaceRef(x)) into.add(x.body);
  else if (x !== null && typeof x === "object") for (const y of Object.values(x)) faceBodies(y, into);
  return [...into];
}

/** The number of the flat face a point is on, from a model.faces reply: of two in one plane, the nearer one. */
export function faceAt(point, faces) {
  const away = (from) => point.map((v, i) => v - from[i]);
  const on = (faces ?? []).filter((f) => f.plane_normal && Math.abs(away(f.centroid).reduce((sum, d, i) => sum + d * f.plane_normal[i], 0)) < 1e-3);
  const [face] = on.sort((a, b) => Math.hypot(...away(a.centroid)) - Math.hypot(...away(b.centroid)));
  if (!face) throw new Error(`no flat face at ${point.join(", ")}`);
  return face.index;
}

/** The value with each "$face" replaced by its number; lists: the faces of each body. */
export function resolveFaces(x, lists) {
  if (isFaceRef(x)) return { ...x, index: faceAt(x.face, lists[x.body]) };
  if (Array.isArray(x)) return x.map((y) => resolveFaces(y, lists));
  if (x !== null && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, resolveFaces(y, lists)]));
  return x;
}

const facesRead = (body) => ({ command: "model.faces", params: { body } });

/** Where each kind of place is looked up: the command, and the ids in its reply. */
const PLACED = {
  $feature: { read: { command: "document.inspect", params: { timeline: "summary" } }, ids: (r) => (r.timeline ?? []).map((f) => f.id) },
  $part: { read: { command: "component.list", params: {} }, ids: (r) => (r.components?.[0]?.children ?? []).map((o) => o.id) },
};
// Played from an empty design, these number the steps 1, 2, 3 without a gap, so a replay needn't look. Making a
// component takes numbers too, and so does a canceled sketch.
const NO_GAPS = /^(sketch\.(?!cancel)|solid\.|surface\.|construct\.|sheet\.|frame\.|plastic\.|parameters\.|view\.|material\.)/;

const READ_ONLY = /^(document\.inspect|model\.faces$|assembly\.mass_properties|explode\.list|material\.list|drawing\.(inspect|view\.inspect|dimension\.inspect|scene|list|status)$|parameters\.list|config\.table|component\.list|joint\.list|sketch\.inspect|sketch\.solve|timeline\.inspect|inspect\.|selection\.get)/;

const ID_DIGITS = "0123456789abcdefghjkmnpqrstvwxyz";

/** The number an id stands for, as a sheet's groups name what drew them. Rounded as JSON.parse rounds it. */
const idNumber = (id) => Number([...id].reduce((n, c) => n * 32n + BigInt(ID_DIGITS.indexOf(c)), 0n));

/** The corners of what a line on paper covers, or null when a piece of it is neither straight nor round. */
function pathBounds(path) {
  if (!path?.length) return null;
  const min = [Infinity, Infinity];
  const max = [-Infinity, -Infinity];
  for (const piece of path) {
    for (const i of [0, 1]) {
      if (piece.type !== "line" && piece.type !== "arc") return null;
      const ends = piece.type === "line" ? [piece.a[i], piece.b[i]] : [piece.center[i] - piece.radius, piece.center[i] + piece.radius];
      min[i] = Math.min(min[i], ...ends);
      max[i] = Math.max(max[i], ...ends);
    }
  }
  return { min, max };
}

/**
 * Gives each view of the drawing its status (drawn, placeholder or failed) and its box, and a section or detail view its
 * mark, where this drawing.scene reply shows them. The mark (a cutting line, or the outline of a detail) is drawn on the
 * view it was made from, under the id of the new one. The same reading as plugin/learn-src/src/drawn.rs; test/sheet-marks.json holds both to it.
 */
export function sheetMarks(drawing, scene) {
  for (const view of (drawing.sheets ?? []).flatMap((s) => s.views ?? [])) {
    const box = (scene.objects ?? []).find((o) => o.kind === "view" && o.object === view.id && o.boundary_mm)?.boundary_mm;
    if (box) view.box = box;
    const status = (scene.views ?? []).find((v) => v.view === view.id)?.status;
    if (status) view.status = status;
    if (view.kind !== "section" && view.kind !== "detail") continue;
    const line = (scene.scene?.groups ?? [])
      .filter((g) => g.kind === "view_label" && g.object === idNumber(view.id))
      .map((g) => g.items?.[0])
      .find((item) => item?.kind === "stroke" && item.closed === (view.kind === "detail"));
    const mark = pathBounds(line?.path);
    if (mark) view.mark = mark;
  }
}

/** Reads what a check asks of a drawing beyond drawing.inspect (see drawnReads in checks.mjs) into it. */
async function readDrawn(drawing, reads, execute) {
  if (reads.bom) drawing.bom = (await execute("assembly.bom", {})).rows;
  if (reads.marks) for (const sheet of drawing.sheets ?? []) sheetMarks(drawing, await execute("drawing.scene", { sheet: sheet.id }));
  if (reads.sizes) {
    for (const view of (drawing.sheets ?? []).flatMap((s) => s.views ?? [])) {
      view.sizes = [];
      for (const dimension of view.dimensions ?? []) view.sizes.push(await execute("drawing.dimension.inspect", { dimension }));
    }
  }
}

const readsMore = (reads) => !!(reads?.bom || reads?.marks || reads?.sizes);

/** One look at the design in the running app. The reads named last are made only for a check that asks (checkReads in checks.mjs). */
export async function snapshotWith(execute, camera, { drawn, overlaps = false, mass: weigh = false, rules = false, definitions: types = [] } = {}) {
  const inspect = await execute("document.inspect", { measure: true, timeline: "summary", sketch_counts: true });
  const sketches = [];
  for (const s of inspect.sketches ?? []) {
    sketches.push(await execute("sketch.inspect", { sketch: s.id }));
  }
  const parameters = await execute("parameters.list", { filter: "user" });
  const config = await execute("config.table", {});
  const components = await execute("component.list", {});
  const joints = await execute("joint.list", {});
  const holes = await execute("inspect.holes", {});
  const explode = await execute("explode.list", {});
  const mass = weigh ? await execute("assembly.mass_properties", {}) : null;
  const drawings = await execute("drawing.list", {});
  const drawing = (drawings.drawings ?? []).some((d) => d.open) ? await execute("drawing.inspect", {}) : {};
  for (const sheet of drawing.sheets ?? []) {
    for (const view of sheet.views ?? []) {
      if (view.kind === "base") view.breaks = (await execute("drawing.view.inspect", { view: view.id })).breaks;
    }
  }
  if (drawing.sheets && readsMore(drawn)) await readDrawn(drawing, drawn, execute);
  // A check looks at the newest step of its type.
  const definitions = [];
  for (const type of types) {
    const newest = (inspect.timeline ?? []).findLast((f) => f.type === type);
    if (newest) definitions.push(await execute("timeline.inspect", { feature: newest.id }));
  }
  const sheet_rules = rules ? await execute("sheet.rules", {}) : null;
  const interference = overlaps ? await execute("inspect.interference", {}) : null;
  return { interference, inspect, sketches, definitions, sheet_rules, camera: camera ? await camera() : null, parameters, config, components, joints, holes, mass, drawing, explode };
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

  /** reads: what the check asks for (checkReads in checks.mjs). Left out, none of that is read. */
  snapshot(reads) {
    return snapshotWith((c, p) => this.client.execute(c, p), () => this.camera(), reads);
  }

  async isEmpty() {
    const r = await this.client.execute("document.inspect", { measure: false, timeline: "summary", bodies: false });
    return (r.timeline ?? []).length === 0 && r.active_sketch == null;
  }

  /** An empty design to work in. With `keep`, in a tab of its own: the design that was open stays open. */
  async freshDesign({ keep = false } = {}) {
    await this.client.execute("file.new", keep ? { new_tab: true } : {});
  }

  /** The design as it is now, to go back to: an open sketch and what can be undone are part of it. */
  async mark() {
    const design = await this.#design();
    const { checkpoint } = await this.client.execute("edit.checkpoint", { internal: true });
    return { design, checkpoint, revision: await this.revision() };
  }

  /** Which design is open: each has an id of its own, whatever its name. */
  async #design() {
    return (await this.client.execute("document.revision", {})).document_id;
  }

  async changedSince(mark) {
    return !!mark && (await this.revision()) !== mark.revision;
  }

  /** Makes the design what it was at `mark`. False if another design is open now, or SolidCraft no longer has it. */
  async goBack(mark) {
    if (!mark || (await this.#design()) !== mark.design) return false;
    try {
      await this.client.execute("edit.restore_checkpoint", { checkpoint: mark.checkpoint, keep: true });
    } catch {
      return false;
    }
    // Going back may count as a change of its own.
    mark.revision = await this.revision();
    return true;
  }

  async forget(mark) {
    if (!mark) return;
    try {
      // Another design counts its checkpoints from 1, too.
      if ((await this.#design()) !== mark.design) return;
      await this.client.execute("edit.restore_checkpoint", { checkpoint: mark.checkpoint, forget: true });
    } catch {
      // It is gone already, or SolidCraft is.
    }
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
      for (const [key, { read, ids }] of Object.entries(PLACED)) {
        if (placeRefs(params, key).length) params = resolvePlaces(params, ids(await this.client.execute(read.command, read.params)), key);
      }
      if (namesBox(params)) params = resolveBox(params, (await this.client.execute(BOX_READ.command, BOX_READ.params)).bodies?.[0]?.bbox);
      const lists = {};
      for (const body of faceBodies(params)) lists[body] = (await this.client.execute("model.faces", { body })).faces;
      params = resolveFaces(params, lists);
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

  async #moveCamera(move, animate) {
    const from = await this.camera();
    const to = cameraAfter(from, move);
    const target = move.pan && from.target && to.target;
    const frames = animate ? 24 : 1;
    for (let i = 1; i <= frames; i++) {
      const t = i / frames;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      await this.client.call("ui.camera", {
        yaw: from.yaw + (to.yaw - from.yaw) * e,
        pitch: from.pitch + (to.pitch - from.pitch) * e,
        distance: from.distance * Math.pow(to.distance / from.distance, e),
        ...(target ? { target: from.target.map((v, k) => v + (target[k] - v) * e) } : {}),
      });
      if (animate) await sleep(30);
    }
  }
}

/** Where a demo's camera move ends. `zoom` over 1 comes closer; `pan` slides by so many millimeters, across and up. */
export function cameraAfter(from, { orbit_deg = 0, tilt_deg = 0, zoom = 1, pan }) {
  const [across, up] = pan ?? [0, 0];
  return {
    ...from,
    yaw: from.yaw + (orbit_deg * Math.PI) / 180,
    pitch: Math.max(-1.55, Math.min(1.55, from.pitch + (tilt_deg * Math.PI) / 180)),
    distance: from.distance / zoom,
    ...(pan && from.target ? { target: [from.target[0] + across * Math.cos(from.yaw), from.target[1] + across * Math.sin(from.yaw), from.target[2] + up] } : {}),
  };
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

  /** The steps with every {"$feature": place} and {"$part": place} looked up. */
  #placed(steps) {
    const out = [];
    for (const s of steps) {
      let { params } = s;
      for (const [key, { read, ids }] of Object.entries(PLACED)) {
        if (!placeRefs(params, key).length) continue;
        if (key === "$feature" && out.every((b) => NO_GAPS.test(b.command))) {
          params = resolvePlaces(params, Array.from({ length: 999 }, (_, i) => i + 1));
          continue;
        }
        // A drawing changes no step and no part, and replaying one is slow.
        const model = out.filter((b) => !b.command.startsWith("drawing."));
        const before = key + JSON.stringify(model);
        if (!this.orders.has(before)) this.orders.set(before, ids(this.#replay([read], model).at(-1)));
        params = resolvePlaces(params, this.orders.get(before), key);
      }
      if (namesBox(params)) {
        const before = "$box" + JSON.stringify(out);
        if (!this.orders.has(before)) this.orders.set(before, this.#replay([BOX_READ], out).at(-1).bodies?.[0]?.bbox);
        params = resolveBox(params, this.orders.get(before));
      }
      const bodies = faceBodies(params);
      if (bodies.length) {
        const before = JSON.stringify(["$face", bodies, out]);
        if (!this.orders.has(before)) this.orders.set(before, this.#replay(bodies.map(facesRead), out).slice(-bodies.length));
        params = resolveFaces(params, Object.fromEntries(bodies.map((body, i) => [body, this.orders.get(before)[i].faces])));
      }
      out.push(params === s.params ? s : { ...s, params });
    }
    return out;
  }

  /**
   * Every change so far plus extra, from scratch. A step naming a drawing view by label needs that
   * view's id, which is new in every run: the replay stops before it, saves the design, reads the
   * ids from the saved drawing and carries on from the file, where they stay the same.
   */
  #replay(extra, before = this.history, { save: into = null } = {}) {
    const all = this.#placed([...before, ...extra]);
    if (!all.some((s) => viewRefs(s.params).length)) return this.#run(all, { save: into });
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
        const save = i < all.length ? path.join(dir, `${i}.sc`) : into;
        const prefix = reopen();
        out.push(...this.#run([...prefix, ...all.slice(start, i)], { from, save }).slice(prefix.length));
        if (i === all.length) break;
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
   * drawn: what the check reads of a drawing (drawnReads in checks.mjs). Left out, none of that is read.
   */
  async snapshot({ overlaps = true, drawn = null } = {}) {
    const now = JSON.stringify([overlaps, drawn, this.history]);
    if (this.seen?.now !== now) this.seen = { now, snap: await this.#look(overlaps, drawn) };
    return structuredClone(this.seen.snap);
  }

  /**
   * The open drawing with what the check reads of it. Its views and dimensions have new ids in every replay, so the
   * design is saved once and everything read from that file, where they stay the same. at: its place in drawing.list.
   */
  async #drawing(at, reads) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learn-drawing-"));
    try {
      const from = path.join(dir, "design.sc");
      this.#replay([], this.history, { save: from });
      const { drawings } = this.#run([{ command: "drawing.list", params: {} }], { from })[0];
      const open = { command: "drawing.open", params: { drawing: drawings[at].id } };
      const execute = (command, params) => this.#run([open, { command, params }], { from }).at(-1);
      const drawing = execute("drawing.inspect", {});
      await readDrawn(drawing, reads, execute);
      return drawing;
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  async #look(overlaps, drawn) {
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
    const at = (drawings.drawings ?? []).findIndex((d) => d.open);
    const drawing = at < 0 ? {} : readsMore(drawn) ? await this.#drawing(at, drawn) : this.#replay([{ command: "drawing.inspect", params: {} }]).at(-1);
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

  /** What each of these reads answers in the design so far, all from one replay. */
  readAll(reads) {
    return reads.length ? this.#replay(reads).slice(-reads.length) : [];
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

  async mark() {
    return { history: [...this.history] };
  }

  async changedSince(mark) {
    return !!mark && JSON.stringify(this.history) !== JSON.stringify(mark.history);
  }

  async goBack(mark) {
    if (!mark) return false;
    this.history = [...mark.history];
    return true;
  }

  async forget() {}

  async agentCursor() {}

  async highlight() {
    return [];
  }

  async run(action) {
    if (action.command) return this.execute(action.command, action.params ?? {});
    return null; // camera moves mean nothing without a window
  }
}
