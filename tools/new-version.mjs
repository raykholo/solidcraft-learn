// Which lessons a new SolidCraft puts at risk, without playing them all: compares what the lessons, their checks and
// the plugin use in two versions. docs/new-version.md has the steps for release day.
//   node tools/new-version.mjs <old> <new> [--notes FILE|-] [--old-groups FILE] [--new-groups FILE] [--no-designs] [--json]
//   node tools/new-version.mjs --describe <solidcraft-cli> <out.json> [--groups FILE] [--no-designs]
//   node tools/new-version.mjs --used
// <old>, <new>: a solidcraft-cli, or a file --describe wrote, so an old version needn't be downloaded again.
// --notes: the release notes as Markdown. --…groups: SolidCraft's docs/plugin-runtime.md of that version.
// --no-designs: only the descriptions, no small designs. --used: writes content/commands-used.json.
// Exit code 0: nothing sure to break; 1: something is; 2: the comparison itself failed.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { HeadlessSession } from "../presenter/lib/session.mjs";
import {
  FIELDS, REPLY_OF, compareCommands, compareOutputs, compareReplies, groupsFromDoc, hiddenBySlim, listenerReads, makeReport, readDescriptions,
  reportText, scanNotes, skippedBySlim, slimRemarks, termsOf, textsOf, unlisted, usedFile, usedIn,
} from "./lib/command-diff.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const USED = path.join(root, "content/commands-used.json");
const source = (file) => fs.readFileSync(path.join(root, file), "utf8");

const box = (corner, length, width, height) => ({ command: "solid.box", params: { corner, length, width, height, operation: "new" } });

/**
 * Small designs that together show the fields the checks read. Each command is written as a lesson writes it. They are
 * separate, so one that a version can't build doesn't hide the others.
 */
export const DESIGNS = {
  plate: [
    { command: "parameters.add", params: { name: "width", expression: 40, unit: "mm" } },
    { command: "sketch.create", params: { plane: "XY", name: "Plate sketch" } },
    { command: "sketch.rectangle.two_point", params: { p0: [0, 0], p1: [40, 20] } },
    { command: "sketch.dimension", params: { entities: ["l1"], value: "width" } },
    { command: "sketch.circle.center", params: { center: [20, 10], radius: 4 } },
    { command: "sketch.dimension", params: { entities: ["c1"], type: "diameter", value: 8 } },
    { command: "sketch.finish", params: {} },
    { command: "solid.extrude", params: { sketch: { $feature: 1 }, distance: 6, name: "Plate", profiles: [{ point: [2, 2] }] } },
    { command: "material.assign", params: { bodies: ["Body1"], material: "Aluminum" } },
  ],
  curves: [
    { command: "sketch.create", params: { plane: "XZ" } },
    { command: "sketch.line", params: { points: [[0, 0], [20, 0]], infer: false } },
    { command: "sketch.arc.three_point", params: { start: [0, 0], end: [20, 0], through: [10, 10] } },
    { command: "sketch.finish", params: {} },
  ],
  "open sketch": [
    { command: "sketch.create", params: { plane: "XY" } },
    { command: "sketch.line", params: { points: [[0, 0], [20, 0]], infer: false } },
    { command: "sketch.line", params: { points: ["l1.start", [15, 12]], infer: false } },
    { command: "sketch.dimension", params: { entities: ["l1", "l2"], type: "angle", value: 45 } },
  ],
  text: [
    { command: "sketch.create", params: { plane: "XY" } },
    { command: "sketch.text", params: { text: "CAD", at: [0, 0], height: 6 } },
    { command: "sketch.finish", params: {} },
  ],
  holes: [
    box([0, 0, 0], 80, 40, 8),
    { command: "solid.hole", params: { position: [10, 20, 8], diameter: 6, type: "simple" } },
    { command: "solid.hole", params: { position: [28, 20, 8], diameter: 6, type: "counterbore", cb_diameter: 12, cb_depth: 2 } },
    { command: "solid.hole", params: { position: [48, 20, 8], diameter: 4, type: "countersink", cs_diameter: 8, cs_angle: 90 } },
    { command: "solid.hole", params: { position: [68, 20, 8], thread: "M4" } },
  ],
  planes: [{ command: "construct.plane.at_angle", params: { base: "XY", axis: "X", angle: 45 } }],
  "rolled back": [
    box([0, 0, 0], 30, 20, 6),
    { command: "solid.fillet", params: { edges: [[0, 0, 3]], radius: 2 } },
    { command: "timeline.roll_to", params: { feature: { $feature: "2" } } },
  ],
  configurations: [
    { command: "parameters.add", params: { name: "width", expression: 60, unit: "mm" } },
    { command: "solid.box", params: { length: "width", width: 30, height: 6 } },
    { command: "solid.fillet", params: { edges: [[0, 0, 3]], radius: 2 } },
    { command: "config.table", params: {} },
    { command: "config.row", params: { name: "Single" } },
    { command: "config.column", params: { param: "width" } },
    { command: "config.column", params: { feature: { $feature: 2 } } },
    { command: "config.row", params: { name: "Single", values: { "param:width": "50 mm", "suppress:$feature:2": true } } },
    { command: "config.activate", params: { row: "Single" } },
  ],
  assembly: [
    box([-20, -20, 0], 40, 40, 4),
    box([0, 0, 4], 16, 4, 3),
    { command: "component.from_bodies", params: { bodies: ["Body1", "Body2"] } },
    { command: "occurrence.ground", params: { occurrence: "Body1", grounded: true } },
    { command: "joint.as_built", params: { type: "revolute", a: "Body1", b: "Body2", at: { point: [0, 0, 4], z: [0, 0, 1], x: [1, 0, 0] }, name: "Pivot" } },
    { command: "joint.drive", params: { joint: "Pivot", value: 30 } },
    { command: "explode.create", params: { name: "Lift", scale: 1 } },
    { command: "explode.show", params: { view: "Lift" } },
  ],
  overlap: [
    box([-15, -15, 0], 30, 30, 8),
    { command: "component.from_bodies", params: { bodies: ["Body1"] } },
    { command: "solid.cylinder", params: { base: [0, 0, -2], diameter: 10.4, height: 12, operation: "new" } },
    { command: "component.from_bodies", params: { bodies: ["Body2"] } },
  ],
  "sheet metal": [{ command: "sheet.manage_rules", params: { name: "Bracket stock", thickness: "2 mm", bend_radius: "3 mm", k_factor: "0.5", active: true } }],
  drawing: [
    box([0, 0, 0], 240, 16, 4),
    { command: "drawing.create", params: { name: "Bar drawing", standard_views: true } },
    { command: "drawing.open", params: { drawing: "Bar drawing" } },
    { command: "drawing.dimension.add", params: { view: { $view: "Above Front" }, kind: { overall: { body: "Body1", direction: "vertical" } } } },
    { command: "drawing.view.break", params: { view: { $view: "Front" }, angle_rad: Math.PI / 2, breaks: [{ start: -200, end: -40, gap_mm: 8 }] } },
    { command: "drawing.sheet.set", params: { sheet: "Sheet 1", title_block_overrides: { title: "Long bar", identification_number: "BAR-049" } } },
  ],
};

