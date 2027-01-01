// Evaluates a lesson step's `check` (schema/lesson.schema.json#/$defs/check)
// against a snapshot of the live design. Pure: no I/O, no lesson text.

const DEG = Math.PI / 180;

/** "ExtrudeFeature" reads as "extrude", "RectangularPatternFeature" as "rectangular pattern". */
const nounOf = (type) => type.replace(/Feature$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();

// Camera yaw/pitch of each standard view, as SolidCraft's `ui.camera` reports
// them after `ui.view` (0.68.0, frame null, Z up).
export const VIEW_ANGLES = {
  front: { yaw: 0, pitch: 0 },
  back: { yaw: Math.PI, pitch: 0 },
  left: { yaw: Math.PI / 2, pitch: 0 },
  right: { yaw: -Math.PI / 2, pitch: 0 },
  top: { yaw: 0, pitch: Math.PI / 2 },
  bottom: { yaw: 0, pitch: -Math.PI / 2 },
  iso: { yaw: -Math.PI / 4, pitch: Math.atan(1 / Math.SQRT2) },
};

export function viewDirection({ yaw, pitch }) {
  return [Math.cos(pitch) * Math.sin(yaw), Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch)];
}

export function angleBetween(a, b) {
  const da = viewDirection(a);
  const db = viewDirection(b);
  const dot = da[0] * db[0] + da[1] * db[1] + da[2] * db[2];
  return Math.acos(Math.min(1, Math.max(-1, dot)));
}

function countOk(spec, n) {
  if (!spec) return true;
  if (spec.equals !== undefined && n !== spec.equals) return false;
  if (spec.min !== undefined && n < spec.min) return false;
  if (spec.max !== undefined && n > spec.max) return false;
  return true;
}

const SINGULAR = { "degrees of freedom": "degree of freedom", lines: "line", circles: "circle", arcs: "arc", profiles: "profile", dimensions: "dimension", bodies: "body", "loose ends": "loose end", "overlapping pairs": "overlapping pair" };

const UNITS = { "": 1, mm: 1, cm: 10, m: 1000, in: 25.4, deg: 1, "°": 1 };

/** The number a dialog's text stands for ("30", "30 mm", "3 cm"), or null for anything else, such as a formula. */
export function typedNumber(text) {
  const m = String(text ?? "").trim().match(/^(-?\d*\.?\d+)\s*([a-z°]*)$/);
  return m && m[2] in UNITS ? Number(m[1]) * UNITS[m[2]] : null;
}

/** What a dialog's field holds, by its label. A shape placed by a point keeps X, Y and Z apart from its other inputs. */
function fieldText(made, label) {
  const input = (made.inputs ?? []).find((i) => i.label === label);
  if (input) return input.expression ?? "";
  const at = made.definition?.corner ?? made.definition?.base;
  const typed = Array.isArray(at) ? at["XYZ".indexOf(label)] : undefined;
  return typeof typed === "number" || typeof typed === "string" ? String(typed) : null;
}

/** Whether a choice in a definition is the wanted one: a word, yes or no, null for one that isn't there, a count for a
 * list, or any of several. */
function holds(now, want) {
  if (Array.isArray(want)) return want.some((w) => holds(now, w));
  if (want === null) return now == null;
  if (typeof want === "object") return (now == null || Array.isArray(now)) && countOk(want, now?.length ?? 0);
  return now === want;
}

/** Whether a formula uses this parameter: "width" is in "-width/2", not in "width_2". */
const usesName = (text, name) => (text.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? []).includes(name);

/** The names in the parts list of what a joint holds on one side ("a" or "b"): the copy placed there, and whatever inside it is joined. */
function heldNames(comps, joint, side) {
  const placed = comps.flatMap((c) => c.children ?? []);
  return [joint[side], ...(joint[`${side}_inside`] ?? [])].flatMap((id) => {
    // 0 stands for the design itself.
    const use = id === 0 ? { component: 0 } : placed.find((o) => o.id === id);
    const comp = use && comps.find((c) => c.id === use.component);
    return comp ? [comp.name] : [];
  });
}

/** Whether a joint's frame ({origin, z}) turns or slides along this line: parallel to it either way, and on it. */
function onAxis(frame, { along, through }, tol) {
  const i = "XYZ".indexOf(along);
  return [0, 1, 2].every((k) => k === i || (Math.abs(frame.z[k]) <= 0.01 && (typeof through?.[k] !== "number" || Math.abs(frame.origin[k] - through[k]) <= tol)));
}

/** What a joint of the right type has wrong, as [message, test] in the order it is told; label: how it is called. */
function jointRules(want, comps, label) {
  const tol = want.tolerance ?? 0.1;
  const frames = (j) => [j.frame_a, j.frame_b].filter(Boolean);
  const rules = [];
  if (want.parts) {
    const [one, other] = want.parts;
    rules.push([`${label} between ${one} and ${other}`, (j) => {
      const a = heldNames(comps, j, "a");
      const b = heldNames(comps, j, "b");
      return (a.includes(one) && b.includes(other)) || (a.includes(other) && b.includes(one));
    }]);
  }
  if (want.first) rules.push([`${label} with ${want.first} picked first`, (j) => heldNames(comps, j, "a").includes(want.first)]);
  if (want.axis) rules.push([`${label} on the line the task names`, (j) => frames(j).length > 0 && frames(j).every((f) => onAxis(f, want.axis, tol))]);
  if (want.at) rules.push([`${label} at the point the task names`, (j) => frames(j).some((f) => want.at.every((v, k) => v === null || Math.abs(f.origin[k] - v) <= tol))]);
  return rules;
}

/** What a check reads of the open drawing beyond drawing.inspect, so a snapshot runs no more commands than that. */
export function drawnReads(check) {
  const reads = { bom: false, sizes: false, marks: false };
  const walk = (c) => {
    for (const part of [...(c?.all ?? []), ...(c?.any ?? [])]) walk(part);
    if (c?.kind !== "drawing") return;
    reads.bom ||= !!c.balloons_on;
    reads.sizes ||= !!(c.sizes || c.dimensions_in);
    reads.marks ||= !!(c.sections || c.details);
  };
  walk(check);
  return reads;
}

/**
 * What a check needs read beyond what every look at the design reads, for a session's snapshot(). The overlap analysis can
 * take most of a minute, and a step's definition or the sheet rules are a read of their own. The same choice as `walk` in checks.rs.
 */
export function checkReads(check) {
  const reads = { drawn: drawnReads(check), overlaps: false, mass: false, rules: false, definitions: [] };
  const walk = (c) => {
    for (const part of [...(c?.all ?? []), ...(c?.any ?? [])]) walk(part);
    reads.overlaps ||= c?.kind === "interference";
    reads.mass ||= c?.kind === "materials";
    reads.rules ||= c?.kind === "sheet_rule";
    const defined = c?.kind === "feature" && (c.inputs || c.from || c.about || c.sits || c.chosen);
    if (defined && !reads.definitions.includes(c.type)) reads.definitions.push(c.type);
  };
  walk(check);
  return reads;
}

/** Which way a dimension runs on the sheet, from its first line with any length: across, up, or slanted. Null when it isn't drawn. */
function wayOf(dimension) {
  for (const line of dimension.layout?.dimension_lines ?? []) {
    const [from, to] = [line[0], line.at(-1)];
    const dx = Math.abs(to[0] - from[0]);
    const dy = Math.abs(to[1] - from[1]);
    if (dx + dy < 1e-6) continue;
    return dy <= 0.02 * dx ? "across" : dx <= 0.02 * dy ? "up" : "slanted";
  }
  return null;
}

