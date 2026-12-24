#!/usr/bin/env node
// Writes content/index.json, which the panel's search reads instead of the lessons:
//
//   node tools/index-lessons.mjs
//
// For each lesson: its topics, the commands it uses with the step that shows each best, its minutes, and the words
// people type. Then the single steps worth finding: one for each command, for each new term, and for a few jobs with
// no command in the lesson (SHOWN). The same lessons always give the same file; test/search.test.mjs compares them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConcepts, loadLessons } from "../presenter/lib/lessons.mjs";
import { normal } from "../presenter/lib/search.mjs";

export const FILE = fileURLToPath(new URL("../content/index.json", import.meta.url));

/** What the choice above the list offers, in this order. The plugin and its two manifests have the same names. */
export const TOPICS = {
  sketch: "Sketching", solid: "Solid shapes", holes: "Holes and screws", patterns: "Copies and patterns",
  sheet: "Bent sheet metal", surfaces: "Thin surfaces", assembly: "Parts that fit", drawing: "Drawings on paper",
  frames: "Tube frames", parameters: "Named sizes", projects: "Projects",
};

// Command: the name on its button (docs/ui-reference.md, else the registry's label), its topic, and everyday words.
const TOOLS = {
  "sketch.create": ["New Sketch", "sketch", "start draw plane sheet begin"],
  "sketch.finish": ["Finish Sketch", "sketch", "close end done exit"],
  "sketch.line": ["Line", "sketch", "straight draw"],
  "sketch.rectangle.two_point": ["Rectangle", "sketch", "square box draw"],
  "sketch.rectangle.rounded": ["Rounded Rectangle", "sketch", "square round corner"],
  "sketch.circle.center": ["Circle", "sketch", "round draw disk ring"],
  "sketch.arc.three_point": ["3-Point Arc", "sketch", "curve bend bow round"],
  "sketch.arc.tangent": ["Tangent Arc", "sketch", "curve smooth bend"],
  "sketch.polygon.inscribed": ["Inscribed Polygon", "sketch", "hexagon six sides hex nut wrench"],
  "sketch.slot.center_to_center": ["Center to Center Slot", "sketch", "long hole groove oval"],
  "sketch.text": ["Text", "sketch", "letters words name label write font"],
  "sketch.dimension": ["Dimension", "sketch", "size measure length width exact number"],
  "sketch.move_point": ["Drag a point", "sketch", "move pull loose"],
  "sketch.trim": ["Trim", "sketch", "cut remove erase piece"],
  "sketch.offset": ["Offset", "sketch", "outline parallel border wall"],
  "sketch.fillet": ["Sketch Fillet", "sketch", "round corner"],
  "sketch.pattern.circular": ["Circular pattern in a sketch", "patterns", "copy repeat ring around"],
  "sketch.constraint.tangent": ["Tangent", "sketch", "smooth touch constraint"],
  "sketch.constraint.equal": ["Equal", "sketch", "same length match constraint"],
  "sketch.constraint.parallel": ["Parallel", "sketch", "same direction constraint"],
  "sketch.constraint.perpendicular": ["Perpendicular", "sketch", "right angle square ninety constraint"],
  "sketch.constraint.fix": ["Fix/Unfix", "sketch", "lock pin hold constraint"],
  "sketch.constraint.symmetry": ["Symmetry", "sketch", "mirror middle center constraint"],
  "sketch.constraint.horizontal": ["Horizontal", "sketch", "level flat constraint"],
  "sketch.constraint.vertical": ["Vertical", "sketch", "upright straight constraint"],
  "solid.extrude": ["Extrude", "solid", "thickness thick pull raise height solid 3d cut"],
  "solid.revolve": ["Revolve", "solid", "spin turn round lathe axis"],
  "solid.sweep": ["Sweep", "solid", "pipe tube handle follow path wire"],
  "solid.loft": ["Loft", "solid", "blend between shapes transition"],
  "solid.box": ["Box", "solid", "block cube"],
  "solid.cylinder": ["Cylinder", "solid", "rod pin post round"],
  "solid.sphere": ["Sphere", "solid", "ball round"],
  "solid.cone": ["Cone", "solid", "point tip funnel"],
  "solid.fillet": ["Fillet", "solid", "round edge rounded smooth corner radius soften"],
  "solid.chamfer": ["Chamfer", "solid", "bevel slanted edge angled corner flat"],
  "solid.combine": ["Combine", "solid", "join merge glue subtract cut overlap together"],
  "solid.shell": ["Shell", "solid", "hollow empty container thin wall open"],
  "solid.hole": ["Hole", "holes", "drill bore"],
  "solid.thread": ["Thread", "holes", "screw bolt external lid"],
  "solid.coil": ["Coil", "solid", "spring spiral helix wind"],
  "solid.mirror": ["Mirror", "patterns", "copy flip other side reflect symmetry"],
  "solid.pattern.rectangular": ["Pattern", "patterns", "copy repeat row grid rectangular array many"],
  "solid.pattern.circular": ["Circular Pattern", "patterns", "copy repeat ring around polar array"],
  "solid.pattern.path": ["Pattern on Path", "patterns", "copy repeat along curve line"],
  "solid.move": ["Move / Copy", "patterns", "duplicate shift slide rotate turn position"],
  "solid.scale": ["Scale", "solid", "bigger smaller resize shrink enlarge"],
  "solid.draft": ["Draft", "solid", "slope lean taper wall mold"],
  "solid.split_body": ["Split Body", "solid", "cut halve half divide two"],
  "solid.press_pull": ["Press Pull", "solid", "longer push stretch lengthen"],
  "solid.offset_face": ["Offset Face", "solid", "thicker wall thicken"],
  "face.delete": ["Delete Face", "solid", "remove close fill hole heal"],
  "solid.rib": ["Rib", "solid", "stiff strong brace support"],
  "solid.web": ["Web", "solid", "stiff strong brace support ribs"],
  "construct.plane": ["Plane", "solid", "offset level higher sheet construction"],
  "construct.plane.at_angle": ["Plane at Angle", "solid", "tilt slanted sloped construction"],
  "plastic.boss": ["Boss", "holes", "screw post standoff plastic"],
  "plastic.lip": ["Lip", "solid", "lid edge case cover plastic"],
  "plastic.snap_fit": ["Snap Fit", "solid", "clip hook click lid plastic"],
  "surface.extrude": ["Surface Extrude", "surfaces", "skin thin sheet"],
  "surface.extend": ["Extend", "surfaces", "longer grow surface"],
  "surface.thicken": ["Thicken", "surfaces", "thickness skin solid"],
  "surface.patch": ["Patch", "surfaces", "close fill cap opening"],
  "surface.stitch": ["Stitch", "surfaces", "sew join solid"],
  "sheet.flange": ["Flange", "sheet", "metal side bracket"],
  "sheet.path_flange": ["Path Flange", "sheet", "bend flap profile metal"],
  "sheet.tab": ["Tab", "sheet", "ear extend flat metal"],
  "sheet.hem": ["Hem", "sheet", "fold over edge safe metal"],
  "sheet.fold": ["Fold", "sheet", "bend line metal"],
  "sheet.unfold": ["Unfold", "sheet", "flat pattern flatten laser metal"],
  "sheet.refold": ["Refold", "sheet", "bend back metal"],
  "sheet.manage_rules": ["Sheet Rules", "sheet", "metal thickness bend radius"],
  "frame.member": ["Frame Member", "frames", "tube pipe beam profile weld steel"],
  "frame.trim": ["Trim/Extend", "frames", "tube cut corner miter weld"],
  "frame.end_cap": ["End Cap", "frames", "tube close cover plug weld"],
  "frame.gusset": ["Gusset", "frames", "stiff triangle plate corner brace weld"],
  "component.from_bodies": ["From Bodies", "assembly", "component part separate assembly"],
  "component.mirror": ["Mirror Components", "assembly", "copy part flip"],
  "occurrence.ground": ["Ground", "assembly", "hold still fix part"],
  "joint.create": ["Joint", "assembly", "connect attach parts place"],
  "joint.as_built": ["As-Built Joint", "assembly", "hinge pivot connect turn parts"],
  "joint.drive": ["Drive Joints", "assembly", "move swing animate motion rotate"],
  "joint.gear": ["Gear joint", "assembly", "gears link ratio turn"],
  "gear.insert": ["Insert Gear", "assembly", "gears teeth wheel cog"],
  "inspect.interference": ["Interference", "assembly", "overlap collide clash check fit"],
  "inspect.clearance": ["Clearance", "assembly", "gap distance room check fit measure"],
  "explode.create": ["Exploded View", "assembly", "apart separate pull show"],
  "explode.show": ["Show an exploded view", "assembly", "apart together collapse"],
  "parts.fastener": ["Fastener (screw, nut)", "holes", "bolt washer standard library"],
  "parts.resize": ["Resize Part", "holes", "screw bolt longer size change"],
  "material.assign": ["Material", "solid", "weight mass steel aluminum plastic heavy density"],
  "assembly.bom": ["Bill of Materials", "drawing", "parts list count"],
  "config.table": ["Config Table", "parameters", "configuration version variant sizes"],
  "config.column": ["Configuration column", "parameters", "variant sizes table"],
  "config.row": ["Configuration row", "parameters", "variant version table"],
  "config.activate": ["Switch configuration", "parameters", "variant version sizes activate"],
  "parameters.add": ["Add a parameter", "parameters", "variable name number formula"],
  "parameters.change": ["Parameters", "parameters", "change size number edit variable"],
  "timeline.edit": ["Edit a step in History", "parameters", "change fix size undo later"],
  "timeline.redefine": ["Change a finished step", "parameters", "edit fix size history"],
  "timeline.roll_to": ["Roll back History", "parameters", "earlier time marker undo"],
  "drawing.create": ["Create Drawing", "drawing", "paper blueprint plan print views pdf"],
  "drawing.dimension.add": ["Dimension on a drawing", "drawing", "size measure length paper"],
  "drawing.view.section": ["Section View", "drawing", "inside cut paper"],
  "drawing.view.detail": ["Detail View", "drawing", "enlarge zoom small paper"],
  "drawing.view.break": ["Break View", "drawing", "shorten long paper"],
  "drawing.sheet.set": ["Title block", "drawing", "name paper sheet date"],
  "drawing.table.add": ["Parts List", "drawing", "table bom count paper"],
  "drawing.balloon.add": ["Balloon", "drawing", "number label part paper"],
};
// Reads, view commands, and what only comes along with another: nobody looks for the step that uses one.
const QUIET = /^(document\.inspect|drawing\.open|view\.)/;

