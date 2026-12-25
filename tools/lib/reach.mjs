// The arithmetic behind tools/reach.mjs: what a learner does to the view in a step, and whether a hand can click
// a place from there. Pure: no window, no files. Lengths in mm, places on the screen in points, angles in degrees.
//
// A camera is a reply of `ui.camera` in a design with Z up; a rect is [left, top, width, height].

const DEG = Math.PI / 180;

/** Seen flatter than this, a sheet or a face is a line on the screen. */
export const FLAT_DEG = 10;
/** Two places closer than this are hard to tell apart with a pointer. */
export const CLOSE_PT = 12;
/** A place this near to a panel's edge counts as under it. */
export const MARGIN_PT = 4;

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const scale = (a, k) => a.map((v) => v * k);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(...a);
export const unit = (a) => (length(a) > 1e-12 ? scale(a, 1 / length(a)) : null);

// ---- The camera, as SolidCraft computes it ----

/** The camera's own directions in the design: right, up, and back (from what it looks at to the eye). */
export function basis({ yaw, pitch, roll = 0 }) {
  const back = [-Math.sin(yaw) * Math.cos(pitch), -Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];
  const right = [Math.cos(yaw), -Math.sin(yaw), 0];
  const up = unit(cross(back, right));
  const s = Math.sin(roll), c = Math.cos(roll);
  return { right: add(scale(right, c), scale(up, s)), up: sub(scale(up, c), scale(right, s)), back };
}

/** Half the height of the design the window shows, `depth` in front of the eye. fov 0 is a parallel view. */
const halfHeight = ({ fov = 0, distance }, depth) => (fov > 0 ? depth * Math.tan(fov / 2) : distance * 0.4);

/** Where a point of the design is on the screen; null when it is behind the eye. */
export function project(camera, viewport, point) {
  const { right, up, back } = basis(camera);
  const from = sub(point, camera.target);
  const depth = camera.distance - dot(from, back);
  if (camera.fov > 0 && depth <= 1e-9) return null;
  const k = viewport[3] / 2 / halfHeight(camera, depth);
  return [viewport[0] + viewport[2] / 2 + dot(from, right) * k, viewport[1] + viewport[3] / 2 - dot(from, up) * k];
}

/** The line of sight through a point of the design: where it starts, its direction, and how far along the point is. */
export function sight(camera, point) {
  const { back } = basis(camera);
  if (camera.fov > 0) {
    const eye = add(camera.target, scale(back, camera.distance));
    const way = sub(point, eye);
    return { origin: eye, dir: unit(way) ?? scale(back, -1), depth: length(way) };
  }
  // A parallel view has no eye: start well outside the design.
  const depth = Math.max(camera.distance, 1) * 100;
  return { origin: add(point, scale(back, depth)), dir: scale(back, -1), depth };
}

/** The line of sight through a place on the screen. */
export function sightAt(camera, viewport, [x, y]) {
  const { right, up, back } = basis(camera);
  const k = halfHeight(camera, camera.distance) / (viewport[3] / 2);
  const across = (x - viewport[0] - viewport[2] / 2) * k, high = -(y - viewport[1] - viewport[3] / 2) * k;
  return sight(camera, add(camera.target, add(scale(right, across), scale(up, high))));
}

/**
 * The camera after a person opened a sketch: the app turns it to face the sketch, x to the right, looks at the
 * middle of what is drawn (or the sketch's origin), and comes no closer. A command alone doesn't turn it.
 * `drawn`: points of the sketch, [x, y]. `picked`: the point clicked on a body's face for a new sketch; the app looks
 * there then, not at the sketch's origin, which is a corner of the face.
 */
export function faceSketch(camera, plane, drawn = [], picked = null) {
  const normal = planeNormal(plane);
  const level = Math.hypot(normal[0], normal[1]) < 1e-6;
  const pitch = Math.asin(Math.max(-1, Math.min(1, normal[2])));
  const turned = { ...camera, pitch, yaw: level ? 0 : Math.atan2(-normal[0], -normal[1]), roll: 0 };
  const { right, up, back } = basis(turned);
  let x = plane.x_dir;
  if (dot(plane.y_dir, cross(back, x)) < 0) x = scale(x, -1);
  if (level) turned.yaw = normal[2] > 0 ? Math.atan2(-x[1], x[0]) : Math.atan2(x[1], x[0]);
  else turned.roll = Math.atan2(dot(x, up), dot(x, right));
  turned.target = plane.origin;
  if (drawn.length) {
    const lo = [0, 1].map((i) => Math.min(...drawn.map((p) => p[i]))), hi = [0, 1].map((i) => Math.max(...drawn.map((p) => p[i])));
    turned.target = onPlane(plane, [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2]);
    // Zoomed out where the drawing wouldn't fit, with the app's own margins.
    const radius = Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2);
    turned.distance = Math.max(camera.distance, camera.fov > 0 ? radius / Math.sin(camera.fov / 2) * 1.1 : radius / 0.4 * 1.15);
  }
  if (picked) turned.target = picked;
  return turned;
}