function output(cli, args) {
  const r = spawnSync(cli, args, { encoding: "utf8", maxBuffer: 1 << 29 });
  if (r.error) throw new Error(`${cli}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${path.basename(cli)} ${args.join(" ")} failed (${r.status}): ${r.stderr.trim().slice(0, 400)}`);
  return r.stdout;
}

/** The command list of a version, with the schemas; a version without --schemas is asked for each command we use. */
function commandsOf(cli, used) {
  try {
    return JSON.parse(output(cli, ["commands", "--schemas"]));
  } catch (first) {
    const plain = JSON.parse(output(cli, ["commands"]));
    if (!Array.isArray(plain)) throw first;
    return plain.map((c) => {
      if (!used.commands[c.id]) return c;
      const { input, output: reply } = JSON.parse(output(cli, ["commands", "--id", c.id]));
      return { ...c, input, output: reply };
    });
  }
}

/** One version as data: { version, commands, replies: { design: snapshot }, failed: { design: message }, designs, groups }. */
async function describe(cli, used, { designs, groups }) {
  const version = output(cli, ["--version"]).match(/\d+\.\d+\.\d+[\w.+-]*/)?.[0] ?? "unknown";
  const reads = new Set(Object.values(REPLY_OF));
  // Only the replies we read keep their schema; all of them together take many megabytes.
  const commands = commandsOf(cli, used).map(({ output: reply, icon, shortcut, enabled, state, disabled_reason, ...c }) => (reads.has(c.id) ? { ...c, output: reply } : c));
  const replies = {};
  const failed = {};
  if (designs) {
    for (const [name, actions] of Object.entries(DESIGNS)) {
      const session = new HeadlessSession({ cli });
      try {
        session.queue(actions);
        replies[name] = await session.snapshot({ overlaps: name === "overlap" });
      } catch (e) {
        failed[name] = e.message;
      }
    }
  }
  // The designs themselves go along: a file saved before one was changed must not be compared with the new one.
  return { version, commands, replies, failed, designs: designs ? DESIGNS : false, groups };
}

const readGroups = (file) => {
  if (!file) return null;
  const groups = groupsFromDoc(fs.readFileSync(file, "utf8"));
  if (!groups) throw new Error(`${file} has no table of permission groups; it should be SolidCraft's docs/plugin-runtime.md`);
  return groups;
};