/** The numbers the dimensions of these views show, a chain's one by one. One typed over with other text shows none. */
function shownSizes(views) {
  const shown = [];
  for (const view of views) {
    for (const d of view.sizes ?? []) {
      const own = d.status === "overridden" && !!d.measured_text && (d.text ?? "").includes(d.measured_text);
      if (d.status !== "ok" && !own) continue;
      for (const m of d.members?.length ? d.members : [d]) {
        if (typeof m.value !== "number") continue;
        const text = m.measured_text ?? m.text ?? "";
        shown.push({ value: m.value, unit: text.includes("°") ? "deg" : "mm", way: wayOf(d), label: view.label });
      }
    }
  }
  return shown;
}

/** Whether the dimensions of one of these views were not read. */
const sizesUnread = (views) => views.some((v) => v.dimensions?.length > 0 && !v.sizes);

/** How many different sizes these are: the same number the same way again adds nothing. */
function differentSizes(shown) {
  const kept = [];
  for (const s of shown) {
    if (!kept.some((k) => k.unit === s.unit && Math.abs(k.value - s.value) <= 0.01 && (k.way === null || s.way === null || k.way === s.way))) kept.push(s);
  }
  return kept.length;
}

/** The wanted sizes no dimension is left for. Each takes a dimension of its own, and earlier ones go first. */
function sizesWithout(wants, shown) {
  const fits = (want, s) =>
    Math.abs(s.value - want.value) <= (want.tolerance ?? 0.01) &&
    s.unit === (want.unit ?? "mm") &&
    (!want.way || s.way === null || s.way === want.way) &&
    (!want.in || [want.in].flat().includes(s.label));
  const takenBy = shown.map(() => null);
  const place = (w, seen) => {
    for (let i = 0; i < shown.length; i++) {
      if (seen.has(i) || !fits(wants[w], shown[i])) continue;
      seen.add(i);
      if (takenBy[i] === null || place(takenBy[i], seen)) {
        takenBy[i] = w;
        return true;
      }
    }
    return false;
  };
  return wants.filter((_, w) => !place(w, new Set()));
}

function sizeMiss(want) {
  const way = { across: ", measured across", up: ", measured up and down" }[want.way] ?? "";
  const where = want.in ? ` in the view ${[want.in].flat().join(" or ")}` : "";
  return want.say ?? `a dimension that says ${want.value}${want.unit === "deg" ? "°" : " mm"}${way}${where}`;
}

function balloonMiss(who, spec, n) {
  const one = (spec.equals ?? spec.max ?? spec.min) === 1;
  if (spec.say) return spec.say;
  return n === 0 && one ? `a balloon for ${who}` : `${who} with ${describeCount(spec)} balloon${one ? "" : "s"} (found ${n})`;
}

/** What is wrong with a section or detail view: "" when nothing is, null when that can't be told, as of one that isn't drawn. */
function viewMiss(want, view, parent) {
  const miss = markMiss(want, view, parent);
  return miss === "" && view.status && view.status !== "drawn" ? null : miss;
}

/**
 * The same from the mark the view leaves on the one it was made from: null when the mark can't be seen. place counts in
 * parts of that view, from its left and from its bottom.
 */
function markMiss(want, view, parent) {
  if (!want.line && !want.place && !want.larger) return "";
  const { mark } = view;
  if (!mark) return null;
  const across = mark.max[0] - mark.min[0];
  const up = mark.max[1] - mark.min[1];
  if (want.line === "level" && !(up <= 0.01 * across)) return `a cutting line that runs across the view ${want.of}`;
  if (want.line === "upright" && !(across <= 0.01 * up)) return `a cutting line that runs up and down the view ${want.of}`;
  if (want.place) {
    if (!parent.box) return null;
    for (const [key, i] of [["right", 0], ["up", 1]]) {
      const range = want.place[key];
      if (!range) continue;
      const size = parent.box.max[i] - parent.box.min[i];
      const part = (v) => (v - parent.box.min[i]) / size;
      // A cut is there with its whole line, a detail with the middle of its outline.
      const middle = (mark.min[i] + mark.max[i]) / 2;
      const [low, high] = view.kind === "detail" ? [middle, middle] : [mark.min[i], mark.max[i]];
      if (!(part(low) >= range.min - 1e-6 && part(high) <= range.max + 1e-6)) return `the ${view.kind === "detail" ? "detail's outline" : "cutting line"} where the task puts it on the view ${want.of}`;
    }
  }
  if (want.larger) {
    if (!view.box) return null;
    const times = (view.box.max[0] - view.box.min[0]) / across;
    if (!(times >= want.larger - 0.01)) return `a detail view at least ${want.larger} times as large as the view ${want.of}`;
  }
  return "";
}

/** "at least 1 profile", "exactly 2 circles". */
function countPhrase(spec, noun) {
  const n = spec.equals ?? spec.max ?? spec.min;
  return `${describeCount(spec)} ${n === 1 ? SINGULAR[noun] ?? noun : noun}`;
}

function describeCount(spec) {
  if (spec.equals !== undefined) return `exactly ${spec.equals}`;
  if (spec.min !== undefined && spec.max !== undefined) return `${spec.min} to ${spec.max}`;
  if (spec.min !== undefined) return `at least ${spec.min}`;
  return `at most ${spec.max}`;
}

/** Normal of a sketch plane as XY / XZ / YZ, or null for any other plane; offset: how far along that axis it sits. */
export function planeName(plane, offset = 0) {
  const [ax, ay, az] = plane.x_dir;
  const [bx, by, bz] = plane.y_dir;
  const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const at = (i) => Math.abs(Math.abs(n[i]) - 1) < 1e-6;
  const onOrigin = (i) => Math.abs(plane.origin[i] - offset) < 1e-6;
  if (at(2) && onOrigin(2)) return "XY";
  if (at(1) && onOrigin(1)) return "XZ";
  if (at(0) && onOrigin(0)) return "YZ";
  return null;
}

/** How far off something is, as short as it can be said: one decimal, or two when it is less than 1 mm. */
function about(mm) {
  const parts = mm < 1 ? 100 : 10;
  return Math.round(mm * parts) / parts;
}

// The sides of a body, in the order they are told: which corner and axis each is, and its two ways to be off.
const SIDES = [
  ["left side", "min", 0, ["far left", "far right"]],
  ["right side", "max", 0, ["far left", "far right"]],
  ["front", "min", 1, ["far forward", "far back"]],
  ["back", "max", 1, ["far forward", "far back"]],
  ["bottom", "min", 2, ["low", "high"]],
  ["top", "max", 2, ["low", "high"]],
];

/** What is wrong when no body has the corners `want` asks for: the side of the nearest body that is off the most, and by
 * how much. Of sides that are off by the same, the first is told. A body that is right for another entry stays out of it.
 * Of two bodies equally near, it is the later one: a copy left on top of a part that is right. */
function sideOff(want, wants, bodies, fits) {
  const off = (b) => SIDES.map(([, end, axis]) => (b.bbox[end]?.[axis] ?? 0) - want[end][axis]);
  const far = (b) => off(b).reduce((sum, d) => sum + Math.abs(d), 0);
  const loose = bodies.filter((b) => b.bbox && !wants.some((w) => fits(w, b)));
  if (!loose.length) return "one more part where the task says";
  const near = loose.reduce((best, b) => (far(b) <= far(best) ? b : best));
  const by = off(near);
  const worst = by.reduce((w, d, i) => (Math.abs(d) > Math.abs(by[w]) + 1e-6 ? i : w), 0);
  const [side, , , ways] = SIDES[worst];
  const whose = bodies.length > 1 && typeof near.name === "string" ? ` of ${near.name}` : "";
  return `the ${side}${whose} is ${about(Math.abs(by[worst]))} mm too ${ways[by[worst] > 0 ? 1 : 0]}`;
}

/** How far apart two ends are that should meet in a corner: the smallest gap between two ends that nothing else ends
 * at. Null when all of them meet. */
