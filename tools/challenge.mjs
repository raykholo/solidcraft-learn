// Writes content/challenges.json: for every lesson that makes a part, what someone needs to make it again without the
// steps ("Now you"): the goal in one sentence, the sizes, the tools in the order the lesson used them, and the shape
// their part is compared with.
//   node tools/challenge.mjs [lesson-id ...]     (SOLIDCRAFT_CLI picks the binary; no id: every lesson)
//   SNAPSHOTS=<folder>   keeps what each design measured there, and reads it from there the next time
//
// Everything comes from the finished design: the lesson's demo is played once, without its drawings, joints and
// materials, which change no shape. So a size that a later step changes is the changed one.
//
// The texts are a start. A person corrects them in challenges.json and names what they wrote in `by_hand`
// (["goal"], ["goal", "sizes"], ["tools"]): this tool leaves those alone from then on, and still renews the shape.
//   todo    what is missing before anyone could make the part. The plugin offers a lesson only when this is empty. Whoever writes
//           the sizes by hand takes the lines they dealt with out of it.
//   notes   what works, but would read better in a person's words.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";
import { shapeOf } from "../presenter/lib/shape.mjs";

const FILE = fileURLToPath(new URL("../content/challenges.json", import.meta.url));

/** Lessons that end with a part, but are about something a part doesn't show. */
export const NOT_ABOUT_A_PART = {
  parameters: "It is about named sizes and saved sets of them. The part is a plain block.",
  "materials-and-mass": "It is about materials. The parts are plain blocks.",
  "first-drawing": "It makes a drawing. The part is only there to be drawn.",
  "assembly-drawing": "It makes a drawing. The parts are only there to be drawn.",
  "detail-break-views": "It makes a drawing. The part is only there to be drawn.",
  "config-suppression": "It is about saved sets of sizes for one part.",
  "exploded-view": "It is about a view. The parts are there from the start.",
};

const checksIn = (check) => (!check ? [] : [check, ...(check.all ?? []), ...(check.any ?? [])].flatMap((c) => (c === check ? (c.kind ? [c] : []) : checksIn(c))));

/** Why a lesson gets no challenge, or null. */
export function leftOut(lesson) {
  if (NOT_ABOUT_A_PART[lesson.id]) return NOT_ABOUT_A_PART[lesson.id];
  const made = lesson.steps.flatMap((s) => checksIn(s.check)).filter((c) => c.kind === "bodies" || (c.kind === "feature" && c.type !== "Sketch"));
  return made.length ? null : "It makes no part.";
}

const NO_SHAPE = /^(drawing|explode|inspect|joint|assembly|material|occurrence)\./;

async function measure(lesson) {
  const kept = process.env.SNAPSHOTS && path.join(process.env.SNAPSHOTS, `${lesson.id}.json`);
  if (kept && fs.existsSync(kept)) return JSON.parse(fs.readFileSync(kept, "utf8"));
  const s = new HeadlessSession();
  s.queue(lesson.setup?.actions ?? []);
  for (const step of lesson.steps) s.queue((step.demo ?? []).filter((a) => !NO_SHAPE.test(a.command ?? "")));
  const seen = await s.snapshot({ overlaps: false });
  if (kept) fs.writeFileSync(kept, JSON.stringify(seen));
  return seen;
}

// ---- numbers and places -----------------------------------------------------------------------