/** Points of a sketch that say how far it reaches: the ends of its curves, and the four sides of a circle. */
export const reachOf = (curves = []) => curves.flatMap((k) => {
  if (k.type !== "circle") return [k.start_at, k.end_at].filter(Array.isArray);
  if (!Array.isArray(k.center_at)) return [];
  const [x, y] = k.center_at, r = k.radius ?? 0;
  return [[x - r, y], [x + r, y], [x, y - r], [x, y + r]];
});

// ---- Planes ----

/** The origin planes by name, with the side a home view sees. */
export const ORIGIN_NORMALS = { XY: [0, 0, 1], XZ: [0, -1, 0], YZ: [1, 0, 0] };
export const planeNormal = (plane) => unit(cross(plane.x_dir, plane.y_dir));
/** A sketch's [x, y] in the design. */
export const onPlane = (plane, [x, y]) => add(plane.origin, add(scale(plane.x_dir, x), scale(plane.y_dir, y)));
/** How far a point is off a plane. */
export const offPlane = (plane, point) => Math.abs(dot(sub(point, plane.origin), planeNormal(plane)));
/** How far along a line of sight a plane is met; null when it runs along the plane or meets it behind. */
export function meets({ origin, dir }, plane) {
  const n = planeNormal(plane), lean = dot(dir, n);
  if (Math.abs(lean) < 1e-9) return null;
  const t = dot(sub(plane.origin, origin), n) / lean;
  return t > 0 ? t : null;
}

// ---- What can go wrong with a click ----

/** How steeply a face is looked at: 90 is straight on, 0 is a line. */
export const faceAngle = (dir, normal) => Math.asin(Math.min(1, Math.abs(dot(unit(dir), unit(normal))))) / DEG;
/** The angle between the line of sight and an edge: 0 is an edge seen as a dot. */
export const edgeAngle = (dir, along) => Math.acos(Math.min(1, Math.abs(dot(unit(dir), unit(along))))) / DEG;
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const within = ([x, y], [l, t, w, h], margin = 0) => x >= l - margin && x <= l + w + margin && y >= t - margin && y <= t + h + margin;

/** "free", "covered" (a panel or a bar lies over it) or "outside" the window. area: { domain, obstacles }. */
export function spot(at, { domain, obstacles }, margin = MARGIN_PT) {
  if (!at || !within(at, domain, -margin)) return "outside";
  return obstacles.some((r) => within(at, r, margin)) ? "covered" : "free";
}

/** Whether something met at `hit` along the line of sight hides a target at `depth`. */
export const hides = (hit, depth, camera) => hit !== null && hit < depth - Math.max(0.3, camera.distance * 0.003);

/** How far along the line of sight the thing under the pointer is (`hover` of ui.inspect), or null if it can't be told. */
export function hoverDepth(hover, line, planes) {
  if (!hover) return null;
  const at = hover.point ?? (hover.at?.length === 3 ? hover.at : null);
  if (at) return dot(sub(at, line.origin), line.dir);
  const plane = planes.get(hover.sketch);
  return plane ? meets(line, plane) : null;
}

export function nameHover(hover) {
  if (hover.type === "plane") return `the sheet ${hover.name}`;
  if (hover.type === "profile" || hover.type?.startsWith("sketch_")) return "another sketch";
  return hover.body ? `the body ${hover.body}` : `a ${String(hover.type).replaceAll("_", " ")}`;
}

/** Rays that touch a point from every side, slightly shifted too, so that one on an edge meets both its faces. */
export function feelers(point, reach = 0.3, shift = 0.05) {
  const steps = [-1, 0, 1];
  const ways = steps.flatMap((x) => steps.flatMap((y) => steps.map((z) => [x, y, z]))).filter((d) => d.some(Boolean)).map(unit);
  const shifts = [[0, 0, 0], [shift, 0, 0], [-shift, 0, 0], [0, shift, 0], [0, -shift, 0], [0, 0, shift], [0, 0, -shift]];
  return shifts.flatMap((s) => ways.map((d) => ({ origin: add(add(point, s), scale(d, reach)), dir: scale(d, -1) })));
}

