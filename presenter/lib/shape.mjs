// Whether a part has the shape that was asked for, however it was made and wherever it lies.
// Same model as plugin/learn-src/src/shape.rs; both run the cases in test/shape-cases.json.
//
// A shape is {bodies: [{box, volume, center, holes}]}, in mm, with every place counted from the middle of
// the body's own bounding box. So it doesn't matter where a body lies. Which way it is turned doesn't matter either:
// a found body is tried in all 24 quarter turns. The 24 mirrored ones come after that, only to tell a mirror
// image from a part with something in the wrong place. A part with a plane of symmetry is its own mirror
// image, so it already fits in one of the plain turns.

const SIZE = 0.05;
const PLACE = 0.1;

/** How far a volume may be off: a twentieth of a percent, unless the shape says otherwise. */
export const volumeTolerance = (volume) => Math.max(0.01, volume * 0.0005);

const mid = (box) => [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2);
const minus = (a, b) => a.map((v, i) => v - b[i]);

/** One hole from `inspect.holes`, as a shape keeps it. */
function holeOf(h, middle) {
  const at = minus(h.center, middle);
  const hole = { diameter: h.diameter, at, axis: h.axis, through: h.through === true };
  if (typeof h.depth === "number") hole.depth = h.depth;
  if (h.counterbore) hole.counterbore = { diameter: h.counterbore.diameter, depth: h.counterbore.depth };
  if (h.countersink) hole.countersink = { diameter: h.countersink.diameter, angle_deg: h.countersink.angle_deg };
  if (h.thread?.designation) hole.thread = h.thread.designation;
  // A plain hole right through has no top: it may be listed from either end, so its middle counts.
  if (hasNoTop(hole) && typeof h.depth === "number") hole.at = at.map((v, i) => v + (h.axis[i] * h.depth) / 2);
  return hole;
}

/** The shape of a design, from its `document.inspect` (measured) and `inspect.holes`. A skin is no part yet: only closed bodies count. */
export function shapeOf(inspect, holes) {
  return {
    bodies: (inspect?.bodies ?? []).filter((b) => b.closed !== false).map((b) => {
      const middle = mid(b.bbox);
      return {
        box: minus(b.bbox.max, b.bbox.min),
        volume: b.volume_mm3,
        center: minus(b.center_of_mass, middle),
        holes: (holes?.holes ?? []).filter((h) => h.body === b.name).map((h) => holeOf(h, middle)),
      };
    }),
  };
}

const ORDERS = [[0, 1, 2, 1], [1, 2, 0, 1], [2, 0, 1, 1], [0, 2, 1, -1], [2, 1, 0, -1], [1, 0, 2, -1]];

/** All 48 ways to lay one box over another: the 24 turns first, then the 24 that also mirror. */
const TURNS = [1, -1].flatMap((hand) => ORDERS.flatMap(([a, b, c, parity]) =>
  [1, -1].flatMap((x) => [1, -1].map((y) => ({ from: [a, b, c], sign: [x, y, hand * parity * x * y], mirrored: hand < 0 })))));

const turned = ({ from, sign }, v) => from.map((f, i) => sign[i] * v[f]);
const near = (a, b, tolerance) => a.every((v, i) => Math.abs(v - b[i]) <= tolerance);
const sorted = (box) => [...box].sort((a, b) => a - b);
const close = (a, b) => a === undefined || b === undefined ? a === b : Math.abs(a - b) <= SIZE;

const hasNoTop = (h) => h.through && !h.counterbore && !h.countersink;

/**
 * The app doesn't always list the cone or the step of a hole right through: the same screw hole comes with it in one
 * design and without it in another. Then the volume, which is compared before, has to tell.
 */
function sameRecess(a, b) {
  return (a.through && hasNoTop(a) !== hasNoTop(b))
    || (close(a.counterbore?.diameter, b.counterbore?.diameter) && close(a.counterbore?.depth, b.counterbore?.depth)
      && close(a.countersink?.diameter, b.countersink?.diameter) && close(a.countersink?.angle_deg, b.countersink?.angle_deg));
}

/** The same hole, wherever it sits. */
function sameKind(a, b) {
  return close(a.diameter, b.diameter) && a.through === b.through && (a.through || close(a.depth, b.depth))
    && sameRecess(a, b) && (a.thread === undefined || a.thread === b.thread);
}