async function side(from, used, { designs, groups }) {
  if (!from.endsWith(".json")) return describe(from, used, { designs, groups });
  const saved = JSON.parse(fs.readFileSync(from, "utf8"));
  if (!Array.isArray(saved.commands)) throw new Error(`${from} isn't a file --describe wrote`);
  return { ...saved, groups: groups ?? saved.groups };
}

/**
 * The designs only one version builds: a finding when the new one can't, else a gap in the comparison. `replies` are those
 * of designs that are the same on both sides.
 */
function compareBuilds(used, before, after, known) {
  const findings = [];
  const unchecked = [];
  const names = Object.keys(DESIGNS);
  const same = names.filter((name) => JSON.stringify(before.designs[name]) === JSON.stringify(after.designs[name]));
  if (same.length < names.length) unchecked.push(`the small designs ${names.filter((n) => !same.includes(n)).join(", ")}: they changed since one of the files was written; write it again with --describe`);
  for (const name of same) {
    const message = after.failed[name];
    if (before.failed[name]) unchecked.push(`the small design "${name}": ${before.version} doesn't build it (${before.failed[name].slice(0, 160)})`);
    else if (message) {
      const command = message.match(/^([a-z][a-z0-9_.]*) failed at step/)?.[1] ?? "the small design";
      if (known.some((f) => f.command === command && f.level === "sure")) {
        unchecked.push(`the replies of the small design "${name}": ${after.version} doesn't build it, because of ${command} (above)`);
        continue;
      }
      const at = (used.commands[command]?.calls ?? []).flatMap((c) => c.at).filter((p) => p.includes("/"));
      findings.push({ level: "sure", kind: "design-fails", command, at: at.length ? [...new Set(at)] : ["tools"], proof: "replay", say: `our small design "${name}" is no longer built, and these steps use the same command: ${message.slice(0, 240)}` });
    }
  }
  const replies = (side) => Object.fromEntries(Object.entries(side.replies).filter(([name]) => same.includes(name)));
  return { findings, unchecked, before: replies(before), after: replies(after) };
}

function compare(lessons, used, before, after, { notes, cli }) {
  const [old, now] = [before, after].map((s) => readDescriptions(s.commands, s.groups));
  const rust = source("plugin/learn-src/src/lib.rs");
  const manifests = ["plugin/learn/plugin.json", "plugin/learn/plugin.next.json"].map((f) => JSON.parse(source(f)));
  const granted = manifests.flatMap((m) => m.runtime?.permissions?.command_groups ?? []);
  const unchecked = [];

  const listener = listenerReads(rust);
  if (!listener) unchecked.push("which reads the panel's own check runs: lib.rs no longer has its READS list where we look");
  const commands = compareCommands(used, old, now, { texts: textsOf(lessons), listener: listener ?? [], granted, manifest: manifests[0].runtime.commands });
  const findings = [...commands.findings];
  const remarks = [...commands.remarks];
  unchecked.push(...commands.unknown);
  const skipped = skippedBySlim(source("plugin/learn-src/src/slim.rs"));
  if (!skipped.design.length || !skipped.sketch.length) unchecked.push("what slim.rs passes over: it no longer has its lists where we look");
  for (const path of hiddenBySlim(skipped)) remarks.push(`slim.rs passes over a name in ${path}, which a check reads; the panel never sees it`);

  const both = before.designs && after.designs;
  if (both) {
    const builds = compareBuilds(used, before, after, findings);
    const replies = compareReplies(lessons, builds.before, builds.after);
    findings.push(...builds.findings, ...replies.findings);
    // What no design showed, the replies' own descriptions may still tell.
    findings.push(...compareOutputs(lessons, old, now, replies.unseen));
    remarks.push(...slimRemarks(builds.before, builds.after, skipped));
    unchecked.push(...builds.unchecked);
    const rare = new Set(FIELDS.filter((f) => f.rare).map((f) => f.path));
    const described = FIELDS.filter((f) => f.described).map((f) => f.path);
    unchecked.push(`only by the replies' descriptions, since no replay shows them: ${described.join(", ")}`);
    const missed = replies.unseen.filter((p) => !rare.has(p) && !described.includes(p));
    if (missed.length) unchecked.push(`fields no small design of ${before.version} shows: ${missed.join(", ")}`);
    if (replies.unseen.some((p) => rare.has(p))) unchecked.push(`fields that are only there now and then: ${replies.unseen.filter((p) => rare.has(p)).join(", ")}`);
  } else {
    findings.push(...compareOutputs(lessons, old, now));
    unchecked.push("the replies themselves (units, types, values): no small design was built in both versions");
  }

  const told = (s, id) => s.get(id)?.effect.sure;
  const quiet = (listener ?? []).filter((id) => old.has(id) && !(told(old, id) && told(now, id)));
  if (quiet.length) unchecked.push(`read or edit: solidcraft-cli doesn't say it for ${quiet.join(", ")}; npm run plugin:test does`);
  if (!before.groups || !after.groups) unchecked.push("permission groups: give --old-groups and --new-groups, or run npm run plugin:test, which refuses a package that lacks one");
  const prose = Object.keys(used.commands).filter((id) => old.has(id) && now.has(id) && !(old.get(id).typed && now.get(id).typed));
  if (prose.length) unchecked.push(`only by their wording, since they have no schema in both versions: ${prose.join(", ")}`);
  if ([old, now].some((s) => ![...s.values()].some((c) => c.ribbon))) unchecked.push("buttons: a command list says nothing about the ribbon");
  const refused = Object.keys(used.commands).filter((id) => old.get(id)?.refuses);
  for (const id of refused) unchecked.push(`part of what we give ${id}: ${before.version} already refuses it by its own schema (${old.get(id).refuses})`);
  const unreadable = Object.keys(used.commands).filter((id) => old.get(id)?.unreadable || now.get(id)?.unreadable);
  if (unreadable.length) unchecked.push(`the values we give, since the schema can't be read: ${unreadable.join(", ")}`);
  const lacking = ["plugin/learn-src/src/lib.rs", "presenter/lib/session.mjs"].flatMap((f) => unlisted(source(f), used, old));
  if (lacking.length) unchecked.push(`our sources name ${[...new Set(lacking)].join(", ")}, which the tables in tools/lib/command-diff.mjs lack`);
  if (!fs.existsSync(USED) || fs.readFileSync(USED, "utf8") !== usedFile(used)) remarks.push("content/commands-used.json is older than the lessons; node tools/new-version.mjs --used writes it again");

  let lines = [];
  if (notes === null) unchecked.push("the release notes: give --notes");
  else lines = scanNotes(notes, termsOf(lessons, used, old), [...old.values(), ...now.values()].flatMap((c) => [c.label, ...(c.ribbon ?? []).map((p) => p.label ?? "")]));

  return makeReport({ lessons, findings, remarks, notes: lines, unchecked, sides: { before: before.version, after: after.version }, cli });
}