/** The different directions the faces at a point look, from what the feelers met. */
export function normalsAt(point, hits, near = 0.15) {
  const found = [];
  for (const hit of hits.flat()) {
    if (!hit?.normal || !hit.point || length(sub(hit.point, point)) > near) continue;
    const n = unit(hit.normal);
    if (n && !found.some((m) => dot(m, n) > Math.cos(15 * DEG))) found.push(n);
  }
  return found;
}

/** Two faces meet in an edge that runs along both; more meet in a corner, which has no direction. */
export const edgeAlong = (normals) => (normals.length === 2 ? unit(cross(...normals)) : null);

/**
 * What is wrong with one target, worst first: [{ kind, ...}].
 * mark: { at, dir, normals, edge, wants: "edge" | "face", front: name of what hides it }
 */
export function judge(mark, area) {
  const where = spot(mark.at, area);
  if (where !== "free") return [{ kind: where }];
  const wrong = [];
  if (mark.front) wrong.push({ kind: "hidden", by: mark.front });
  if (mark.wants === "edge" && mark.edge) {
    const angle = edgeAngle(mark.dir, mark.edge);
    if (angle < FLAT_DEG) wrong.push({ kind: "end-on", angle: Math.round(angle) });
  } else if (mark.normals?.length) {
    // A corner or an edge touches several faces: one of them well in sight is enough.
    const angle = Math.max(...mark.normals.map((n) => faceAngle(mark.dir, n)));
    if (angle < FLAT_DEG) wrong.push({ kind: "edge-on", angle: Math.round(angle) });
  }
  return wrong;
}

/** With more of the design in the window than this, in mm from top to bottom, clicks in a sketch only land on tens. */
export const FINE_GRID_MM = 238;

/** Whether a line that names a place in numbers, "near (-8, 8)", can't be followed from here: the grid is too coarse. */
export function offGrid(camera, place, text) {
  if (!place || 2 * halfHeight(camera, camera.distance) <= FINE_GRID_MM || place.every((n) => n % 10 === 0)) return false;
  return [...(text ?? "").matchAll(/(-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)/g)].some(([, x, y]) => +x === place[0] && +y === place[1]);
}

/** Pairs of different targets that lie too close together: [i, j, points between]. */
export function closePairs(marks) {
  const pairs = [];
  marks.forEach((a, i) => marks.slice(i + 1).forEach((b, k) => {
    if (!a.at || !b.at || JSON.stringify(a.ring) === JSON.stringify(b.ring)) return;
    const d = distance(a.at, b.at);
    if (d < CLOSE_PT) pairs.push([i, i + 1 + k, Math.round(d)]);
  }));
  return pairs;
}

// ---- The smallest cure ----

const FACTORS = [1.25, 1.5, 2, 2.5, 3, 4, 6, 8];
const allFree = (camera, viewport, area, points) => points.every((p) => spot(project(camera, viewport, p), area) === "free");

/** How much farther away every point is in the free part of the window; null when no distance does it. */
export function zoomOut(camera, viewport, area, points) {
  if (!points.length) return null;
  return FACTORS.find((f) => allFree({ ...camera, distance: camera.distance * f }, viewport, area, points)) ?? null;
}

/** How much closer two points are far enough apart and still in the free part; null when no distance does it. */
export function comeCloser(camera, viewport, area, points) {
  return FACTORS.find((f) => {
    const nearer = { ...camera, distance: camera.distance / f };
    const [a, b] = points.map((p) => project(nearer, viewport, p));
    return a && b && distance(a, b) >= CLOSE_PT && allFree(nearer, viewport, area, points);
  }) ?? null;
}

/** The camera after a wheel, `factor` farther away; the point under the pointer stays where it is. */
export function wheel(camera, factor, about = camera.target) {
  return { ...camera, distance: camera.distance * factor, target: add(about, scale(sub(camera.target, about), factor)) };
}

/**
 * The camera after the design was slid the least that brings every point into the free part of the window; as it was
 * when no slide does it.
 */