// Jobs whose step runs no command: lesson/step, name, topic, everyday words.
const SHOWN = [
  ["look-around/orbit", "Turn the view", "solid", "rotate orbit look around camera mouse"],
  ["look-around/zoom", "Zoom", "solid", "closer bigger smaller wheel camera view"],
  ["look-around/slide", "Slide the view", "solid", "pan move camera"],
  ["look-around/home", "Home view", "solid", "lost back reset camera find"],
  ["first-part/save", "Save", "solid", "file keep store"],
  ["first-part/print", "Make a print file", "solid", "3d printer export stl 3mf slicer"],
  ["shell-hole/look-inside", "Look inside a part", "solid", "section cut view inside"],
];

// More everyday words for a new term, by its id in concepts.json.
const TERMS = {
  counterbore: "screw head sink recess", "tapped-hole": "thread screw bolt m4", "cosmetic-thread": "screw bolt",
  "screw-clearance": "bolt hole loose size", "modeled-external-thread": "screw bolt rod", "fastener-nut": "bolt screw hex",
  "engraved-lettering": "text carve letters", "raised-lettering": "text emboss letters", "variable-radius-fillet": "round edge",
  "edge-flange": "bend up side wall bracket", "sheet-unfold": "flat bend metal", "flat-pattern": "laser bend metal", "revolute-joint": "hinge pivot turn",
  "grounded-component": "hold still fix", "body-copy": "duplicate", "body-rotation": "turn", "body-translation": "move slide",
  pocket: "recess cut deep", cut: "remove material notch", "degrees-of-freedom": "loose blue",
  "rollback-marker": "history undo", "screw-boss": "post standoff", rabbet: "glass step groove",
};