function options(argv) {
  const values = { "--notes": null, "--groups": null, "--old-groups": null, "--new-groups": null };
  const flags = { "--json": false, "--no-designs": false, "--used": false, "--describe": false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] in values) {
      if (argv[i + 1] === undefined) throw new Error(`${argv[i]} needs a file`);
      values[argv[i]] = argv[++i];
    } else if (argv[i] in flags) flags[argv[i]] = true;
    else if (argv[i].startsWith("--")) throw new Error(`unknown option ${argv[i]}`);
    else rest.push(argv[i]);
  }
  return { ...values, ...flags, rest };
}

const USAGE = `usage: node tools/new-version.mjs <old> <new> [--notes FILE|-] [--old-groups FILE] [--new-groups FILE] [--no-designs] [--json]
       node tools/new-version.mjs --describe <solidcraft-cli> <out.json> [--groups FILE] [--no-designs]
       node tools/new-version.mjs --used`;

async function main(argv) {
  const o = options(argv);
  const lessons = loadLessons();
  const used = usedIn(lessons);
  const designs = !o["--no-designs"];
  if (o["--used"]) {
    fs.writeFileSync(USED, usedFile(used));
    console.log(`content/commands-used.json: ${Object.keys(used.commands).length} commands in ${lessons.length} lessons`);
    return 0;
  }
  if (o.rest.length !== 2) {
    console.error(USAGE);
    return 2;
  }
  const [first, second] = o.rest;
  if (o["--describe"]) {
    const d = await describe(first, used, { designs, groups: readGroups(o["--groups"]) });
    fs.writeFileSync(second, `${JSON.stringify(d)}\n`);
    console.log(`${second}: SolidCraft ${d.version}, ${d.commands.length} commands, ${Object.keys(d.replies).length} of ${designs ? Object.keys(DESIGNS).length : 0} small designs`);
    for (const [name, message] of Object.entries(d.failed)) console.log(`  not built: ${name}: ${message.slice(0, 200)}`);
    return 0;
  }
  const notes = o["--notes"] === null ? null : fs.readFileSync(o["--notes"] === "-" ? 0 : o["--notes"], "utf8");
  const before = await side(first, used, { designs, groups: readGroups(o["--old-groups"]) });
  const after = await side(second, used, { designs, groups: readGroups(o["--new-groups"]) });
  const report = compare(lessons, used, before, after, { notes, cli: second.endsWith(".json") ? undefined : second });
  process.stdout.write(o["--json"] ? `${JSON.stringify(report, null, 2)}\n` : reportText(report));
  return report.exit;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    console.error(`new-version: ${e.message}`);
    process.exitCode = 2;
  }
}