export function slide(camera, viewport, area, points) {
  if (!points.length || allFree(camera, viewport, area, points)) return camera;
  const { right, up } = basis(camera);
  const k = viewport[3] / 2 / halfHeight(camera, camera.distance);
  const step = 40, across = Math.ceil(viewport[2] / step), down = Math.ceil(viewport[3] / step);
  const shifts = [];
  for (let i = -across; i <= across; i++) for (let j = -down; j <= down; j++) shifts.push([i * step, j * step]);
  shifts.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  for (const [x, y] of shifts) {
    const slid = { ...camera, target: add(camera.target, add(scale(right, -x / k), scale(up, y / k))) };
    if (allFree(slid, viewport, area, points)) return slid;
  }
  return camera;
}

/** kind of finding, and what helps: { out, closer: factors or null, home: true when the home view shows it }. */
export function cure(kind, { out = null, closer = null, home = false }) {
  if (kind === "grid") return "zoom in first";
  if (kind === "outside" || kind === "covered") {
    if (out !== null && (out <= 3 || !home)) return `zoom out by about ${out}`;
  }
  if (kind === "close" && closer !== null) return `come closer, by about ${closer}`;
  return home ? "click the small house" : "turn the view by hand, or move the target";
}

// ---- What a learner does in a step ----

/** What a line of a step tells the learner to do to the view, or null. */
export function viewLine(text) {
  if (/\bhouse\b/i.test(text)) return { view: "home" };
  if (/\bclick fit\b/i.test(text)) return { view: "fit" };
  if (/right mouse button/i.test(text)) return { turn: true };
  // Held down, the wheel slides the view. Rolled away from the learner, it comes closer.
  if (/\b(hold|press)\b[^.]*\bwheel\b/i.test(text)) return { slide: true };
  if (/\b(roll|use|scroll)\b[^.]*\bwheel\b|\bzoom (in|out)\b/i.test(text)) {
    return { zoom: /closer|bigger|zoom in\b|away from you/i.test(text) ? "in" : "out" };
  }
  return null;
}

/** The camera check of a step, also inside all or any. */
export function cameraCheck(check) {
  if (!check) return null;
  if (check.kind === "camera_view" || check.kind === "camera_moved") return check;
  return [...(check.all ?? []), ...(check.any ?? [])].map(cameraCheck).find(Boolean) ?? null;
}

/** The least that satisfies a camera check, in the direction the demo goes: an action the player can run. */
export function leastMove(check, demo = []) {
  if (check.kind === "camera_view") return { view: check.view };
  const moves = demo.map((a) => a.camera).filter(Boolean);
  if (check.pan !== undefined) return moves.find((m) => m.pan) ? { camera: { pan: moves.find((m) => m.pan).pan } } : null;
  if (check.zoom_ratio !== undefined) {
    const out = check.zoom ? check.zoom === "out" : (moves.find((m) => m.zoom)?.zoom ?? 1) < 1;
    return { camera: { zoom: out ? 1 / check.zoom_ratio : check.zoom_ratio } };
  }
  const turn = moves.find((m) => m.orbit_deg || m.tilt_deg);
  if (turn && !turn.orbit_deg) return { camera: { tilt_deg: Math.sign(turn.tilt_deg) * check.min_deg } };
  return { camera: { orbit_deg: Math.sign(turn?.orbit_deg ?? 1) * check.min_deg } };
}

/** A ring this tool judges: a point of the design, or a plane. */
export const isPlace = (ring) => Boolean(ring.world || ring.sketch || ring.plane);

/** The line of `do` each ring belongs to, as tools/step-pictures.mjs numbers them; 0 without lines. */
export function ringLines(step) {
  const p = step.picture, lines = step.do?.length ?? 0;
  if (!lines) return (p.rings ?? []).map(() => 0);
  const before = p.box ? p.box.length : p.button === false ? 0 : 1;
  return (p.rings ?? []).map((_, i) => Math.min(p.numbers?.[before + i] ?? before + i + 1, lines));
}

/**
 * A step as a learner goes through it, in order:
 *   { act }: one of the demo's commands
 *   { view }, { zoom: "in" | "out" }, { turn }, { slide }: what a line tells them to do to the view
 *   { move }: the least the step's camera check accepts
 *   { look: [{ ring, line }] }: they are about to click these places, all from the same view
 *   { demo }: an action the player does itself in every mode, its views included
 */