function openCorner(curves) {
  const ends = curves.flatMap((c, i) => (c.type === "line" || c.type === "arc" ? [c.start_at, c.end_at].filter(Array.isArray).map((at) => ({ i, at })) : []));
  const apart = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
  const loose = ends.filter((a) => !ends.some((b) => a.i !== b.i && apart(a, b) <= 0.001));
  const gaps = loose.flatMap((a, n) => loose.slice(n + 1).filter((b) => b.i !== a.i).map((b) => apart(a, b)));
  return gaps.length ? Math.min(...gaps) : null;
}

/** How far a sketch plane leans from XY, XZ or YZ, in degrees from 0 to 90, or null if the reply has no such plane. */
export function tiltOf(plane, from) {
  const [a, b] = [plane?.x_dir, plane?.y_dir];
  if (!Array.isArray(a) || !Array.isArray(b)) return null;
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const along = Math.abs(n[{ YZ: 0, XZ: 1, XY: 2 }[from]]);
  return Math.abs(Math.hypot(...n) - 1) < 1e-6 ? Math.acos(Math.min(1, along)) / DEG : null;
}

/** The places where an arc goes farthest left, right, up and down in the sketch, those it reaches. It runs
 * counterclockwise from its start to its end. */
function arcReach({ center_at: c, start_at: a, end_at: b }) {
  if (![a, b, c].every(Array.isArray)) return [];
  const turn = (from, to) => (((to - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const [first, last] = [a, b].map((p) => Math.atan2(p[1] - c[1], p[0] - c[0]));
  const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
  // Ends that meet make a full turn.
  const sweep = turn(first, last) || 2 * Math.PI;
  return [[1, 0], [0, 1], [-1, 0], [0, -1]]
    .filter((_, i) => turn(first, (i * Math.PI) / 2) < sweep)
    .map(([x, y]) => [c[0] + r * x, c[1] + r * y]);
}

/** Both ends of a curve that has ends: none for a circle or a closed spline. */
function endsOf(c) {
  if (c.type === "spline") return c.periodic ? [] : [c.points_at?.[0], c.points_at?.at(-1)];
  return ["line", "arc", "conic"].includes(c.type) ? [c.start_at, c.end_at] : [];
}

/** Dimensions that can run from one end of a line to the other. */
const SPANS = ["distance", "distance_x", "distance_y", "point_line_distance"];

function sketchFacts(sk) {
  const curves = sk.curves ?? [];
  // The learner's own curves: not construction, and not reference geometry such as edges projected
  // from the model. Those carry a link; text outlines carry one too, of kind "text", and are theirs.
  const kindOf = new Map((sk.links ?? []).map((l) => [l.id, l.kind]));
  const real = curves.filter((c) => !c.construction && (c.link == null || kindOf.get(c.link) === "text"));
  const own = new Set(real.map((c) => c.id));
  // A profile bounded only by projected edges is the face itself, not something drawn.
  const drawn = (p) => !Array.isArray(p.curves) || p.curves.some((id) => own.has(id));
  const areas = Array.isArray(sk.profiles) ? sk.profiles : [];
  const round = (id) => real.some((c) => c.id === id && c.type === "circle");
  // A sketch's own axes may point either way (the Front plane's can stand on its head), so places are told as
  // the design has them: across, then up or back.
  const { origin: o, x_dir: x, y_dir: y } = sk.plane ?? {};
  const lies = [0, 1, 2].filter((i) => Math.max(Math.abs(x?.[i] ?? 0), Math.abs(y?.[i] ?? 0)) > 0.5).slice(0, 2);
  const tips = real.flatMap(endsOf).filter(Array.isArray);
  const place = ([u, v]) => lies.map((i) => o[i] + u * x[i] + v * y[i]);
  return {
    name: sk.name,
    plane: (offset) => planeName(sk.plane, offset),
    tilt: (from) => tiltOf(sk.plane, from),
    lines: real.filter((c) => c.type === "line").length,
    circles: real.filter((c) => c.type === "circle").length,
    arcs: real.filter((c) => c.type === "arc").length,
    profiles: Array.isArray(sk.profiles) ? sk.profiles.filter(drawn).length : (sk.profiles ?? 0),
    // A dimension is a constraint that carries a value (it drives a parameter).
    dimensions: (sk.constraints ?? []).filter((k) => k.value !== undefined || k.param !== undefined).length,
    expressions: (sk.constraints ?? []).map((k) => k.expression).filter((e) => typeof e === "string").map((e) => e.trim()),
    // A gray reference dimension only reads a size: it carries a value, but nothing that was typed.
    values: (sk.constraints ?? []).filter((k) => k.type !== "angle" && (k.expression != null || k.param != null)).map((k) => k.value).filter((v) => typeof v === "number"),
    angles: (sk.constraints ?? []).filter((k) => k.type === "angle" && typeof k.value === "number").map((k) => Math.abs(k.value) * (180 / Math.PI)),
    // Where the drawing is: line and arc ends, and the centers of circles and arcs.
    points: real.flatMap((c) => [c.start_at, c.end_at, c.center_at]).filter(Array.isArray),
    /** Whether a size stands on the line that runs between these two places, drawn either way round. */
    sizeOn: ({ size, line, tolerance }) => {
      const near = (p, q) => p.every((v, i) => Math.abs(v - q[i]) <= tolerance);
      const there = (c) => {
        if (c?.type !== "line" || !Array.isArray(c.start_at) || !Array.isArray(c.end_at)) return false;
        const [a, b] = [place(c.start_at), place(c.end_at)];
        return (near(a, line[0]) && near(b, line[1])) || (near(a, line[1]) && near(b, line[0]));
      };
      const typed = (sk.constraints ?? []).filter((k) => k.type !== "angle" && (k.expression != null || k.param != null) && Math.abs(Math.abs(k.value) - size) <= 0.01);
      // The size of a line names it, by its place in the list. One between two points or lines names those, and then
      // the line has to be that long. One measured from the line itself runs across it, and a radius along no line.
      const long = (c) => Math.hypot(c.end_at[0] - c.start_at[0], c.end_at[1] - c.start_at[1]);
      return typed.some((k) => (k.type === "length" ? there(curves[k.l]) : SPANS.includes(k.type) && !there(curves[k.l]) && real.some((c) => there(c) && Math.abs(long(c) - size) <= 0.01)));
    },
    radii: real.filter((c) => c.type === "circle" || c.type === "arc").map((c) => c.radius).filter((v) => typeof v === "number"),
    centers: real.filter((c) => c.type === "circle").map((c) => c.center_at).filter(Array.isArray).map(place),
    openCorner: openCorner(real),
    /** Where the lines end, and the arcs too if asked (true), or all the arcs reach ("whole"). */
    ends: (arcs) =>
      real
        .filter((c) => c.type === "line" || (arcs && c.type === "arc"))
        .flatMap((c) => [c.start_at, c.end_at, ...(arcs === "whole" && c.type === "arc" ? arcReach(c) : [])])
        .filter(Array.isArray)
        .map(place),
    "loose ends": tips.filter((p, i) => !tips.some((q, j) => i !== j && Math.hypot(p[0] - q[0], p[1] - q[1]) <= 0.01)).length,
    circleCuts: areas.some((p) => (p.curves ?? []).length > 1 && p.curves.some(round)),
    // Apart: some shape is whole without the circle, and neither is a hole in the other. A stray line may cross it.
    circleApart: areas.some((p) => p.curves?.length && !p.curves.some(round)) && !areas.some((p) => (p.curves ?? []).some(round) && p.holes?.length),
    circleHeld: areas.some((p) => (p.holes ?? []).some((h) => Array.isArray(h) && h.some(round))),
    texts: (sk.links ?? []).filter((l) => l.kind === "text").map((l) => l.source ?? {}),
    dof: sk.dof ?? 0,
    fully_constrained: !!sk.fully_constrained,
    constraintTypes: (sk.constraints ?? []).map((k) => k.type),
  };
}

/** Whether what is drawn meets the part, both seen straight onto the sketch: their outlines overlap, or lie
 * against each other along more than a corner. */
function touchesPart(sk, bodies) {
  const { origin: o, x_dir: x, y_dir: y } = sk.plane;
  const drawn = (sk.curves ?? [])
    .filter((c) => !c.construction && c.link == null)
    .flatMap((c) => [c.start_at, c.end_at])
    .filter(Array.isArray)
    .map(([u, v]) => [0, 1, 2].map((i) => o[i] + u * x[i] + v * y[i]));
  const across = [0, 1, 2].filter((i) => Math.max(Math.abs(x[i]), Math.abs(y[i])) > 0.5);
  return drawn.length > 0 && bodies.some((b) => {
    const shared = across.map((i) => Math.min(Math.max(...drawn.map((p) => p[i])), b.bbox.max[i]) - Math.max(Math.min(...drawn.map((p) => p[i])), b.bbox.min[i]));
    // Hidden inside the part, it adds nothing.
    const past = across.some((i) => drawn.some((p) => p[i] > b.bbox.max[i] + 0.01 || p[i] < b.bbox.min[i] - 0.01));
    return past && shared.every((s) => s >= -0.01) && shared.some((s) => s > 0.01);
  });
}

function sketchMatches(spec, f) {
  const misses = [];
  // tilt: a slanted sheet, at this angle to the plane, wherever it is. The sketch says how it lies, not on what.
  if (spec.tilt !== undefined) {
    const tilt = f.tilt(spec.plane);
    if (tilt === null || Math.abs(tilt - spec.tilt) > 0.1) misses.push(`on a plane at ${spec.tilt}° to the ${spec.plane} plane`);
  } else if (spec.plane && f.plane(spec.offset) !== spec.plane) {
    misses.push(spec.offset ? `on a plane at ${{ XY: "Z", XZ: "Y", YZ: "X" }[spec.plane]} = ${spec.offset} mm` : `on the ${spec.plane} plane`);
  }
  const count = (key) => {
    if (spec[key] && !countOk(spec[key], f[key])) misses.push(`${countPhrase(spec[key], key)} (found ${f[key]})`);
  };
  ["lines", "circles", "arcs", "dimensions"].forEach(count);
  // All the lines are there and still no closed shape: some don't meet. More sizes wouldn't mend that, so it goes first.
  const short = f.profiles < (spec.profiles?.equals ?? spec.profiles?.min ?? 0);
  if (short && countOk(spec.lines, f.lines) && countOk(spec.arcs, f.arcs) && f.openCorner !== null) {
    misses.push(`The corners don't meet: two ends are ${about(Math.max(f.openCorner, 0.01))} mm apart. Drag one end onto the other.`);
  }
  // sizes: a dimension for each of these values. Counting dimensions alone would pass a typing
  // slip, and leave the learner stuck in a later step that measures the solid.
  const values = [...f.values];
  const absent = [];
  for (const want of spec.sizes ?? []) {
    const i = values.findIndex((v) => Math.abs(Math.abs(v) - want) <= 0.01);
    if (i >= 0) values.splice(i, 1);
    else absent.push(want);
  }
  // Of the dimensions that fit none of them, the nearest is most likely the slip; another may be right as it is, like
  // the radius of a rounded corner.
  for (const want of absent) {
    const near = values.reduce((best, v, i) => (best < 0 || Math.abs(Math.abs(v) - want) < Math.abs(Math.abs(values[best]) - want) ? i : best), -1);
    misses.push(near < 0 ? `a dimension of ${want} mm` : `a dimension of ${want} mm (found ${values.splice(near, 1)[0]} mm)`);
  }
  // expressions: a dimension set to each of these names, not to the number it happens to have now.
  const typed = [...f.expressions];
  for (const want of spec.expressions ?? []) {
    const i = typed.indexOf(want);
    if (i >= 0) typed.splice(i, 1);
    else misses.push(`a dimension set to ${want}`);
  }
  // angles: an angle dimension of each of these, in degrees.
  const turns = [...f.angles];
  for (const want of spec.angles ?? []) {
    const i = turns.findIndex((v) => Math.abs(v - want) <= 0.01);
    if (i >= 0) turns.splice(i, 1);
    else misses.push(`an angle dimension of ${want}°`);
  }
  // points: the drawing has an end or a center at each place the task names. Named twice, two of them meet there.
  // 0.25 unless told: the app's snap to a right angle with an earlier line wins over its 1 mm grid, and stops a little off.
  const free = [...f.points];
  const roomy = spec.points_tolerance ?? 0.25;
  for (const [x, y] of spec.points ?? []) {
    const i = free.findIndex((p) => Math.abs(p[0] - x) <= roomy && Math.abs(p[1] - y) <= roomy);
    if (i >= 0) free.splice(i, 1);
    else misses.push(spec.points.filter((p) => p[0] === x && p[1] === y).length > 1 ? `two ends that meet at (${x}, ${y})` : `a point at (${x}, ${y})`);
  }
  // center: a circle around this place.
  if (spec.center && !f.centers.some((p) => spec.center.at.every((w, i) => w === null || Math.abs(p[i] - w) <= (spec.center.tolerance ?? 0.05)))) misses.push(spec.center.say);
  // loose_ends: ends of curves that no other end meets. A path in one piece has two.
  if (spec.loose_ends && !countOk(spec.loose_ends, f["loose ends"])) misses.push(`${countPhrase(spec.loose_ends, "loose ends")} (found ${f["loose ends"]})`);
  // size_on: the size stands on this line, not on another that could have it as well.
  if (spec.size_on && !f.sizeOn(spec.size_on)) misses.push(spec.size_on.say);
  // circle: inside another shape or apart from it, touching it in neither case. A shape that has the circle
  // for a hole holds it; one bounded by the circle and something else is cut by it.
  if (spec.circle && (spec.circle === "inside" ? f.circleCuts || !f.circleHeld : !f.circleApart || f.circleHeld)) {
    misses.push(spec.circle === "inside" ? "a circle inside the other shape, clear of its sides" : "a circle beside the other shape, not on it or in it");
  }
  // texts: each of these words, this tall.
  for (const [text, height] of Object.entries(spec.texts ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const found = f.texts.filter((t) => t.text === text);
    if (!found.length) misses.push(`the text ${text}`);
    else if (!found.some((t) => Math.abs(t.height - height) <= 0.01)) misses.push(`${text} ${height} mm high (found ${found[0].height} mm)`);
  }
  // radii: a circle or an arc for each of these.
  const radii = [...f.radii];
  for (const want of spec.radii ?? []) {
    const i = radii.findIndex((v) => Math.abs(v - want) <= 0.01);
    if (i >= 0) radii.splice(i, 1);
    else misses.push(`a circle or arc with a radius of ${want} mm`);
  }
  // After the sizes: a size typed wrong often makes a circle cut a side, and the size is what to say then.
  count("profiles");
  // constraints: how many of each kind, by the type sketch.inspect gives ("equal", "tangent"…).
  for (const [kind, want] of Object.entries(spec.constraints ?? {})) {
    const n = f.constraintTypes.filter((t) => t === kind).length;
    if (!countOk(want, n)) {
      const shown = want.equals ?? want.max ?? want.min;
      misses.push(`${describeCount(want)} ${kind.replaceAll("_", " ")} constraint${shown === 1 ? "" : "s"}`);
    }
  }
  if (spec.dof && !countOk(spec.dof, f.dof)) {
    misses.push(`${countPhrase(spec.dof, "degrees of freedom")} left (now ${f.dof})`);
  }
  if (spec.fully_constrained !== undefined && f.fully_constrained !== spec.fully_constrained) {
    misses.push(spec.fully_constrained ? "fully defined" : "not fully defined");
  }
  // outline: where the drawn lines reach, in the sketch. For a shape in the wrong place, or turned the wrong
  // way, that a later step can't build on. The lesson says what to do about it.
  // arcs: where arcs end counts as well, and with "whole" how far they bulge.
  if (spec.outline) {
    const ends = f.ends(spec.outline.arcs);
    const [xs, ys] = [0, 1].map((i) => ends.map((p) => p[i]));
    const at = { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) };
    Object.assign(at, { width: at.right - at.left, height: at.top - at.bottom });
    const ok = Object.entries(at).every(([key, v]) => v >= (spec.outline[key]?.min ?? -Infinity) - 0.01 && v <= (spec.outline[key]?.max ?? Infinity) + 0.01);
    if (!ends.length || !ok) misses.push(spec.outline.say);
  }
  return misses;
}

/**
 * @param check   the step's check object
 * @param snap    { inspect, sketches: [sketch.inspect replies], camera|null, parameters?, config?, components?, joints? }
 * @param base    snapshot taken when the step began (for camera_moved)
 * @returns { ok: boolean|null, missing: string[] }  ok null: cannot be judged here (no camera headless)
 */
export function evaluate(check, snap, base) {
  if (check.all) {
    const parts = check.all.map((c) => evaluate(c, snap, base));
    if (parts.some((p) => p.ok === false)) {
      return { ok: false, missing: parts.flatMap((p) => (p.ok === false ? p.missing : [])) };
    }
    return { ok: parts.some((p) => p.ok === null) ? null : true, missing: [] };
  }
  if (check.any) {
    const parts = check.any.map((c) => evaluate(c, snap, base));
    if (parts.some((p) => p.ok === true)) return { ok: true, missing: [] };
    if (parts.some((p) => p.ok === null)) return { ok: null, missing: [] };
    // Choices that say the same say it once.
    const choices = [...new Set(parts.map((p) => p.missing.join(", ")))];
    return { ok: false, missing: [choices.length === 1 ? choices[0] : `one of: ${choices.join(" | ")}`] };
  }

  switch (check.kind) {
    case "camera_view": {
      if (!snap.camera) return { ok: null, missing: [] };
      const tol = (check.tolerance_deg ?? 8) * DEG;
      const off = angleBetween(snap.camera, VIEW_ANGLES[check.view]);
      const whence = check.view === "iso" ? "at an angle from above" : `from the ${check.view}`;
      if (off > 155 * DEG) return { ok: false, missing: ["That was the opposite side. Press the house in the bottom bar, then try again."] };
      return off <= tol ? { ok: true, missing: [] } : { ok: false, missing: [`You don't look at it ${whence} yet.`] };
    }
    case "camera_moved": {
      if (!snap.camera || !base?.camera) return { ok: null, missing: [] };
      // Spinning around the vertical axis while looking straight down leaves the view
      // direction unchanged but turns the model on screen, so yaw and pitch count too.
      const wrap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const turned = Math.max(
        angleBetween(snap.camera, base.camera),
        wrap(snap.camera.yaw - base.camera.yaw),
        Math.abs(snap.camera.pitch - base.camera.pitch),
      ) / DEG;
      // The same words as the plugin's checker (camera_moved in checks.rs).
      const missing = [];
      if (check.min_deg !== undefined) {
        if (turned >= check.min_deg) return { ok: true, missing: [] };
        missing.push("The view has hardly turned yet.");
      }
      const farther = snap.camera.distance / base.camera.distance;
      if (check.zoom_ratio !== undefined) {
        const [zoomed, wrong] = check.zoom === "in" ? [1 / farther, farther] : check.zoom === "out" ? [farther, 1 / farther] : [Math.max(farther, 1 / farther), 0];
        if (zoomed >= check.zoom_ratio) return { ok: true, missing: [] };
        missing.push(wrong > 1.1 ? `That was the other way. ${check.zoom === "in" ? "Zoom in until it looks bigger" : "Zoom out until it looks smaller"}.` : "The size on the screen has hardly changed yet.");
      }
      if (check.pan !== undefined) {
        const [a, b] = [base.camera.target ?? [0, 0, 0], snap.camera.target ?? [0, 0, 0]];
        // Turning and zooming can move the target too.
        if (turned < 3 && Math.hypot(...a.map((v, i) => b[i] - v)) >= check.pan * base.camera.distance) return { ok: true, missing: [] };
        missing.push("The view has hardly slid yet.");
      }
      return { ok: false, missing };
    }
    case "sketch_moved": {
      const ends = (s) => (s?.sketches ?? []).filter((k) => k.id === s.inspect?.active_sketch).flatMap((k) => k.curves ?? []).flatMap((c) => [c.start_at, c.end_at, c.center_at]).filter(Array.isArray);
      if (!base) return { ok: null, missing: [] };
      const [then, now] = [ends(base), ends(snap)];
      const moved = now.length > 0 && then.length === now.length && then.some((a, i) => Math.max(Math.abs(a[0] - now[i][0]), Math.abs(a[1] - now[i][1])) >= 1);
      return moved ? { ok: true, missing: [] } : { ok: false, missing: ["Nothing in the sketch has moved yet."] };
    }
    case "saved":
      // A design without a file can also be one in a browser, which keeps no path.
      return { ok: typeof snap.inspect?.path === "string" || snap.inspect?.saved === true ? true : null, missing: [] };
    case "sketch_open": {
      const open = snap.inspect.active_sketch != null;
      return open === check.open
        ? { ok: true, missing: [] }
        : { ok: false, missing: [check.open ? "a sketch open for editing" : "the sketch finished"] };
    }
    case "sketch": {
      let pool = snap.sketches;
      if (check.active) {
        const active = snap.inspect.active_sketch;
        pool = pool.filter((s) => active != null && s.id === active);
        if (pool.length === 0) return { ok: false, missing: ["a sketch open for editing"] };
      }
      // The sketch made last: an earlier one that happens to fit says nothing about this step.
      if (check.newest) pool = pool.slice(-1);
      if (pool.length === 0) return { ok: false, missing: ["a sketch"] };
      let best = null;
      for (const sk of pool) {
        const misses = sketchMatches(check, sketchFacts(sk));
        if (check.touches_part && !touchesPart(sk, snap.inspect.bodies ?? [])) misses.push("drawn right against the part");
        if (misses.length === 0) return { ok: true, missing: [] };
        if (!best || misses.length < best.length) best = misses;
      }
      return { ok: false, missing: best };
    }
    case "feature": {
      const feats = (snap.inspect.timeline ?? []).filter((f) => f.type === check.type);
      const misses = [];
      if (!countOk(check.count ?? { min: 1 }, feats.length)) {
        const noun = nounOf(check.type);
        const spec = check.count ?? { min: 1 };
        const n = spec.equals ?? spec.max ?? spec.min;
        misses.push(`${describeCount(spec)} ${noun}${n === 1 ? "" : noun.endsWith("ch") ? "es" : "s"} (found ${feats.length})`);
      }
      if (check.healthy && feats.some((f) => f.error)) misses.push(`no ${nounOf(check.type)} with an error`);
      if (check.rolled_back !== undefined && feats.some((f) => f.rolled_back) !== check.rolled_back) {
        const noun = nounOf(check.type);
        misses.push(check.rolled_back ? `the History marker moved before the ${noun}` : `the History marker moved past the ${noun}`);
      }
      // Suppressed: kept in the timeline but not built (a configuration row can suppress it).
      if (check.suppressed !== undefined && feats.length && feats.some((f) => !!f.suppressed !== check.suppressed)) {
        const noun = nounOf(check.type);
        misses.push(check.suppressed ? `the ${noun} suppressed` : `the ${noun} not suppressed`);
      }
      // inputs: what the newest one's dialog says, by its labels. For what no body shows, such as a plane's height.
      if ((check.inputs || check.from || check.about || check.sits || check.chosen) && feats.length) {
        const made = (snap.definitions ?? []).find((d) => d.id === feats.at(-1).id);
        if (!made) return misses.length ? { ok: false, missing: misses } : { ok: null, missing: [] };
        // from, about: the origin plane a construction plane was made from, and the axis it was turned about.
        const plane = made.definition?.plane ?? {};
        if (check.from && plane.base?.name !== check.from) misses.push(`a construction plane made from ${check.from}`);
        if (check.about && !(Math.abs(Math.abs(plane.axis_dir?.["XYZ".indexOf(check.about)] ?? 0) - 1) < 1e-6)) misses.push(`a construction plane turned about ${check.about}`);
        // sits: where its own points are and which way its directions go, by their names in its definition.
        if (check.sits) {
          const own = (key, of) => (Array.isArray(made.definition?.[key]) && made.definition[key].length === 3 ? of(made.definition[key]) : false);
          const { at = {}, toward = {}, tolerance = 0.1 } = check.sits;
          const near = (p, want) => Array.isArray(p) && p.length === 3 && want.every((w, i) => w === null || (typeof p[i] === "number" && Math.abs(p[i] - w) <= tolerance));
          // A list, such as the edges picked for a Fillet: each place has a pick, and no pick is anywhere else.
          const there = Object.entries(at).every(([key, want]) => {
            const now = made.definition?.[key];
            if (!Array.isArray(want[0])) return near(now, want);
            return Array.isArray(now) && want.every((w) => now.some((p) => near(p, w))) && now.every((p) => want.some((w) => near(p, w)));
          });
          // Within about 10 degrees.
          const along = Object.entries(toward).every(([key, want]) => own(key, (d) => d.reduce((s, v, i) => s + v * want[i], 0) >= 0.985 * Math.hypot(...d) * Math.hypot(...want) && Math.hypot(...d) > 0));
          if (!there || !along) misses.push(check.sits.say);
        }
        // chosen: what was picked in its dialog that is no number, by the names in its definition.
        if (check.chosen && !(made.definition && Object.entries(check.chosen.values).every(([key, want]) => holds(made.definition[key], want)))) misses.push(check.chosen.say);
        for (const [label, want] of Object.entries(check.inputs ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
          const text = fieldText(made, label);
          const now = text === null ? "" : ` (found ${text})`;
          // A text: that and nothing else, spaces aside. uses: a formula with that name in it. For a size that has to
          // follow a parameter, where the number it has now would do for the body.
          if (typeof want === "string") {
            const bare = (t) => t.replace(/\s+/g, "");
            if (text === null || bare(text) !== bare(want)) misses.push(`${want} typed for ${label} in the ${nounOf(check.type)}${now}`);
          } else if (typeof want === "object") {
            if (text === null || !usesName(text, want.uses)) misses.push(`the name ${want.uses} for ${label} in the ${nounOf(check.type)}${now}`);
          } else {
            const got = typedNumber(text);
            if (text === null) misses.push(`${label} ${want} in the ${nounOf(check.type)}`);
            else if (got !== null && Math.abs(got - want) > 1e-6) misses.push(`${label} ${want} in the ${nounOf(check.type)}${now}`);
          }
        }
      }
      return { ok: misses.length === 0, missing: misses };
    }
    case "bodies": {
      const bodies = snap.inspect.bodies ?? [];
      const misses = [];
      if (check.count && !countOk(check.count, bodies.length)) {
        misses.push(`${countPhrase(check.count, "bodies")} (found ${bodies.length})`);
      }
      // body: sizes and places are asked of this one, by its name or its place in the list. Without it, of all.
      const one = check.body === undefined ? null : (typeof check.body === "number" ? bodies[check.body - 1] : bodies.find((b) => b.name === check.body)) ?? null;
      const which = typeof check.body === "number" ? `body ${check.body}` : check.body;
      const asked = check.body === undefined ? bodies : one ? [one] : [];
      if (check.body !== undefined && !one) {
        misses.push(typeof check.body === "number" ? `${countPhrase({ min: check.body }, "bodies")} (found ${bodies.length})` : `a body named ${check.body}`);
        return { ok: false, missing: misses };
      }
      const total = (list) => list.reduce((s, b) => s + (b.volume_mm3 ?? 0), 0);
      const vol = total(bodies);
      // An open surface has no volume, and counts as none. A body SolidCraft couldn't measure has one we don't know.
      const unmeasured = (list) => list.some((b) => b.error != null);
      const started = base?.inspect.bodies ?? [];
      const before = base && !unmeasured(started) ? total(started) : null;
      if (check.volume_change) {
        if (before === null) return { ok: null, missing: [] };
        const grew = vol > before + 1e-6;
        const shrank = vol < before - 1e-6;
        if (check.volume_change === "more" && !grew) misses.push("material added to the part");
        if (check.volume_change === "less" && !shrank) misses.push("material cut away from the part");
      }
      // volume_by: how much the step added, or took away with a minus: one edge of two, or a like edge elsewhere, is
      // another amount. Without any change that way, that is what to say.
      if (check.volume_by) {
        if (before === null || unmeasured(bodies)) return misses.length ? { ok: false, missing: misses } : { ok: null, missing: [] };
        const { value, tolerance } = check.volume_by;
        const by = vol - before;
        if (Math.abs(by - value) > tolerance) {
          const none = value > 0 ? "material added to the part" : "material cut away from the part";
          if (by * value > 0 && Math.abs(by) > 1e-6) misses.push(`${Math.abs(value)} mm³ ${value > 0 ? "more" : "less"} material (found ${Math.abs(by).toFixed(1)})`);
          else if (!misses.includes(none)) misses.push(none);
        }
      }
      if (check.thick !== undefined && asked[0]?.bbox) {
        const now = asked[0].bbox.max[2] - asked[0].bbox.min[2];
        if (Math.abs(now - check.thick) > 0.01) misses.push(`${check.thick} mm thick (found ${Math.round(now * 1000) / 1000} mm)`);
      }
      if (check.volume_mm3) {
        const now = total(asked);
        if (Math.abs(now - check.volume_mm3.value) > check.volume_mm3.tolerance) {
          misses.push(`a total volume of ${check.volume_mm3.value} mm³${one ? ` for ${which}` : ""} (found ${now.toFixed(1)})`);
        }
      }
      // Where bodies sit: each box needs a body whose bounding box matches it.
      const tol = check.tolerance ?? 0.1;
      const near = (got, w) => w.length === 3 && w.every((v, i) => typeof got?.[i] === "number" && Math.abs(got[i] - v) <= tol);
      const fits = (want, b) => near(b.bbox?.min, want.min) && near(b.bbox?.max, want.max);
      for (const want of check.boxes ?? []) {
        if (!asked.some((b) => fits(want, b))) misses.push(want.say ?? sideOff(want, check.boxes, asked, fits));
      }
      // Which of several like places was changed: each moves the part's balance point its own way. With
      // the wrong amount of material that point is off as well, and the amount is what to say then.
      if (check.center_of_mass && misses.length === 0) {
        const at = asked[0]?.center_of_mass;
        const { at: want, tolerance = 0.01, say = "the same change in the place the task names" } = check.center_of_mass;
        if (!want.every((w, i) => w === null || typeof at?.[i] === "number" && Math.abs(at[i] - w) <= tolerance)) misses.push(say);
      }
      return { ok: misses.length === 0, missing: misses };
    }
    case "materials": {
      // Every body's material and mass, from assembly.mass_properties (a body with none reads "Default").
      const all = (snap.mass?.occurrences ?? []).flatMap((o) => o.bodies ?? []);
      const tol = check.tolerance ?? 0.01;
      const misses = [];
      // By name, so both checkers list what is missing in the same order.
      for (const [name, want] of Object.entries(check.bodies ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        const body = all.find((b) => b.name === name);
        if (!body) {
          misses.push(`a body named ${name}`);
          continue;
        }
        if (want.material !== undefined && body.material !== want.material) {
          misses.push(`${name} made of ${want.material} (now ${body.material ?? "none"})`);
        }
        if (want.mass_g !== undefined) {
          const now = typeof body.mass_kg === "number" ? body.mass_kg * 1000 : null;
          if (!(now !== null && Math.abs(now - want.mass_g) <= tol)) {
            const shown = now === null ? "unknown" : String(Math.round(now * 1000) / 1000);
            misses.push(`${name} at ${want.mass_g} g (now ${shown})`);
          }
        }
      }
      return { ok: misses.length === 0, missing: misses };
    }
    case "interference": {
      const report = snap.interference;
      if (!Array.isArray(report?.interferences) || !Array.isArray(report?.unchecked) || report.unchecked.length || report.truncated === true || report.budget_exceeded === true) {
        return { ok: false, missing: ["a complete interference check"] };
      }
      const found = report.interferences;
      if (countOk(check.count, found.length)) return { ok: true, missing: [] };
      const now = found.length ? `: ${found.map((p) => `${p.a} and ${p.b}`).join(", ")}` : "";
      return { ok: false, missing: [`${countPhrase(check.count, "overlapping pairs")} (found ${found.length}${now})`] };
    }
    case "sheet_rule": {
      if (!snap.sheet_rules) return { ok: null, missing: [] };
      const rule = (snap.sheet_rules.rules ?? []).find((r) => r.rule?.name === check.name);
      if (!rule) return { ok: false, missing: [`a sheet rule named ${check.name}`] };
      const missing = [];
      for (const [key, said] of [["thickness", "Thickness"], ["bend_radius", "Bend Radius"], ["k_factor", "K Factor"]]) {
        const want = check[key];
        const got = rule.values?.[key];
        if (want !== undefined && !(Math.abs(got - want) <= 1e-6)) missing.push(`${said} ${want} in ${check.name} (now ${got})`);
      }
      return { ok: missing.length === 0, missing };
    }
    case "exploded_view": {
      const view = snap.explode?.views?.find((v) => v.name === check.name);
      if (!view) return { ok: false, missing: ["a saved exploded view"] };
      const missing = [];
      if (check.shown !== undefined && (snap.explode.shown === view.id) !== check.shown) missing.push("exploded view visibility");
      if (check.moves) {
        const expected = Object.entries(check.moves);
        const components = snap.components?.components ?? [];
        if ((view.moves ?? []).length !== expected.length || expected.some(([name, translation]) => {
          const id = components.find((c) => c.name === name)?.occurrences?.[0]?.id;
          const actual = (view.moves ?? []).find((m) => m[0] === id)?.[1];
          return !actual || translation.some((n, j) => Math.abs(n - actual[j]) > (check.tolerance ?? 0.1));
        })) missing.push(check.say ?? "exploded component moves");
      }
      if (check.translations) {
        const remaining = (view.moves ?? []).map((m) => m[1]);
        let good = remaining.length === check.translations.length;
        for (const wanted of check.translations) {
          const i = remaining.findIndex((v) => v.length === 3 && v.every((n, j) => Math.abs(n - wanted[j]) <= (check.tolerance ?? 0.1)));
          if (i < 0) good = false;
          else remaining.splice(i, 1);
        }
        // The lesson's own words once, also when both are off.
        const said = check.say ?? "exploded view translations";
        if (!good && !missing.includes(said)) missing.push(said);
      }
      return { ok: missing.length === 0, missing };
    }
    case "drawing": {
      // The open drawing, from drawing.inspect: its views by kind, its dimensions and its title block.
      const sheets = snap.drawing?.sheets;
      if (!sheets) return { ok: false, missing: ["an open drawing"] };
      const views = sheets.flatMap((s) => s.views ?? []);
      const byName = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);
      const misses = [];
      for (const [kind, spec] of Object.entries(check.views ?? {}).sort(byName)) {
        const n = views.filter((v) => v.kind === kind).length;
        if (!countOk(spec, n)) {
          const shown = spec.equals ?? spec.max ?? spec.min;
          misses.push(`${describeCount(spec)} ${kind} view${shown === 1 ? "" : "s"} (found ${n})`);
        }
      }
      if (check.broken_views) {
        const n = views.filter((v) => v.breaks?.breaks?.length > 0).length;
        if (!countOk(check.broken_views, n)) misses.push(`${countPhrase(check.broken_views, "broken views")} (found ${n})`);
      }
      if (check.dimensions) {
        const n = views.reduce((t, v) => t + (v.dimensions?.length ?? 0), 0);
        if (!countOk(check.dimensions, n)) misses.push(`${countPhrase(check.dimensions, "dimensions")} (found ${n})`);
      }
      for (const [key, n, label] of [
        ["parts_list_rows", (snap.drawing.parts_lists ?? []).reduce((t, l) => t + (l.ballooned?.length ?? 0), 0), "parts list rows"],
        ["balloons", views.reduce((t, v) => t + (v.balloons?.length ?? 0), 0), "balloons"],
      ]) {
        if (check[key] && !countOk(check[key], n)) misses.push(`${countPhrase(check[key], label)} (found ${n})`);
      }
      // Whether something asked for couldn't be read: then nothing missing is no pass yet.
      let unread = false;
      if (check.balloons_on || check.balloon_rows) {
        const lists = (snap.drawing.parts_lists ?? []).map((l) => l.ballooned);
        const read = lists.filter(Array.isArray);
        const pointing = (from, items) => Math.max(0, ...from.map((rows) => rows.reduce((t, r) => t + (items.includes(String(r.item)) ? r.balloons ?? 0 : 0), 0)));
        if (!lists.length) misses.push("a parts list");
        else if (!read.length) unread = true;
        else {
          for (const [item, spec] of Object.entries(check.balloon_rows ?? {}).sort(byName)) {
            const n = pointing(read, [item]);
            if (!countOk(spec, n)) misses.push(balloonMiss(`row ${item} of the parts list`, spec, n));
          }
          // The bill of materials numbers its rows as a parts list does. A list with other numbers says nothing here.
          const bom = snap.drawing.bom;
          const numbers = (rows) => JSON.stringify(rows.map((r) => String(r.item)).sort());
          const same = bom ? read.filter((rows) => numbers(rows) === numbers(bom)) : [];
          if (check.balloons_on && !same.length) unread = true;
          for (const [name, spec] of Object.entries(same.length ? check.balloons_on ?? {} : {}).sort(byName)) {
            const items = bom.filter((r) => String(r.definition ?? "").split("; ").includes(name)).map((r) => String(r.item));
            const n = pointing(same, items);
            if (!items.length) misses.push(`${name} in the parts list`);
            else if (!countOk(spec, n)) misses.push(balloonMiss(name, spec, n));
          }
        }
      }
      for (const [label, spec] of Object.entries(check.dimensions_in ?? {}).sort(byName)) {
        const there = views.filter((v) => v.label === label);
        const n = differentSizes(shownSizes(there));
        if (sizesUnread(there)) unread = true;
        else if (!countOk(spec, n)) misses.push(`in the view ${label}, ${describeCount(spec)} different size${(spec.equals ?? spec.max ?? spec.min) === 1 ? "" : "s"} (found ${n})`);
      }
      if (check.sizes) {
        const without = sizesWithout(check.sizes, shownSizes(views));
        if (without.length && sizesUnread(views)) unread = true;
        else misses.push(...without.map(sizeMiss));
      }
      for (const [key, kind] of [["sections", "section"], ["details", "detail"]]) {
        for (const want of check[key] ?? []) {
          const made = views.filter((v) => v.kind === kind);
          const told = made
            .map((v) => [v, views.find((p) => p.id === v.parent)])
            .filter(([, parent]) => parent?.label === want.of)
            .map(([v, parent]) => viewMiss(want, v, parent));
          if (told.includes("")) continue;
          if (told.includes(null)) unread = true;
          else misses.push((made.length ? want.say : undefined) ?? told[0] ?? `a ${kind} view made from the view ${want.of}`);
        }
      }
      const cells = sheets[0]?.title_block_cells ?? [];
      for (const [name, want] of Object.entries(check.title_block ?? {}).sort(byName)) {
        const now = cells.find((c) => c.name === name)?.text ?? "";
        if (now !== want) misses.push(`${name.replaceAll("_", " ")} "${want}" in the title block (now "${now}")`);
      }
      return { ok: misses.length ? false : unread ? null : true, missing: misses };
    }
    case "holes": {
      const found = snap.holes?.holes ?? [];
      const tol = check.tolerance ?? 0.1;
      const within = (a, b, t) => typeof a === "number" && Math.abs(a - b) <= t;
      const near = (a, b) => within(a, b, tol);
      // The tolerance is for where a hole sits. Its size is typed, so that has to be right.
      const same = (a, b) => within(a, b, Math.min(tol, 0.1));
      const misses = [];
      for (const want of check.holes ?? []) {
        const at = want.center ?? [];
        const cb = want.counterbore;
        const cs = want.countersink;
        const sits = (center) => at.every((v, i) => near(center?.[i], v));
        // Without a recess both ends of a through hole are alike, and it may be drilled from either.
        const farEnd = (h) => !cb && !cs && h.through === true && typeof h.depth === "number" && h.center?.map((v, i) => v + h.axis?.[i] * h.depth);
        const hit = found.some(
          (h) =>
            (sits(h.center) || sits(farEnd(h) || [])) &&
            same(h.diameter, want.diameter) &&
            (!cs || (same(h.countersink?.diameter, cs.diameter) && same(h.countersink?.angle_deg, cs.angle_deg))) &&
            (!cb || (same(h.counterbore?.diameter, cb.diameter) && same(h.counterbore?.depth, cb.depth))) &&
            (want.thread == null || h.thread?.designation === want.thread),
        );
        if (!hit) {
          const recess = cb ? ` with an ${cb.diameter} mm counterbore ${cb.depth} mm deep` : "";
          const what = want.thread ? `an ${want.thread} tapped hole (${want.diameter} mm drill)` : `a ${want.diameter} mm hole`;
          misses.push(want.say ?? `${what}${recess} at (${at.join(", ")})`);
        }
      }
      return { ok: misses.length === 0, missing: misses };
    }
    case "parameters": {
      const list = snap.parameters?.parameters ?? [];
      const misses = [];
      // By name, so both checkers list what is missing in the same order.
      for (const [name, want] of Object.entries(check.values ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        const p = list.find((x) => x.name === name);
        if (!p) misses.push(`a parameter named ${name}`);
        else if (!(Math.abs(p.value - want) <= 1e-6)) misses.push(`${name} = ${want} (now ${p.value})`);
      }
      // units: 60 in mm is no angle, though the number is right.
      for (const [name, want] of Object.entries(check.units ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        const p = list.find((x) => x.name === name);
        if (p) {
          if (p.unit !== want) misses.push(`${name} in ${want} (now ${p.unit || "no unit"})`);
        } else if (check.values?.[name] === undefined) misses.push(`a parameter named ${name}`);
      }
      const rows = (snap.config?.rows ?? []).map((r) => r.name);
      for (const name of check.config_rows ?? []) {
        if (!rows.includes(name)) misses.push(`a configuration row named ${name}`);
      }
      // config_values: what each row sets, by parameter name.
      const byName = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);
      for (const [name, cells] of Object.entries(check.config_values ?? {}).sort(byName)) {
        const row = (snap.config?.rows ?? []).find((r) => r.name === name);
        for (const [param, want] of Object.entries(row ? cells : {}).sort(byName)) {
          const cell = row.values?.[`param:${param}`];
          const got = typedNumber(cell);
          if (cell === undefined) misses.push(`a ${param} column`);
          else if (got !== null && Math.abs(got - want) > 1e-6) misses.push(`${param} = ${want} in ${name} (now ${cell})`);
        }
      }
      if (check.active_config !== undefined && snap.config?.active !== check.active_config) {
        misses.push(`configuration ${check.active_config} active (now ${snap.config?.active ?? "none"})`);
      }
      return { ok: misses.length === 0, missing: misses };
    }
    case "assembly": {
      const comps = snap.components?.components ?? [];
      const placed = comps.flatMap((c) => c.children ?? []);
      const misses = [];
      for (const [name, want] of Object.entries(check.components ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        const comp = comps.find((c) => c.name === name);
        if (!comp) {
          misses.push(`a component named ${name}`);
          continue;
        }
        const uses = placed.filter((o) => o.component === comp.id);
        if (want.grounded !== undefined && !uses.some((o) => !!o.grounded === want.grounded)) {
          misses.push(want.say ?? (want.grounded ? `Ground for ${name}, so that it keeps its place` : `${name} without Ground, so that it can move`));
        }
      }
      const joints = snap.joints?.joints ?? [];
      for (const want of check.joints ?? []) {
        const named = want.name ? joints.filter((j) => j.name === want.name) : joints;
        const label = want.name ?? `a ${want.type} joint`;
        if (want.name && named.length === 0) {
          misses.push(`a joint named ${want.name}`);
          continue;
        }
        const typed = named.filter((j) => j.type === want.type && !j.suppressed);
        if (typed.length === 0) {
          misses.push(want.name ? `${want.name} as a ${want.type} joint` : label);
          continue;
        }
        // One and the same joint has to have all of it, so each rule leaves fewer to choose from.
        let left = typed;
        let wrong = null;
        for (const [message, test] of jointRules(want, comps, label)) {
          left = left.filter(test);
          if (left.length === 0) {
            wrong = want.say ?? message;
            break;
          }
        }
        if (wrong) {
          misses.push(wrong);
          continue;
        }
        if (want.angle !== undefined) {
          const angle = (j) => (j.values ?? []).find((v) => v.name === "angle")?.value;
          if (!left.some((j) => Math.abs(angle(j) - want.angle) <= 0.01)) {
            misses.push(`${label} at ${want.angle}° (now ${angle(left[0]) ?? "unknown"})`);
          }
        }
      }
      for (const want of check.links ?? []) {
        const [one, other] = want.joints;
        const named = (id) => joints.find((j) => j.id === id)?.name;
        // Which joint drives makes no difference to how they move, only to how the link is written.
        const links = (snap.joints?.links ?? []).flatMap((l) => {
          const [a, b] = [named(l.a), named(l.b)];
          if (a === one && b === other) return [{ ratio: l.ratio ?? 0, error: l.error }];
          return a === other && b === one ? [{ ratio: l.ratio ? 1 / l.ratio : 0, error: l.error }] : [];
        });
        // The ratio of one with an error can't be worked out now.
        const ratios = links.filter((l) => !l.error).map((l) => l.ratio);
        if (!links.length) misses.push(`${one} linked with ${other}`);
        else if (!ratios.length) misses.push(`${one} linked with ${other} without an error`);
        else if (want.ratio !== undefined && !ratios.some((r) => Math.abs(r - want.ratio) <= 0.001)) {
          misses.push(want.say ?? `${other} turning ${Math.abs(want.ratio)} times as far as ${one}, ${want.ratio < 0 ? "the other way" : "the same way"}`);
        }
      }
      return { ok: misses.length === 0, missing: misses };
    }
    default:
      throw new Error(`unknown check kind ${check.kind}`);
  }
}