const mm = (v) => String(Math.round(v * 100) / 100).replace(/^-0$/, "0");
const same = (a, b, by = 0.011) => Math.abs(a - b) <= by;
const AXES = [0, 1, 2];
const LOW = ["left", "front", "bottom"];
const HIGH = ["right", "back", "top"];
const add = (a, b, k = 1) => a.map((v, i) => v + k * b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (v) => Math.hypot(...v);

/** The axis a direction runs along and which way, or null when it runs along none. */
function along(dir) {
  const n = length(dir);
  const k = AXES.find((i) => Math.abs(Math.abs(dir[i] / n) - 1) < 1e-6);
  return k === undefined ? null : { k, sign: Math.sign(dir[k]) };
}

/** Everything the part takes up. Places are told from its sides, so they hold wherever it lies. */
function wholeBox(bodies) {
  return { min: AXES.map((i) => Math.min(...bodies.map((b) => b.bbox.min[i]))), max: AXES.map((i) => Math.max(...bodies.map((b) => b.bbox.max[i]))) };
}

/** "10 from the left", "in the middle from left to right", or "starting 3 past the left". `box.axis`: that way, count from the line a shape spins around. */
function place(box, i, lo, hi = lo) {
  if (box.axis === i) {
    const near = Math.min(Math.abs(lo), Math.abs(hi));
    return lo * hi <= 0 || same(near, 0) ? "right at the line it spins around" : `${mm(near)} from the line it spins around`;
  }
  if (same((lo + hi) / 2, (box.min[i] + box.max[i]) / 2)) return `in the middle from ${LOW[i]} to ${HIGH[i]}`;
  const from = lo - box.min[i];
  if (same(from, 0)) return `right at the ${LOW[i]}`;
  if (same(hi, box.max[i])) return `right at the ${HIGH[i]}`;
  return from < 0 ? `starting ${mm(-from)} past the ${LOW[i]}` : `${mm(from)} from the ${LOW[i]}`;
}

const list = (parts) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/** Which sides of the part a point lies on: "top front". Empty when it lies on none. */
function sides(box, p) {
  return AXES.map((i) => 2 - i).flatMap((i) => (same(p[i], box.min[i]) ? [LOW[i]] : same(p[i], box.max[i]) ? [HIGH[i]] : [])).join(" ");
}

// ---- drawings -----------------------------------------------------------------------------------

const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const unit = (v) => v.map((x) => x / length(v));

/**
 * Which way each arc goes round its center: a curve from A to B around C may take either way. A line that runs smoothly into
 * the arc tells, and otherwise the area of the drawn shape does. An arc that goes half way round or more gets `through`,
 * the place in the middle of it; one that nothing tells about gets `unsure`.
 */
function bend(chain, closed, normal, areas) {
  const n = unit(normal);
  const spoke = (c, p) => unit(add(p, c.center, -1));
  const sweep = (c, way) => {
    const [a, b] = [spoke(c, c.from), spoke(c, c.to)];
    const turn = way * Math.atan2(dot(cross(a, b), n), dot(a, b));
    return turn > 1e-9 ? turn : turn + 2 * Math.PI;
  };
  const arcs = chain.filter((c) => c.type === "arc" && c.from && c.to && c.center);
  if (chain.some((c) => !c.from || !c.to) || arcs.length !== chain.filter((c) => c.type === "arc").length) return;
  const ways = new Map();
  for (const [i, c] of chain.entries()) {
    if (c.type !== "arc") continue;
    const before = chain[i - 1] ?? (closed ? chain.at(-1) : null);
    const after = chain[i + 1] ?? (closed ? chain[0] : null);
    for (const [line, end] of [[before, c.from], [after, c.to]]) {
      if (line?.type !== "line") continue;
      const straight = dot(unit(add(line.to, line.from, -1)), cross(n, spoke(c, end)));
      if (Math.abs(straight) > 1 - 1e-6) ways.set(c, Math.sign(straight));
    }
  }
  const open = arcs.filter((c) => !ways.has(c));
  if (closed && open.length && open.length <= 6 && areas.length) {
    const flat = chain.reduce((sum, c) => sum + dot(cross(add(c.from, chain[0].from, -1), add(c.to, chain[0].from, -1)), n) / 2, 0);
    const area = (way) => Math.abs(arcs.reduce((sum, c) => sum + (way(c) * c.radius ** 2 * (sweep(c, way(c)) - Math.sin(sweep(c, way(c))))) / 2, flat));
    const fits = Array.from({ length: 2 ** open.length }, (_, bits) => (c) => ways.get(c) ?? ((bits >> open.indexOf(c)) & 1 ? 1 : -1)).filter((way) => areas.some((a) => same(area(way), a, 1e-3 * a)));
    if (fits.length === 1) for (const c of open) ways.set(c, fits[0](c));
  }
  for (const c of arcs) {
    const way = ways.get(c);
    if (!way) c.unsure = true;
    else if (sweep(c, way) > Math.PI - 1e-3) {
      const half = sweep(c, way) / 2;
      const out = spoke(c, c.from);
      c.through = add(c.center, add(out.map((v) => v * Math.cos(half)), cross(n, out), way * Math.sin(half)), c.radius);
    }
  }
}

/** What one drawing holds, seen in the design: closed shapes and open lines, each as its curves in order. */
function outlines(sketch, only) {
  const plane = sketch.world_plane ?? sketch.plane;
  const to = ([u, v]) => add(add(plane.origin, plane.x_dir, u), plane.y_dir, v);
  const own = sketch.curves.filter((c) => !c.construction && (only ? only.has(c.id) : !c.link));
  const out = own.filter((c) => c.type === "circle").map((c) => ({ closed: true, circle: { at: to(c.center_at), radius: c.radius } }));
  const left = own.filter((c) => c.type !== "circle").map((c) => ({ type: c.type, radius: c.radius, from: c.start_at && to(c.start_at), to: c.end_at && to(c.end_at), center: c.center_at && to(c.center_at) }));
  const meets = (a, b) => a && b && a.every((v, i) => same(v, b[i], 1e-3));
  const back = (c) => ({ ...c, from: c.to, to: c.from });
  while (left.length) {
    const chain = [left.shift()];
    for (let grown = true; grown; ) {
      grown = false;
      for (const [i, c] of left.entries()) {
        const [first, last] = [chain[0], chain.at(-1)];
        const next = meets(last.to, c.from) ? c : meets(last.to, c.to) ? back(c) : null;
        const before = next ? null : meets(first.from, c.to) ? c : meets(first.from, c.from) ? back(c) : null;
        if (!next && !before) continue;
        if (next) chain.push(next);
        else chain.unshift(before);
        left.splice(i, 1);
        grown = true;
        break;
      }
    }
    const closed = chain.length > 1 && meets(chain.at(-1).to, chain[0].from);
    bend(chain, closed, cross(plane.x_dir, plane.y_dir), (sketch.profiles ?? []).map((p) => p.area_mm2).filter((a) => a > 0));
    out.push({ closed, chain });
  }
  return { out, normal: cross(plane.x_dir, plane.y_dir), origin: plane.origin };
}

/** The shape in words, with where it sits, for a drawing that looks along axis k. Null when it has a curve we have no words for. */
function drawn(outline, k, box) {
  const [a, b] = AXES.filter((i) => i !== k);
  const at = (p) => `(${[a, b].map((i) => mm(i === box.axis ? Math.abs(p[i]) : p[i] - box.min[i])).join(", ")})`;
  if (outline.circle) {
    const { at: c, radius } = outline.circle;
    return { text: `circle ${mm(2 * radius)} across, its center ${place(box, a, c[a])} and ${place(box, b, c[b])}`, lo: AXES.map((i) => c[i] - (i === k ? 0 : radius)), hi: AXES.map((i) => c[i] + (i === k ? 0 : radius)) };
  }
  const { chain, closed } = outline;
  if (chain.some((c) => !["line", "arc"].includes(c.type) || !c.from || !c.to)) return null;
  const lines = chain.filter((c) => c.type === "line");
  const arcs = chain.filter((c) => c.type === "arc");
  const ends = chain.flatMap((c) => [c.from, c.to]);
  const reach = (points) => ({ lo: AXES.map((i) => Math.min(...points.map((p) => p[i]))), hi: AXES.map((i) => Math.max(...points.map((p) => p[i]))) });
  const spot = ({ lo, hi }) => `${place(box, a, lo[a], hi[a])} and ${place(box, b, lo[b], hi[b])}`;
  const size = ({ lo, hi }) => `${mm(hi[a] - lo[a])} x ${mm(hi[b] - lo[b])}`;
  const straight = lines.every((c) => same(c.from[a], c.to[a], 1e-3) || same(c.from[b], c.to[b], 1e-3));
  const even = arcs.every((c) => same(c.radius, arcs[0].radius, 1e-3));
  if (closed && straight && lines.length === 4 && !arcs.length) {
    const r = reach(ends);
    return { ...r, text: `rectangle ${size(r)}, ${spot(r)}` };
  }
  if (closed && straight && lines.length === 4 && arcs.length === 4 && even) {
    const r = reach(ends);
    return { ...r, text: `rectangle ${size(r)} with corners rounded by ${mm(arcs[0].radius)}, ${spot(r)}` };
  }
  if (closed && straight && lines.length === 2 && arcs.length === 2 && even && same(length(add(arcs[0].from, arcs[0].to, -1)), 2 * arcs[0].radius, 1e-3)) {
    const R = arcs[0].radius;
    const r = reach(arcs.flatMap((c) => [c.center.map((v) => v - R), c.center.map((v) => v + R)]));
    return { ...r, text: `slot ${mm(Math.max(r.hi[a] - r.lo[a], r.hi[b] - r.lo[b]))} long and ${mm(2 * R)} wide with round ends, ${spot(r)}` };
  }
  const n = lines.length;
  if (closed && !arcs.length && n > 4) {
    const middle = AXES.map((i) => lines.reduce((sum, c) => sum + c.from[i], 0) / n);
    const far = lines.map((c) => length(add(c.from, middle, -1)));
    if (far.every((d) => same(d, far[0], 1e-3))) {
      const apothem = far[0] * Math.cos(Math.PI / n);
      return { ...reach(ends), text: `shape with ${n} equal sides, ${mm(n % 2 ? far[0] : 2 * apothem)} ${n % 2 ? "from its center to a corner" : "from side to side"}, its center ${place(box, a, middle[a])} and ${place(box, b, middle[b])}` };
    }
  }
  const walk = chain.map((c) => (c.type === "line" ? at(c.to) : `bent with radius ${mm(c.radius)} around ${at(c.center)}${c.through ? ` through ${at(c.through)}` : ""} to ${at(c.to)}`));
  return { ...reach(ends), text: `${closed ? "shape" : "line"} from ${at(chain[0].from)}${chain[0].type === "line" ? " to" : ","} ${walk.join(", ")}`, corners: chain.length, unsure: arcs.some((c) => c.unsure) };
}

const COUNTED = (a, b, axis) => `The numbers in brackets are counted from the ${a === axis ? "line it spins around" : LOW[a]} and from the ${b === axis ? "line it spins around" : LOW[b]}.`;

// ---- the steps in History, in words --------------------------------------------------------------

/** What the button is called, by the kind of step it makes (docs/ui-reference.md). null: nobody needs it for the shape. */
const TOOLS = {
  Sketch: "New Sketch", BoxFeature: "Box", CylinderFeature: "Cylinder", ConeFeature: "Cone", SphereFeature: "Sphere", CoilFeature: "Coil",
  ExtrudeFeature: "Extrude", RevolveFeature: "Revolve", SweepFeature: "Sweep", LoftFeature: "Loft", HoleFeature: "Hole", ThreadFeature: "Thread",
  RibFeature: "Rib", WebFeature: "Web", BossFeature: "Boss", LipFeature: "Lip", SnapFitFeature: "Snap Fit",
  FilletFeature: "Fillet", ChamferFeature: "Chamfer", ShellFeature: "Shell", DraftFeature: "Draft", CombineFeature: "Combine", SplitBodyFeature: "Split Body",
  ScaleFeature: "Scale", MoveFeature: "Move / Copy", OffsetFacesFeature: "Offset Face", DeleteFaceFeature: "Delete Face",
  MirrorFeature: "Mirror", RectangularPatternFeature: "Rectangular Pattern", CircularPatternFeature: "Circular Pattern", PathPatternFeature: "Pattern on Path",
  ConstructionPlane: "Plane", BaseFlangeFeature: "Flange", EdgeFlangeFeature: "Flange", TabFeature: "Tab", HemFeature: "Hem", FoldFeature: "Fold", PathFlangeFeature: "Path Flange",
  FrameMemberFeature: "Frame Member", FrameTrimFeature: "Trim/Extend", GussetFeature: "Gusset", EndCapFeature: "End Cap",
  SurfaceExtrudeFeature: "Surface Extrude", PatchFeature: "Patch", StitchFeature: "Stitch", ExtendFeature: "Extend", ThickenFeature: "Thicken",
  UnfoldFeature: null, RefoldFeature: null, BodyTransferFeature: null,
};

const DRAWING_TOOLS = [
  [/^sketch\.line/, "Line"], [/^sketch\.rectangle\.rounded/, "Rounded Rectangle"], [/^sketch\.rectangle/, "Rectangle"], [/^sketch\.circle/, "Circle"], [/^sketch\.arc/, "Arc"],
  [/^sketch\.slot/, "Slot"], [/^sketch\.polygon/, "Polygon"], [/^sketch\.text/, "Text"], [/^sketch\.offset/, "Offset"], [/^sketch\.trim/, "Trim"], [/^sketch\.fillet/, "Fillet"],
  [/^sketch\.pattern\.circular/, "Circular"], [/^sketch\.dimension/, "Dimension"],
];

/** For each drawing the demo keeps, the tools it takes, in order and each once. */
export function drawingTools(actions) {
  const kept = [];
  for (const { command = "" } of actions) {
    if (command === "sketch.create") kept.push([]);
    else if (command === "sketch.cancel") kept.pop();
    const tool = DRAWING_TOOLS.find(([is]) => is.test(command))?.[1];
    if (tool && kept.length && !kept.at(-1).includes(tool)) kept.at(-1).push(tool);
  }
  return kept;
}

/** Commands that put several steps into History at once, and which. */
const SEVERAL = [
  { is: (a) => a.command === "gear.insert", tool: "Insert Gear", types: ["Sketch", "ExtrudeFeature", "Sketch", "ExtrudeFeature"] },
  { is: (a) => a.command === "parts.fastener" && a.params.family === "socket_head_cap_screw", tool: "Insert Fastener", types: ["Sketch", "RevolveFeature", "Sketch", "ExtrudeFeature", "ThreadFeature"] },
  { is: (a) => a.command === "parts.fastener" && a.params.family === "hex_nut", tool: "Insert Fastener", types: ["Sketch", "ExtrudeFeature", "CylinderFeature", "Sketch", "RevolveFeature", "ThreadFeature"] },
  { is: (a) => a.command === "solid.press_pull", tool: "Press Pull", types: ["Sketch", "ExtrudeFeature"] },
];

/** The steps in History that one such command made: [{at, count, tool, types, action}]. */
function several(lesson, seen) {
  const line = seen.inspect.timeline ?? [];
  const out = [];
  let at = 0;
  for (const action of [...(lesson.setup?.actions ?? []), ...lesson.steps.flatMap((s) => s.demo ?? [])]) {
    const found = SEVERAL.find((x) => x.is(action));
    if (!found) continue;
    while (at < line.length && !found.types.every((t, i) => line[at + i]?.type === t)) at++;
    if (at >= line.length) break;
    out.push({ at, count: found.types.length, action, ...found });
    at += found.types.length;
  }
  return out;
}

/** What one part from the library is, in the words of its dialog. */
function libraryPart({ action, at }, lesson, seen) {
  const p = action.params;
  if (action.command === "gear.insert") return `a gear with ${p.teeth} teeth, module ${p.module}, ${mm(p.face_width)} thick, with a hole ${mm(p.bore_diameter)} across`;
  const names = seen.inspect.timeline.slice(at, at + 6).map((t) => t.name);
  const thread = seen.definitions.find((f) => f.type_name === "ThreadFeature" && names.includes(f.name))?.definition.designation ?? p.size;
  const resized = lesson.steps.flatMap((s) => s.demo ?? []).filter((a) => a.command === "parts.resize" && a.params.component === p.name).at(-1)?.params.length;
  const long = resized ?? p.length;
  return `${p.family.replaceAll("_", " ")} ${thread}${long ? `, ${mm(long)} long` : ""}`;
}

function toolsOf(lesson, seen) {
  const drawings = drawingTools([...(lesson.setup?.actions ?? []), ...lesson.steps.flatMap((s) => s.demo ?? [])]);
  const out = [];
  const groups = several(lesson, seen);
  for (const [i, { type, suppressed }] of (seen.inspect.timeline ?? []).entries()) {
    const group = groups.find((g) => i >= g.at && i < g.at + g.count);
    if (group) {
      // Named once for every step like its last one, so that the hint moves on when all of it is there.
      if (type === group.types.at(-1)) out.push({ tool: group.tool, makes: type });
      continue;
    }
    if (suppressed || TOOLS[type] === null) continue;
    out.push({ tool: TOOLS[type] ?? type.replace(/Feature$/, "").replace(/([a-z])([A-Z])/g, "$1 $2"), makes: type });
    if (type === "Sketch") out.push(...(drawings.shift() ?? []).map((tool) => ({ tool })));
  }
  return out;
}

/** The lines about sizes, and what nobody could know from them. */
export function describe(seen, lesson) {
  const bodies = (seen.inspect.bodies ?? []).filter((b) => b.closed !== false);
  const box = wholeBox(bodies);
  const [sizes, todo, notes] = [[], [], []];
  const values = new Map([...(seen.parameters?.parameters ?? []), ...(seen.inspect.params ?? [])].map((p) => [p.name, p.value]));
  /** A dialog's text as a number: "4 mm", "(8 mm) / 2", or a named size. NaN for anything longer. */
  const number = (text) => {
    if (typeof text === "number") return text;
    const half = /^\((.+)\) \/ 2$/.exec(text ?? "");
    if (half) return number(half[1]) / 2;
    const plain = /^(-?[\d.]+)( mm| deg)?$/.exec(text ?? "");
    return plain ? Number(plain[1]) : (values.get(text) ?? NaN);
  };
  const library = several(lesson, seen).filter((g) => g.action.command !== "solid.press_pull");
  const fromLibrary = new Set(library.flatMap((g) => seen.inspect.timeline.slice(g.at, g.at + g.count).map((t) => t.name)));
  const features = (seen.definitions ?? []).filter((f) => !f.suppressed && !f.rolled_back && !fromLibrary.has(f.name));
  const input = (f, label) => number(f.inputs?.find((i) => i.label === label)?.expression);
  const sketch = (id) => seen.sketches.find((s) => s.id === id);
  const demos = lesson.steps.flatMap((s) => s.demo ?? []);
  /** What the demo said to make this step, for what the step itself doesn't tell. Null when the two can't be matched. */
  const saidFor = (f) => {
    const command = { ThreadFeature: "solid.thread", RibFeature: "solid.rib", WebFeature: "solid.web", HemFeature: "sheet.hem" }[f.type_name];
    const said = demos.filter((a) => a.command === command);
    const all = (seen.definitions ?? []).filter((x) => x.type_name === f.type_name && !fromLibrary.has(x.name));
    return said.length === all.length ? (said[all.indexOf(f)]?.params ?? null) : null;
  };
  const dims = (b) => AXES.map((i) => b.bbox.max[i] - b.bbox.min[i]);

  // Outside, all sizes first.
  const names = ([w, d, h]) => `${mm(w)} wide, ${mm(d)} deep and ${mm(h)} high`;
  if (bodies.length === 1) sizes.push(`Outside: ${names(dims(bodies[0]))}. All sizes are in mm.`);
  else {
    const kinds = new Map();
    for (const b of bodies) kinds.set(names(dims(b)), (kinds.get(names(dims(b))) ?? 0) + 1);
    sizes.push(`${bodies.length} separate parts: ${[...kinds].map(([text, n]) => (n > 1 ? `${n} times ${text}` : text)).join("; ")}. All sizes are in mm.`);
  }
  // Blocks have nothing more to them.
  if (bodies.every((b) => same(b.volume_mm3, dims(b).reduce((x, y) => x * y, 1), 0.01))) return { sizes, todo, notes };

  const kinds = new Map();
  for (const g of library) kinds.set(libraryPart(g, lesson, seen), (kinds.get(libraryPart(g, lesson, seen)) ?? 0) + 1);
  if (kinds.size) sizes.push(`From the library: ${[...kinds].map(([text, n]) => (n > 1 ? `${n} times ${text}` : text)).join("; ")}.`);

  // The app doesn't list the cone of every screw hole. The demo knows it.
  const drilled = demos.filter((a) => a.command === "solid.hole" && Array.isArray(a.params?.position)).map((a) => a.params);
  const beside = (p, h, k) => AXES.every((i) => i === k || same(number(p.position[i]), h.center[i]));
  const recessOf = (p) => (number(p.cs_diameter) > 0 ? { countersink: { diameter: number(p.cs_diameter), angle_deg: number(p.cs_angle ?? 90) } } : number(p.cb_diameter) > 0 ? { counterbore: { diameter: number(p.cb_diameter), depth: number(p.cb_depth) } } : null);
  const listed = (seen.holes?.holes ?? []).map((h, _, all) => {
    const k = along(h.axis)?.k;
    if (k === undefined || !h.through || h.countersink || h.counterbore || typeof h.depth !== "number") return h;
    // A hole that a pattern made stands where no demo drilled: it is like the drilled one of its size that lost its cone.
    const lost = (p) => recessOf(p) && !all.some((o) => (o.countersink || o.counterbore) && beside(p, o, k));
    const p = drilled.find((x) => beside(x, h, k)) ?? drilled.find((x) => lost(x) && same(number(x.diameter), h.diameter));
    const recess = p && recessOf(p);
    const top = p ? number(p.position[k]) : NaN;
    const sign = Math.sign(h.center[k] + (h.axis[k] * h.depth) / 2 - top);
    if (!recess || !sign) return h;
    return { ...h, ...recess, center: h.center.map((v, i) => (i === k ? top : v)), axis: AXES.map((i) => (i === k ? sign : 0)) };
  });

  // Holes, however they were made, by kind.
  const groups = new Map();
  let slanted = null;
  for (const h of listed) {
    const dir = along(h.axis);
    if (!dir) {
      slanted ??= todo.push("Slanted holes: say how big they are, where they are and which way they go.");
      continue;
    }
    const from = (dir.sign < 0 ? HIGH : LOW)[dir.k];
    const plain = h.through && !h.counterbore && !h.countersink;
    const deep = h.through ? "right through" : `${mm(h.depth)} deep`;
    const step = h.counterbore ? ` with a step ${mm(h.counterbore.diameter)} across and ${mm(h.counterbore.depth)} deep` : h.countersink ? ` with a cone ${mm(h.countersink.diameter)} across at ${mm(h.countersink.angle_deg)}°` : "";
    const name = h.thread?.designation ? `${h.thread.designation} threaded hole` : `hole ${mm(h.diameter)} across`;
    const start = !plain && !same(h.center[dir.k], (dir.sign < 0 ? box.max : box.min)[dir.k]) ? `, starting ${mm(Math.abs((dir.sign < 0 ? box.max : box.min)[dir.k] - h.center[dir.k]))} in from the ${from}` : "";
    const key = [name + step, deep, plain ? `, seen from the ${dir.k === 2 ? "top" : dir.k === 1 ? "front" : "left"}` : `, from the ${from}${start}`].join("|");
    groups.set(key, [...(groups.get(key) ?? []), { ...h, k: dir.k }]);
  }
  for (const [key, all] of groups) {
    // One drill through several walls, or through parts that lie on each other, is one place.
    const { k: across } = all[0];
    const holes = all.filter((h, n) => all.findIndex((o) => AXES.every((i) => i === across || same(o.center[i], h.center[i]))) === n);
    const layers = all.length / holes.length;
    const more = layers > 1 && Number.isInteger(layers) ? ` ${holes.length > 1 ? "Each" : "It"} goes through ${layers} walls or parts.` : "";
    const [name, deep, from] = key.split("|");
    const { k } = holes[0];
    const [a, b] = AXES.filter((i) => i !== k);
    const text = `${name}, ${deep}${from}`;
    const at = (h) => `${place(box, a, h.center[a])}, ${place(box, b, h.center[b])}`;
    const middle = [a, b].map((i) => holes.reduce((sum, h) => sum + h.center[i], 0) / holes.length);
    const far = holes.map((h) => Math.hypot(h.center[a] - middle[0], h.center[b] - middle[1]));
    const turn = holes.map((h) => (Math.atan2(h.center[b] - middle[1], h.center[a] - middle[0]) * 180) / Math.PI).sort((x, y) => x - y);
    const ring = holes.length > 4 && far.every((r) => same(r, far[0], 0.02)) && turn.every((t, i) => !i || same(t - turn[i - 1], 360 / holes.length, 0.1));
    if (holes.length === 1) sizes.push(`${text}: ${at(holes[0])}.${more}`.replace(/^./, (c) => c.toUpperCase()));
    else if (ring) sizes.push(`${holes.length} equal holes in a ring ${mm(2 * far[0])} across: ${text}. The ring's center is ${place(box, a, middle[0])}, ${place(box, b, middle[1])}.${more}`);
    else {
      sizes.push(`${holes.length} times ${text}: at ${list(holes.map((h) => `(${mm(h.center[a] - box.min[a])}, ${mm(h.center[b] - box.min[b])})`))}. ${COUNTED(a, b)}${more}`);
    }
  }
  const isHole = (c, k) => (seen.holes?.holes ?? []).some((h) => along(h.axis)?.k === k && same(h.diameter, 2 * c.radius) && AXES.every((i) => i === k || same(h.center[i], c.at[i])));

  /** How far a shape goes along an axis: "the whole way", or how much and from where. */
  const span = (k, lo, hi) => (same(lo, box.min[k]) && same(hi, box.max[k]) ? `the whole way from ${LOW[k]} to ${HIGH[k]}` : `${mm(hi - lo)} ${k === 2 ? "high" : k === 1 ? "from front to back" : "from left to right"}, ${place(box, k, lo, hi)}`);
  const wholePart = (lo, hi) => AXES.every((i) => same(lo[i], box.min[i]) && same(hi[i], box.max[i]));
  const seenFrom = (k) => (k === 2 ? "from the top" : k === 1 ? "from the front" : "from the side");
  const drawing = (id, only, what, from = box) => {
    const s = sketch(id);
    if (!s) return todo.push(`${what}: say what is drawn.`), null;
    if ((s.links ?? []).some((l) => l.kind === "text")) return todo.push(`${what}: say which words, how high they are and where they stand.`), null;
    const { out, normal, origin } = outlines(s, only);
    const dir = along(normal);
    if (!dir) return todo.push(`${what}: it is drawn on a slanted plane. Say where that is and what is drawn there.`), null;
    const parts = out.map((o) => ({ o, d: drawn(o, dir.k, from) }));
    if (!parts.length || parts.some((p) => !p.d)) return todo.push(`${what}: say what the curve looks like.`), null;
    if (parts.some((p) => p.d.corners > 10)) notes.push(`${what}: ${Math.max(...parts.map((p) => p.d.corners ?? 0))} corners are a lot to read.`);
    if (parts.some((p) => p.d.unsure)) notes.push(`${what}: say which way the bend goes.`);
    return { parts, k: dir.k, sign: dir.sign, at: origin[dir.k], axis: from.axis };
  };
  const bracketNote = (d) => (d.parts.some((p) => p.d.corners) ? ` ${COUNTED(...AXES.filter((i) => i !== d.k), d.axis)}` : "");
  /** Which edges a step rounds or slants: by the sides they lie between, by their place, or by their circle. */
  const edges = (f, what) => {
    const points = f.definition.edges ?? [];
    const refs = f.pick_names?.edge_refs ?? [];
    const n = points.length;
    const named = [];
    const placed = new Map();
    let lost = n > 6;
    for (const [i, p] of points.entries()) {
      const dir = refs[i]?.dir;
      const run = dir && length(dir) > 0.5 ? along(dir) : null;
      const between = sides(box, p);
      const off = [0, 1].map((k) => p[k] - (box.min[k] + box.max[k]) / 2);
      if (between.includes(" ") && (run || !dir)) named.push(between);
      else if (run) placed.set(run.k, [...(placed.get(run.k) ?? []), p]);
      else if (dir && length(dir) < 0.5 && same(box.max[0] - box.min[0], box.max[1] - box.min[1]) && off.some((v) => same(v, 0)) && off.some((v) => !same(v, 0))) named.push(`the circle ${mm(2 * Math.max(...off.map(Math.abs)))} across, ${place(box, 2, p[2])}`);
      else if (dir && length(dir) < 0.5) named.push(`the round edge that passes ${list(AXES.map((i) => place(box, i, p[i])))}`);
      else lost = true;
    }
    if (lost) {
      notes.push(`${what}: say which edges (the picture shows them).`);
      return `${what}: ${n} edge${n === 1 ? "" : "s"}, as in the picture`;
    }
    const parts = [...new Set(named)];
    const read = [...placed].map(([k, at]) => {
      const [a, b] = AXES.filter((i) => i !== k);
      const spots = [...new Set(at.map((p) => `(${mm(p[a] - box.min[a])}, ${mm(p[b] - box.min[b])})`))];
      parts.push(`the edge${spots.length > 1 ? "s" : ""} you see as a point, looking ${seenFrom(k)}, at ${list(spots)}`);
      return COUNTED(a, b);
    });
    return `${what}: ${list(parts)}${read.length ? `. ${[...new Set(read)].join(" ")}`.replace(/\.$/, "") : ""}`;
  };

  // The flat sheet a sheet metal part begins with. Its sides are told from it: the bent ones reach past it.
  let sheet = null;
  const atEdge = (points) => {
    const names = (points ?? []).map((p) => {
      const side = sides(sheet?.box ?? box, p);
      return side && sheet && (p[sheet.k] < sheet.lo - 0.01 || p[sheet.k] > sheet.hi + 0.01) ? `end of the side at the ${side}` : side;
    });
    return names.length && names.every(Boolean) ? list(names) : null;
  };

  const told = new Set();
  const lineOf = new Map();
  /** Copies stand in the line of the one step they repeat. Otherwise they get their own, and a person says what is repeated. */
  const repeated = (def, count, rest, what) => {
    const at = def.features?.length === 1 ? lineOf.get(def.features[0]) : undefined;
    if (at !== undefined) sizes[at] += ` ${count} of these ${rest}.`;
    else {
      sizes.push(`${count} equal copies ${rest}.`);
      if (def.features?.length) notes.push(`${what}: say what is repeated.`);
    }
  };
  for (const f of features) {
    const before = sizes.length;
    const def = f.definition ?? {};
    const what = `${TOOLS[f.type_name] ?? f.type_name} "${f.name}"`;
    const cut = def.operation === "cut";
    const lead = cut ? "Cut away" : def.operation === "intersect" ? "Keep only what lies inside" : "Solid";
    switch (f.type_name) {
      case "ExtrudeFeature": {
        const chosen = def.profiles?.type === "curves" ? new Set(def.profiles.loops.flat()) : undefined;
        if (!["all", "curves"].includes(def.profiles?.type)) { todo.push(`${what}: say which shape is pulled up, and how thick.`); break; }
        const d = drawing(def.sketch, chosen, what);
        if (!d) break;
        const parts = cut ? d.parts.filter(({ o }) => !(o.circle && isHole(o.circle, d.k))) : d.parts;
        if (!parts.length) { told.add(f.id); break; }
        const { direction, distance, start_offset, through_all } = def.extent;
        const far = number(distance);
        if (!through_all && !(far > 0)) { todo.push(`${what}: say how far it goes.`); break; }
        const start = d.at + d.sign * (start_offset ? number(start_offset) : 0);
        const way = d.sign * (direction === "negative" ? -1 : 1);
        const [p, q] = direction === "symmetric" ? [start - far / 2, start + far / 2] : [start, start + way * far];
        const [lo, hi] = [Math.min(p, q), Math.max(p, q)];
        if (!cut && parts.length === 1 && /^rectangle [\d.]+ x [\d.]+,/.test(parts[0].d.text) && wholePart(parts[0].d.lo.map((v, i) => (i === d.k ? lo : v)), parts[0].d.hi.map((v, i) => (i === d.k ? hi : v)))) break;
        const through = lo <= box.min[d.k] + 0.01 && hi >= box.max[d.k] - 0.01;
        const deep = through_all || (cut && through) ? "all the way through" : cut && (way < 0 ? same(start, box.max[d.k]) : same(start, box.min[d.k])) && direction !== "symmetric" ? `${mm(far)} deep from the ${(way < 0 ? HIGH : LOW)[d.k]}` : span(d.k, lo, hi);
        sizes.push(`${lead}, seen ${seenFrom(d.k)}: ${parts.map((x) => x.d.text).join("; and ")}. It goes ${deep}.${bracketNote({ ...d, parts })}`);
        break;
      }
      case "RevolveFeature": {
        const upright = def.axis?.axis === "Z";
        const plane = sketch(def.sketch)?.world_plane;
        const side = upright && plane && along(cross(plane.x_dir, plane.y_dir))?.k;
        const from = side === 0 || side === 1 ? { ...box, axis: 1 - side } : box;
        const d = drawing(def.sketch, def.profiles?.type === "curves" ? new Set(def.profiles.loops.flat()) : undefined, what, from);
        if (!d) break;
        const angle = input(f, "Angle");
        if (!upright) todo.push(`${what}: say which line it spins around.`);
        sizes.push(`${cut ? "Cut away" : "Turned"}${same(angle, 360) ? "" : ` by ${mm(angle)}°`}, one half of it seen ${seenFrom(d.k)}: ${d.parts.map((x) => x.d.text).join("; and ")}.${bracketNote(d)}`);
        break;
      }
      case "BoxFeature": {
        const lo = def.corner;
        const hi = add(lo, [number(def.length), number(def.width), number(def.height)]);
        if (hi.some(Number.isNaN)) todo.push(`${what}: say how big it is.`);
        else if (cut || !wholePart(lo, hi)) sizes.push(`${lead}: a block ${names(add(hi, lo, -1))}, ${list(AXES.map((i) => place(box, i, lo[i], hi[i])))}.`);
        break;
      }
      case "CylinderFeature":
      case "ConeFeature": {
        const dir = along(def.axis);
        const [r, h] = [number(def.radius), number(def.height)];
        if (!dir || !(r > 0 && h > 0)) { todo.push(`${what}: say how big it is and where it stands.`); break; }
        if (cut && isHole({ at: def.base, radius: r }, dir.k)) { told.add(f.id); break; }
        const [p, q] = [def.base[dir.k], def.base[dir.k] + dir.sign * h];
        const top = f.type_name === "ConeFeature" ? `a cone ${mm(2 * r)} across that ends ${number(def.top_radius) > 0 ? `${mm(2 * number(def.top_radius))} across` : "in a point"}` : `a cylinder ${mm(2 * r)} across`;
        sizes.push(`${lead}: ${top}, its center ${list(AXES.filter((i) => i !== dir.k).map((i) => place(box, i, def.base[i])))}. It goes ${span(dir.k, Math.min(p, q), Math.max(p, q))}.`);
        break;
      }
      case "SphereFeature":
        sizes.push(`${lead}: a ball ${mm(2 * number(def.radius))} across, its center ${list(AXES.map((i) => place(box, i, def.center[i])))}.`);
        break;
      case "CoilFeature":
        sizes.push(`A spring ${mm(input(f, "Diameter"))} across, from wire to wire in the middle of the wire. The wire is ${mm(input(f, "Section size"))} thick, with ${mm(input(f, "Revolutions"))} turns ${mm(input(f, "Pitch"))} apart.`);
        break;
      case "ShellFeature": {
        const open = (def.faces ?? []).map((p) => sides(box, p));
        if (open.some((s) => !s)) notes.push(`${what}: say which sides are open.`);
        sizes.push(`Hollow, with walls ${mm(input(f, "Thickness"))} thick, ${open.every(Boolean) ? `open at the ${list(open)}` : "open where the picture shows it"}.`);
        break;
      }
      case "FilletFeature":
        if (!(input(f, "Radius") > 0)) todo.push(`${what}: say how round each edge is.`);
        else sizes.push(`${edges(f, `Round edges, radius ${mm(input(f, "Radius"))}`)}.`);
        break;
      case "ChamferFeature":
        sizes.push(`${edges(f, `Slanted edges, ${(f.inputs ?? []).map((i) => mm(number(i.expression))).join(" by ")}`)}.`);
        break;
      case "ThreadFeature": {
        const from = saidFor(f)?.from;
        const start = Array.isArray(from) && from.every((v) => typeof v === "number") ? bodies.filter((b) => AXES.every((i) => from[i] >= b.bbox.min[i] - 0.01 && from[i] <= b.bbox.max[i] + 0.01)).map((b) => sides(b.bbox, from)).find((s) => s && !s.includes(" ")) : undefined;
        if (!start) notes.push(`${what}: say on which round face the thread is, and where it starts.`);
        sizes.push(`${def.designation} thread, ${input(f, "Length") > 0 ? `${mm(input(f, "Length"))} long` : "along the whole face"}${start ? `, starting at the ${start}` : ""}, really cut, not only marked.`);
        break;
      }
      case "DraftFeature":
        sizes.push(`Sloped walls: ${mm(input(f, "Angle"))}° on ${def.faces?.length ?? 0} sides, measured from the ${def.neutral?.name === "XY" && same(box.min[2], 0) ? "bottom" : "neutral plane"}.`);
        break;
      case "BossFeature":
        sizes.push(`Screw post ${mm(input(f, "Diameter"))} across and ${mm(input(f, "Height"))} high with a hole ${mm(input(f, "Hole diameter"))} across, ${list([0, 1].map((i) => place(box, i, def.position[i])))}.`);
        break;
      case "LipFeature":
        sizes.push(`Lip around the rim: ${mm(input(f, "Width"))} wide and ${mm(input(f, "Height"))} high.`);
        break;
      case "RectangularPatternFeature": {
        if ((def.features ?? []).length && def.features.every((id) => told.has(id) || features.find((x) => x.id === id)?.type_name === "HoleFeature")) { told.add(f.id); break; }
        const { count1, spacing1, dir1, count2 } = def.pattern;
        const dir = along(dir1);
        if (count2 && number(count2) > 1) todo.push(`${what}: say how far apart the rows are.`);
        const go = unit(dir1).map((v) => v * number(spacing1));
        const steps = AXES.filter((i) => !same(go[i], 0)).map((i) => `${mm(Math.abs(go[i]))} further ${(go[i] > 0 ? ["right", "back", "up"] : ["left", "to the front", "down"])[i]}`);
        repeated(def, number(count1), dir ? `in a row, going to the ${(dir.sign > 0 ? HIGH : LOW)[dir.k]}, ${mm(number(spacing1))} from one to the next` : `in a row, each ${list(steps)} than the one before`, what);
        break;
      }
      case "CircularPatternFeature": {
        if ((def.features ?? []).length && def.features.every((id) => told.has(id) || features.find((x) => x.id === id)?.type_name === "HoleFeature")) { told.add(f.id); break; }
        repeated(def, number(def.pattern.count), same(number(def.pattern.angle), 360) ? "all the way around" : `over ${mm(number(def.pattern.angle))}°`, what);
        break;
      }
      case "MirrorFeature": {
        if ((def.features ?? []).length && def.features.every((id) => told.has(id) || features.find((x) => x.id === id)?.type_name === "HoleFeature")) { told.add(f.id); break; }
        const k = ["YZ", "XZ", "XY"].indexOf(def.plane?.name);
        if (k < 0) todo.push(`${what}: say where the mirror stands.`);
        else if ((def.features ?? []).length || !same(box.min[k], -box.max[k])) todo.push(`${what}: say what is mirrored, and where the mirror stands.`);
        else sizes.push(`The ${HIGH[k]} half mirrors the ${LOW[k]} half.`);
        break;
      }
      case "SweepFeature": {
        const section = sketch(def.sketch);
        const round = section && outlines(section).out;
        const d = drawing(def.path_sketch, undefined, what);
        if (!d) break;
        if (round?.length !== 1 || !round[0].circle) { todo.push(`${what}: say what is pulled along the line.`); break; }
        sizes.push(`Round bar ${mm(2 * round[0].circle.radius)} thick along a line, seen ${seenFrom(d.k)}: ${d.parts.map((x) => x.d.text).join("; and ")}. The line lies ${place(box, d.k, d.at)}.${bracketNote(d)}`);
        break;
      }
      case "RibFeature":
      case "WebFeature": {
        // Two walls may come from one drawing, each from its own line.
        const curves = [def.curves, saidFor(f)?.curves].find((c) => Array.isArray(c) && c.length && c.every((id) => typeof id === "string"));
        const d = drawing(def.sketch, curves && new Set(curves), what);
        if (!d) break;
        const depth = input(f, "Depth");
        sizes.push(`Thin wall ${mm(input(f, "Thickness"))} thick${depth > 0 ? ` and ${mm(depth)} deep` : ""} along a line, seen ${seenFrom(d.k)}: ${d.parts.map((x) => x.d.text).join("; and ")}. The line lies ${place(box, d.k, d.at)}.${bracketNote(d)}`);
        break;
      }
      case "BaseFlangeFeature": {
        const rule = seen.sheet_rules?.rules?.find((r) => r.rule?.name === def.rule)?.values;
        const d = drawing(def.sketch, undefined, what);
        if (!rule) todo.push(`${what}: say how thick the sheet is and how round its bends are.`);
        else sizes.push(`Sheet metal ${mm(rule.thickness)} thick, bends with radius ${mm(rule.bend_radius)}.`);
        if (!d) break;
        const [lo, hi] = [d.at, d.at + d.sign * (rule?.thickness ?? 0)].sort((x, y) => x - y);
        const [low, high] = [same(lo, box.min[d.k]), same(hi, box.max[d.k])];
        const flat = (pick, end) => AXES.map((i) => (i === d.k ? NaN : pick(...d.parts.map((x) => x.d[end][i]))));
        sheet = { k: d.k, lo, hi, way: d.k !== 2 || low === high ? "over" : low ? "up" : "down", box: { min: flat(Math.min, "lo"), max: flat(Math.max, "hi") } };
        sizes.push(`The flat sheet${low === high ? "" : ` at the ${(low ? LOW : HIGH)[d.k]}`}, seen ${seenFrom(d.k)}: ${d.parts.map((x) => x.d.text).join("; and ")}.${bracketNote(d)}`);
        break;
      }
      case "EdgeFlangeFeature": {
        const at = atEdge(def.edges);
        if (!at) notes.push(`${what}: say at which edge it is.`);
        const angle = input(f, "Angle");
        sizes.push(`Side bent ${sheet?.way ?? "over"} by ${mm(angle)}°, ${mm(input(f, "Height"))} ${same(angle, 90) ? "high" : "long"}${at ? `, at the ${at}` : ""} (position: ${def.position ?? "inside"}).`);
        break;
      }
      case "HemFeature": {
        const at = atEdge(def.edges ?? saidFor(f)?.edges);
        notes.push(`${what}: say ${at ? "" : "at which edge it is, and "}to which side it folds.`);
        sizes.push(`Edge folded over${at ? ` at the ${at}` : ""}: ${mm(input(f, "Length"))} long with a gap of ${mm(input(f, "Gap"))}.`);
        break;
      }
      case "FrameMemberFeature": {
        const { width, height, wall, kind } = def.profile?.profile ?? {};
        const d = drawing(def.path_sketch, undefined, what);
        if (kind !== "rect_tube") { todo.push(`${what}: say which tube it is.`); break; }
        if (d) sizes.push(`Tube ${mm(number(width))} x ${mm(number(height))} with a wall of ${mm(number(wall))}, its middle along a line, seen ${seenFrom(d.k)}: ${d.parts.map((x) => x.d.text).join("; and ")}.${bracketNote(d)}`);
        break;
      }
      case "EndCapFeature":
        sizes.push(`${def.ends?.length ?? 1} end cap${def.ends?.length === 1 ? "" : "s"}, ${mm(input(f, "Thickness"))} thick.`);
        break;
      case "GussetFeature":
        notes.push(`${what}: say in which corner it is.`);
        sizes.push(`Corner plate with legs of ${mm(input(f, "First Leg"))} and ${mm(input(f, "Second Leg"))}, ${mm(input(f, "Thickness"))} thick.`);
        break;
      case "CombineFeature":
        if (def.operation !== "join") todo.push(`${what}: say what is left of the two bodies.`);
        break;
      case "HoleFeature":
        told.add(f.id);
        break;
      // Told by what is made with them, or by the outside.
      case "ConstructionPlane":
      case "UnfoldFeature":
      case "RefoldFeature":
      case "BodyTransferFeature":
        break;
      default:
        todo.push(`${what}: say what it makes, with every size.`);
    }
    if (sizes.length === before + 1) lineOf.set(f.id, before);
  }
  if (sizes.length > 9) notes.push(`${sizes.length} lines of sizes: the page has room for 9, and the rest joins the last one.`);
  // Two equal steps say the same: once, with how many there are.
  const times = (line) => sizes.filter((l) => l === line).length;
  const once = [...new Set(sizes)].map((line) => {
    const n = times(line);
    if (n === 1) return line;
    const count = /: (\d+) edges?, as in the picture\.$/.exec(line);
    return count ? line.replace(/: \d+ edges?,/, `: ${n * Number(count[1])} edges,`) : `${n} times: ${line}`;
  });
  return { sizes: once, todo, notes: [...new Set(notes)] };
}

// ---- the file ------------------------------------------------------------------------------------

/** Work a lesson does besides the part, or the way it makes the part. A goal is only about the part. */
const NOT_THE_PART = /\b(inspect|check|drawing|configurations|mass|physical material|flat again|part flat|turn the arm|by spinning)\b/;

/** The lesson's summary when it says what the part is and nothing else, and its title otherwise. */
export function goalOf(lesson) {
  const first = lesson.summary.split(/(?<=\.)\s/)[0];
  if (/^(Build|Make|Hollow|Bend|Wind|Shape|Revolve) /.test(first) && !NOT_THE_PART.test(first)) return { goal: first, notes: [] };
  const thing = /^Capstone: (.+)$/.exec(lesson.title)?.[1];
  const goal = thing ? `Make ${/^[aeiou]/i.test(thing) ? "an" : "a"} ${thing}.` : `Make the part from the lesson "${lesson.title}" again.`;
  return { goal, notes: [thing ? "goal: say a little more about the part." : "goal: say what the part is."] };
}

const round = (x) => (typeof x === "number" ? Math.round(x * 1e4) / 1e4 + 0 : Array.isArray(x) ? x.map(round) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, round(v)])) : x);