export function walk(step) {
  if (step.auto) return (step.demo ?? []).map((demo) => ({ demo }));
  const commands = (step.demo ?? []).filter((a) => a.command && !a.command.startsWith("view."));
  // The whole instruction in one text: what its first sentence says comes before the clicks, the rest after.
  const lines = step.do?.map((l) => l.text) ?? (step.task ?? "").split(/(?<=[.!?])\s+/).filter(Boolean);
  const numbered = Boolean(step.do?.length);
  const p = step.picture;
  const at = p && !p.of ? ringLines(step) : [];
  const rings = at.map((line, i) => ({ ring: p.rings[i], line: numbered ? line : 1 })).filter((r) => isPlace(r.ring));
  const events = [];
  let done = 0;
  const run = (n) => { while (done < n) events.push({ act: commands[done++] }); };
  const index = (id) => commands.findIndex((a) => a.command === id);
  // Lines with nothing between them see the same view: one look, so that all their targets are compared.
  const look = (targets) => {
    if (events.at(-1)?.look) events.at(-1).look.push(...targets);
    else events.push({ look: [...targets] });
  };

  const check = cameraCheck(step.check);
  if (check) {
    if (rings.length) look(rings);
    run(commands.length);
    const told = lines.map(viewLine).filter(Boolean), set = told.filter((v) => v.view);
    events.push(...set);
    if (told.length > set.length || !set.length || check.zoom_ratio !== undefined) {
      const move = leastMove(check, step.demo);
      if (move) events.push({ move });
    }
    return events;
  }

  const last = Math.max(0, ...rings.map((r) => r.line));
  const create = index("sketch.create"), finish = index("sketch.finish"), then = p?.then ? index(p.then) : -1;
  // How many commands are done when a ring is clicked. The sheet a sketch goes on is clicked before there is one.
  const before = ({ ring }) => {
    if (p.when === "then" && then >= 0) return then;
    if (create >= 0 && (p.when ?? "after") === "after" && (ring.sketch || ring.world)) return create + 1;
    return 0;
  };
  const late = [];
  lines.forEach((text, i) => {
    const line = i + 1, view = viewLine(text);
    const here = rings.filter((r) => r.line === line);
    // "Click there. Hold the wheel and drag, then click here": the first click comes before the slide.
    const click = text.search(/\bclick\b/i);
    const midway = Boolean(view?.slide) && here.length > 1 && click >= 0 && click < text.search(/\b(hold|press)\b/i);
    if (view && !midway) (line > last && line > 1 && commands.length ? late : events).push(view);
    // "Click Finish Sketch" as the start of a step that goes on.
    if (finish === 0 && commands.length > 1 && /\bfinish\b/i.test(text) && line <= last) run(1);
    let first = midway;
    for (const n of [...new Set(here.map(before))].sort((a, b) => a - b)) {
      run(n);
      let targets = here.filter((r) => before(r) === n);
      if (first) {
        look(targets.slice(0, 1));
        events.push(view);
        targets = targets.slice(1);
        first = false;
      }
      if (targets.length) look(targets);
    }
  });
  run(commands.length);
  return [...events, ...late];
}

/** Whether a line asks for an edge rather than a face. */
export const wantsEdge = (text, command = "") => /\b(edge|edges)\b/i.test(text) || (!text && /^solid\.(fillet|chamfer)$/.test(command));

// ---- The report ----

const SAYS = {
  outside: () => "is outside the window",
  covered: () => "lies under a panel or a bar",
  hidden: (f) => `is behind ${f.by}`,
  "edge-on": (f) => `is seen edge-on (${f.angle}°)`,
  "end-on": (f) => `is an edge seen along its length (${f.angle}°)`,
  grid: () => "is no place the grid stops at from so far away",
  close: (f) => `is only ${f.points} points from ${JSON.stringify(f.other)}`,
};

/** The same finding at several window sizes is one, with all its sizes, and with each size's cure where they differ. */
export function merge(findings) {
  const all = new Map();
  for (const f of findings) {
    const key = JSON.stringify([f.lesson, f.step, f.target, f.kind, f.other]);
    const was = all.get(key);
    if (!was) all.set(key, { ...f, sizes: [f.size], size: undefined, cures: new Map([[f.cure, [f.size]]]) });
    else if (!was.sizes.includes(f.size)) {
      was.sizes.push(f.size);
      was.cures.set(f.cure, [...(was.cures.get(f.cure) ?? []), f.size]);
    }
  }
  return [...all.values()].map(({ cures, ...f }) => ({
    ...f, cure: cures.size === 1 ? f.cure : [...cures].map(([cure, sizes]) => `at ${sizes.join(", ")} ${cure}`).join("; "),
  }));
}

export const sentence = (f) =>
  `${f.number} ${f.lesson}/${f.step}: ${JSON.stringify(f.target)} ${SAYS[f.kind](f)}${f.turned ? ", after a turn by hand" : ""} -> ${f.cure} (${f.sizes.join(", ")})`;