// Topics a lesson belongs to though no command says so.
const ALSO = {
  "look-around": ["solid"], "first-sketch": ["sketch"], "pin-it-down": ["sketch"], "edit-history": ["parameters"], "first-part": ["solid", "projects"],
  "threaded-holes": ["holes"], fasteners: ["holes"], "coils-and-threads": ["holes"], "config-suppression": ["parameters"], "assembly-patterns": ["patterns", "assembly"],
  "assembly-drawing": ["drawing"], "capstone-jar-lid": ["holes"], "capstone-bottle-cap": ["holes"],
};

const project = (lesson) => lesson.id.startsWith("capstone-");
const own = (step) => [...new Set((step.demo ?? []).map((a) => a.command).filter((c) => c && !QUIET.test(c)))];
// In twenties of words: a few more don't make a step harder to read.
const length = (step) => Math.floor((step.task ?? "").split(/\s+/).length / 20);

/** Of steps that use a command: the one that is about nothing else, that explains it, and that says it shortest. */
function plainest(command, steps) {
  const cost = ({ step }) => [own(step).length > 1 ? 1 : 0, step.introduces?.length ? 0 : 1, length(step)];
  return steps.filter(({ step }) => own(step).includes(command))
    .toSorted((a, b) => cost(a).map((c, i) => c - cost(b)[i]).find((d) => d) ?? a.index - b.index)[0];
}

/** Every different word of these texts, as the search compares them, in order. `not` leaves out words listed elsewhere. */
function wordsOf(texts, not = "") {
  const known = new Set(normal(not));
  return [...new Set(texts.flatMap(normal))].filter((w) => !known.has(w)).join(" ");
}