/** A lesson's entry. `before`: the one in the file, whose hand-written parts stay. */
export function entryOf(lesson, seen, before) {
  const shape = shapeOf(seen.inspect, seen.holes);
  // A part of a library item can have no holes listed; an empty list says nothing.
  for (const b of shape.bodies) if (!b.holes.length) delete b.holes;
  const { goal, notes } = goalOf(lesson);
  const told = describe(seen, lesson);
  const made = { goal, sizes: told.sizes, tools: toolsOf(lesson, seen), todo: told.todo, notes: [...notes, ...told.notes], shape: round(shape) };
  const hand = before?.by_hand ?? [];
  if (!hand.length) return made;
  for (const key of hand) made[key] = before[key];
  if (hand.includes("sizes")) made.todo = before.todo ?? [];
  if (hand.includes("goal")) made.notes = made.notes.filter((n) => !n.startsWith("goal:"));
  if (hand.includes("sizes")) made.notes = made.notes.filter((n) => n.startsWith("goal:"));
  return { by_hand: hand, ...made };
}

async function main() {
  const only = new Set(process.argv.slice(2));
  const file = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : { lessons: {} };
  const out = { lessons: {}, left_out: {} };
  let failed = 0;
  for (const lesson of loadLessons()) {
    const why = leftOut(lesson);
    if (why) {
      out.left_out[lesson.id] = why;
      continue;
    }
    const before = file.lessons[lesson.id];
    if (only.size && !only.has(lesson.id)) {
      if (before) out.lessons[lesson.id] = before;
      continue;
    }
    try {
      out.lessons[lesson.id] = entryOf(lesson, await measure(lesson), before);
    } catch (err) {
      failed++;
      if (before) out.lessons[lesson.id] = before;
      console.log(`✗ ${lesson.number} ${lesson.id}: ${err.message}`);
    }
  }
  fs.writeFileSync(FILE, `${JSON.stringify(out, null, 1)}\n`);
  const all = Object.values(out.lessons);
  console.log(`${all.length} challenges, ${all.filter((c) => !c.todo.length).length} ready to offer, ${Object.keys(out.left_out).length} lessons left out, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