function samePlace(want, found, turn) {
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  let off = minus(turned(turn, found.at), want.at);
  // With a top on one side only, one place is the top and the other a middle: they lie on one line, then.
  if (hasNoTop(want) !== hasNoTop(found)) {
    const up = dot(off, want.axis);
    off = off.map((v, i) => v - up * want.axis[i]);
  }
  if (!near(off, [0, 0, 0], PLACE)) return false;
  const along = dot(turned(turn, found.axis), want.axis);
  return (hasNoTop(want) || hasNoTop(found) ? Math.abs(along) : along) > 0.999;
}

/** The first wanted hole that has none of its own among the found ones, or undefined when each has. */
function lacking(want, found, same) {
  const left = [...found];
  return want.find((w) => {
    const i = left.findIndex((f) => same(w, f));
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
}

// How near a body came, best last.
const SIZES = 0, MATERIAL = 1, HOLES = 2, PLACES = 3, MIRRORED = 4, RIGHT = 5;

function fit(want, found, tolerance) {
  if (!near(sorted(found.box), sorted(want.box), SIZE)) return { rank: SIZES };
  if (!(Math.abs(found.volume - want.volume) <= (tolerance ?? volumeTolerance(want.volume)))) return { rank: MATERIAL };
  const hole = lacking(want.holes ?? [], found.holes, sameKind);
  if (hole) return { rank: HOLES, hole };
  const fits = TURNS.find((turn) => near(turned(turn, found.box).map(Math.abs), want.box, SIZE)
    && near(turned(turn, found.center), want.center, SIZE)
    && !lacking(want.holes ?? [], found.holes, (w, f) => sameKind(w, f) && samePlace(w, f, turn)));
  return { rank: !fits ? PLACES : fits.mirrored ? MIRRORED : RIGHT };
}

const mm = (v) => String(Math.round(v * 100) / 100);
const measures = (box) => [...sorted(box)].reverse().map(mm).join(" x ");

function sayHole(h) {
  const name = h.thread ? `hole with an ${h.thread.split("x")[0]} thread` : `${mm(h.diameter)} mm hole`;
  if (h.counterbore) return `${name} with a step ${mm(h.counterbore.diameter)} mm across and ${mm(h.counterbore.depth)} mm deep`;
  if (h.countersink) return `${name} with a cone ${mm(h.countersink.diameter)} mm across`;
  return h.through || h.depth === undefined ? name : `${name}, ${mm(h.depth)} mm deep,`;
}

/**
 * What keeps the design from having the wanted shape, as whole sentences, the first thing to put right first.
 * Empty when it has it. `want.volume_tolerance` (mm³) replaces the usual one.
 */
export function shapeMisses(want, found) {
  const wanted = want.bodies;
  if (!found.bodies.length) return ["There is no solid part yet."];
  if (found.bodies.length !== wanted.length) {
    const [n, m] = [found.bodies.length, wanted.length];
    return [`There ${n === 1 ? "is 1 body" : `are ${n} bodies`}, and there should be ${m}.`];
  }
  const left = [...found.bodies];
  const open = wanted.filter((w) => {
    const i = left.findIndex((f) => fit(w, f, want.volume_tolerance).rank === RIGHT);
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
  return open.map((w) => {
    // The body left over that comes nearest is most likely the one they meant.
    let best = 0;
    const fits = left.map((f) => fit(w, f, want.volume_tolerance));
    fits.forEach((f, i) => { if (f.rank > fits[best].rank) best = i; });
    const [body] = left.splice(best, 1);
    const { rank, hole } = fits[best];
    const part = wanted.length > 1 ? "One part" : "The part";
    if (rank === SIZES) return `${part} is ${measures(body.box)} mm on the outside. It should be ${measures(w.box)} mm.`;
    if (rank === MATERIAL) return `The outside of ${wanted.length > 1 ? "one part" : "the part"} is right, but it has too ${body.volume < w.volume ? "little" : "much"} material. Check each size on the list.`;
    if (rank === HOLES) return `A ${sayHole(hole)} is missing, or its size is off.`;
    if (rank === PLACES) return "All the sizes fit, but something sits in another place. Compare yours with the picture.";
    return "This is the mirror image: left and right are swapped. Compare yours with the picture.";
  });
}