export function buildIndex(lessons = loadLessons(), concepts = loadConcepts()) {
  const term = new Map(concepts.map((c) => [c.id, c.term]));
  const first = new Map(); // command -> { lesson, index }, where someone meets it
  const uses = new Map();
  for (const lesson of lessons) {
    const steps = lesson.steps.map((step, index) => ({ step, index }));
    const tools = {};
    for (const command of [...new Set(lesson.steps.flatMap(own))].sort()) {
      if (!TOOLS[command]) throw new Error(`lesson ${lesson.id} uses ${command}: give it a name, a topic and everyday words in TOOLS, tools/index-lessons.mjs`);
      const best = plainest(command, steps);
      tools[command] = best.index + 1;
      // A step with several commands gives way to a later lesson's step about this one alone: not to a project's, which
      // explains little, nor to one of a lesson that waits for a newer SolidCraft.
      const before = first.get(command);
      if (!before || (before.shared && own(best.step).length === 1 && !project(lesson) && !lesson.host_needs)) first.set(command, { lesson, index: best.index, shared: own(best.step).length > 1 });
    }
    uses.set(lesson.id, tools);
  }

  const taught = (lesson) => Object.keys(uses.get(lesson.id)).filter((c) => first.get(c).lesson === lesson);
  const about = lessons.map((lesson) => {
    const tools = uses.get(lesson.id);
    // Nearly every lesson has a sketch and a solid, and many a hole: those are topics only of the lessons that teach
    // them. A project also has what makes it one of a kind.
    const passing = project(lesson) ? ["sketch", "solid"] : ["sketch", "solid", "holes", "patterns", "parameters"];
    const topics = new Set([...(ALSO[lesson.id] ?? []), ...(project(lesson) ? ["projects"] : []),
      ...(project(lesson) ? [] : taught(lesson).map((c) => TOOLS[c][1])), ...Object.keys(tools).map((c) => TOOLS[c][1]).filter((t) => !passing.includes(t))]);
    if (!topics.size) topics.add("solid");
    const terms = lesson.steps.flatMap((s) => s.introduces ?? []);
    const words = wordsOf([...taught(lesson).flatMap((c) => [TOOLS[c][0], TOOLS[c][2]]), ...terms.flatMap((c) => [term.get(c), TERMS[c] ?? ""])], lesson.title);
    const rest = [lesson.summary, ...Object.keys(tools).map((c) => TOOLS[c][0])];
    return {
      number: lesson.number, id: lesson.id, title: lesson.title, minutes: lesson.estimated_minutes,
      topics: Object.keys(TOPICS).filter((t) => topics.has(t)), tools, words, about: wordsOf(rest, `${lesson.title} ${words}`),
    };
  });

  const steps = [];
  const add = (name, lesson, index, topic, words) => steps.push({ name, lesson: lesson.number, step: index + 1, topic, words: wordsOf([words], name) });
  for (const [command, [name, topic, words]] of Object.entries(TOOLS)) {
    const at = first.get(command);
    if (at) add(name, at.lesson, at.index, topic, words);
  }
  for (const [place, name, topic, words] of SHOWN) {
    const [id, step] = place.split("/");
    const lesson = lessons.find((l) => l.id === id);
    const index = lesson?.steps.findIndex((s) => s.id === step) ?? -1;
    if (index < 0) throw new Error(`there is no step ${place}: mend SHOWN in tools/index-lessons.mjs`);
    add(name, lesson, index, topic, words);
  }
  const names = new Set(steps.map((s) => s.name.toLowerCase()));
  for (const [at, lesson] of lessons.entries()) {
    const { topics } = about[at];
    for (const [index, step] of lesson.steps.entries()) {
      // A new word belongs to what its step does, if the lesson is about that. The first step of a lesson on tube frames
      // draws a sketch, and its word is still one of tube frames.
      const command = own(step).at(-1);
      const topic = command && topics.includes(TOOLS[command][1]) ? TOOLS[command][1] : project(lesson) ? "projects" : topics[0];
      for (const id of step.introduces ?? []) {
        if (names.has(term.get(id).toLowerCase())) continue;
        add(term.get(id), lesson, index, topic, TERMS[id] ?? "");
      }
    }
  }
  steps.sort((a, b) => a.lesson - b.lesson || a.step - b.step);
  return { note: "Written by tools/index-lessons.mjs from the lessons. Run npm run index after a change to them.", topics: TOPICS, lessons: about, steps };
}

/** One lesson or step on a line, so a change shows as the lines it touches. */
export function text(index) {
  const list = (items) => `[\n${items.map((i) => `    ${JSON.stringify(i)}`).join(",\n")}\n  ]`;
  return `{\n  "note": ${JSON.stringify(index.note)},\n  "topics": ${JSON.stringify(index.topics)},\n  "lessons": ${list(index.lessons)},\n  "steps": ${list(index.steps)}\n}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const index = buildIndex();
  fs.writeFileSync(FILE, text(index));
  console.log(`✓ content/index.json: ${index.lessons.length} lessons, ${index.steps.length} single steps`);
}
