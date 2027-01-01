// Makes the picture of every step that asks for one (`picture` in the lesson): the toolbar button to click,
// outlined, over the design as it looks when the step is done. The next build shows it on the step's page.
//   node tools/step-pictures.mjs [--port 7935] [lesson-id[/step-id] ...]
// Needs a SolidCraft window of 1366 x 768 points at twice the pixels, started with --control and an empty profile
// (WINIT_X11_SCALE_FACTOR=2 on a virtual screen of 2732 x 1536), and Python's PIL. For a new SolidCraft version,
// run it again: the app says where its buttons are.
//
// picture: {
//   "button":  the handle to outline (ui.handles), or a command id; default: points_at, else the demo's first
//              command. false: no button.
//   "part":    "design" (default) | "axes" (the axis view) | "bar" (the bottom bar) | "history" (that bar over the design) | "panel" (the box on
//              the right) | "title" (the row at the top) | false
//   "rings":   points to circle: {"sketch": [x, y]} | {"world": [x, y, z]} | {"plane": "XY"} | {"handle": "nav:slot:fit"}, with "dx" that many points beside it | {"history": 2}: that icon; 2.5: the marker after it
//              | {"screen": [x, y]}: that point of the window. For a drawing sheet, which always lies in the same place:
//              "world" goes by the 3D camera, and that knows nothing of the sheet
//   "numbers": which lines of `do` the button and the rings belong to (default 1, 2, 3 ...)
//   "zoom":    how much room around the design; more shows it smaller (default 1)
//   "center":  the point in the middle, written like a ring, instead of the design's middle
//   "view":    a view to turn to first
//   "turn":    degrees to turn the design around its upright axis, after that
//   "when":    "after" (default) | "before" the step's demo | "then": as the demo gets to the "then" command
//   "file":    a picture from tools/pictures instead of all this
//   "beside":  {"file", "ring": [x, y] from 0 to 1}: a second picture next to this one, for a button that looks
//              different elsewhere
//   "of":      the id of a later step whose result to show, for a step that only talks about it
//   "tab":     the toolbar tab the button is on, when it isn't the one open
//   "menu":    [handle, dx, dy]: click there first; the button is then a row of the menu that opens
//              ("dropdown:<command id>"), shown under what was clicked
//   "then":    a second button to click afterwards, shown beside the first, as it is when the demo gets
//              to that command
//   "open":    a command whose window to open over the design, to ring something in it
//   "field":   with "open": the row of that window to click first, for the sheets it then offers
//   "box":     ["Direction", "Quantity"]: instead of a button, these rows of the step's own window, outlined. The
//              step's feature is opened again for it, so the rows show what the demo filled in
//   "width":   how many points of the window the design part shows (default 330)
//
// A tool in a menu, one under Create in the Model tab, one in the Assemble tab, and one behind the arrow
// beside Rectangle (Create, in a sketch):
//   "menu": ["panel:MODEL:CREATE"], "button": "dropdown:solid.loft"
//   "tab": "ASSEMBLE", "button": "joint.as_built"
//   "menu": ["sketch.rectangle.two_point", 20, 24], "button": "dropdown:sketch.rectangle.center"
// }
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { connectToApp } from "../presenter/lib/control.mjs";
import { AppSession } from "../presenter/lib/session.mjs";
import { copyDrawn } from "./drawn-pictures.mjs";

// THEME=light makes the pictures for the light theme: start SolidCraft with it, and the files get .light.png.
const LIGHT = process.env.THEME === "light" ? ".light" : "";
const args = process.argv.slice(2);
const port = args[0] === "--port" ? Number(args.splice(0, 2)[1]) : undefined;
const only = args;
const out = new URL("../plugin/learn/pictures/steps/", import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "learn-steps-"));
const c = await connectToApp({ port });
// Turned on only when it changes, so it goes by way of the other one.
for (const theme of LIGHT ? ["dark", "light"] : ["light", "dark"]) { await c.call("ui.prefs", { theme }); await new Promise((r) => setTimeout(r, 800)); }
const s = new AppSession();
s.client = c;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wanted = (lesson, step) => !only.length || only.includes(lesson.id) || only.includes(`${lesson.id}/${step.id}`);

// Where the design is drawn: between the panels, above the bottom bar.
const CANVAS = { x: 660, y: 420 };
const handles = async () => new Map((await c.call("ui.handles", {})).map((h) => [h.name, [h.x, h.y]]));
const shot = async (name) => { const f = path.join(tmp, name); await sleep(350); await c.call("ui.screenshot", { path: f }); return f; };

async function place(target) {
  // 2 is the second icon, 2.5 the marker right after it.
  if (target.history) {
    const icon = [...(await handles())].filter(([name]) => name.startsWith("timeline:"))[Math.floor(target.history) - 1]?.[1];
    return icon && [icon[0] + (target.history % 1 ? 24 : 0), icon[1]];
  }
  if (target.handle) {
    const at = (await handles()).get(target.handle);
    return at && [at[0] + (target.dx ?? 0), at[1]];
  }
  if (target.screen) return target.screen;
  if (target.world) return (await c.call("ui.worldToScreen", { points: [target.world] }))[0];
  const p = await c.call("ui.at", target).catch(() => null);
  if (!p) return null;
  return Array.isArray(p) ? p : [p.x, p.y];
}

// Where each part of the window is, and how much of it to show, in points.
const PARTS = { axes: [1304, 243, 218], bar: [660, 660, 240], panel: [1226, 330, 260], title: [230, 60, 300] };

/** The camera once it has stood still for a while: a turn starts late when the machine is busy. */
async function still() {
  let camera, last = "", same = 0;
  for (let i = 0; i < 60 && same < 5; i++) {
    camera = await c.call("ui.camera", {});
    same = JSON.stringify(camera) === last ? same + 1 : 0;
    last = JSON.stringify(camera);
    await sleep(150);
  }
  return camera;
}

/** A notice of the app would lie over the design: close it. */
async function noNotices() {
  for (const [name, [x, y]] of await handles()) if (/^toast:.*:close$/.test(name)) { await c.call("ui.click", { x, y }); await sleep(500); }
}

async function design(lesson, { step, p, job }) {
  await noNotices();
  const part = p.part ?? "design";
  if (!part) return;
  let camera;
  if (part !== "design" && part !== "history") {
    // The bar slides to its new middle when the sketch's own row of buttons goes.
    for (let was = "", now; (now = JSON.stringify((await handles()).get("nav:slot:home"))) !== was; was = now) { await sleep(900); await shot("bar.png"); }
    job.design = { at: PARTS[part].slice(0, 2), width: PARTS[part][2] };
    if (p.view) { camera = await c.call("ui.camera", {}); await c.call("ui.view", { view: p.view }); await sleep(900); }
  } else {
    // A view the step before turned to may still be on its way.
    camera = await still();
    if (p.view) { await c.call("ui.view", { view: p.view }); await sleep(250); }
    if (p.turn) { await c.call("ui.camera", { yaw: (await c.call("ui.camera", {})).yaw + p.turn * Math.PI / 180 }); await sleep(250); }
    // Nothing to fit in an empty design or sketch: show the planes, about 60 mm across.
    const fit = await c.call("ui.camera", { fit: true }).catch(() => null);
    // In an empty sketch it has nothing to fit: about 100 mm across.
    const drawn = lesson.steps.slice(0, lesson.steps.indexOf(step) + (p.when === "before" ? 0 : 1)).flatMap((x) => x.demo ?? []).concat(lesson.setup?.actions ?? []);
    const empty = !fit || !drawn.some((a) => a.command && !/^sketch\.(create|finish)$|^edit\./.test(a.command));
    await c.call("ui.camera", { distance: (!empty ? fit.distance * 4 : p.rings?.some((r) => r.sketch || r.world) ? 300 : 90) * (p.zoom ?? 1), ...(empty ? { target: [0, 0, 0] } : {}) });
    const now = await still();
    if (p.open) { await c.call("ui.start", { command: p.open }); await sleep(700); await shot("open.png"); }
    if (p.field) { const [x, y] = (await handles()).get(`dialog:${p.field}`); await c.call("ui.click", { x, y }); await sleep(700); await shot("open.png"); }
    job.design = { at: (p.center ? await place(p.center) : (await c.call("ui.worldToScreen", { points: [now.target] }))[0]) ?? [CANVAS.x, CANVAS.y], width: p.width ?? 330 };
  }
  if (part === "history") job.strip = { at: [372, 739], marks: [] };
  // Every mark inside the picture: look at the middle of the marks when they lie far off, then from farther away.
  if (part === "design" && !p.open && p.rings?.length && !p.width) {
    for (let i = 0, moved = false; i < 4; i++) {
      const marks = (await Promise.all(p.rings.map(place))).filter(Boolean);
      if (!marks.length) break;
      const [x, y] = job.design.at, off = Math.max(...marks.map((m) => Math.max(Math.abs(m[0] - x) / 146, Math.abs(m[1] - y) / (p.menu ? 34 : 60))));
      if (off <= 1) break;
      console.log(`  ${lesson.id}/${step.id}: marks outside (${off.toFixed(2)}), ${off > 1.4 && !moved ? "moved" : "farther away"}`);
      const middle = [0, 1].map((k) => (Math.min(...marks.map((m) => m[k])) + Math.max(...marks.map((m) => m[k]))) / 2);
      if (off > 1.4 && !moved) { moved = true; job.design.at = middle; continue; }
      const now = await c.call("ui.camera", {});
      const [tx, ty] = (await c.call("ui.worldToScreen", { points: [now.target] }))[0], f = Math.min(off * 1.04, 3);
      await c.call("ui.camera", { distance: now.distance * f });
      await still();
      // What was at (x, y) is nearer the middle of the view now.
      job.design.at = [tx + (x - tx) / f, ty + (y - ty) / f];
    }
  }
  for (const r of p.rings ?? []) {
    const at = await place(r);
    if (!at) {
      // The other pictures are still worth making; the run ends with an error.
      console.error(`✗ ${lesson.id}/${step.id}: ${JSON.stringify(r)} isn't on screen`);
      process.exitCode = 1;
      continue;
    }
    (r.history ? job.strip : job).marks.push(at);
  }
  // Off an open window, or the button under the pointer shows its tooltip.
  // On the sheet to click, though: the sheets cover each other, and the app lights up the one under the pointer.
  const sheet = p.open ? (p.rings ?? []).findIndex((r) => r.plane || (r.world && /^(sketch\.create|construct\.plane(?!\.at_angle))/.test(p.open))) : -1;
  const over = sheet < 0 ? null : await place(p.rings[sheet]);
  await c.call("ui.move", over ? { x: over[0], y: over[1] } : { x: p.open ? 300 : 660, y: 640 });
  if (over) await sleep(500);
  job.design.shot = await shot(`${lesson.id}-${step.id}-d.png`);
  if (p.open) { await c.call("ui.key", { key: "Escape" }); await sleep(250); }
  // The demo goes on from the view it had.
  if (camera) await c.call("ui.camera", { target: camera.target, yaw: camera.yaw, pitch: camera.pitch, distance: camera.distance });
}

// The button on the screen, photographed; `after` names the picture's file apart.
async function button(name, where, after = "") {
  // The picture first: the app lists the buttons of the last frame it drew.
  const look = async () => {
    const file = await shot(`${where.replace("/", "-")}-b${after}.png`);
    const all = await handles();
    return { file, all, at: all.get(name) ?? all.get(`button:${name}`) ?? all.get(`toolbar:${name}`) };
  };
  let { file, all, at } = await look();
  // A menu can take a moment to open.
  for (let i = 0; i < 8 && !at; i++) { await sleep(500); ({ file, all, at } = await look()); }
  // A long menu scrolls between two arrows: wheel a row that is out of sight to the middle.
  for (let i = 0; i < 4 && at && /^(dropdown|menu):/.test(name); i++) {
    const top = all.get("menu:scroll_up")?.[1] ?? 0, bottom = all.get("menu:scroll_down")?.[1] ?? 768;
    if (at[1] > top + 40 && at[1] < bottom - 40) break;
    const middle = (top + bottom) / 2;
    await c.call("ui.scroll", { x: at[0], y: middle, delta: middle - at[1], unit: "point" });
    await sleep(400);
    // The pointer off the menu, so no other row is lit.
    await c.call("ui.move", { x: 660, y: 640 });
    // The menu glides there: look until the row has stopped.
    for (let was, j = 0; j < 12 && (!was || !at || Math.abs(at[1] - was[1]) > 0.5); j++) {
      was = at;
      await sleep(300);
      ({ file, all, at } = await look());
    }
  }
  if (!at) throw new Error(`${where}: no button ${name} on screen`);
  // The constraint buttons are small ones, two rows of them: outline only the one.
  return { name, shot: file, at, small: name.startsWith("sketch.constraint.") };
}

/** The window of the feature the step made, opened again, with its rows `names` in sight. */
async function box(names, where) {
  // The feature takes a moment to get its icon.
  await still(); await shot("made.png");
  const [x, y] = [...(await handles())].filter(([name]) => name.startsWith("timeline:")).at(-1)[1];
  await c.call("ui.click", { x, y, double: true });
  const look = async () => {
    const file = await shot(`${where.replace("/", "-")}-box.png`), all = await handles();
    return { file, all, rows: names.map((n) => all.get(`dialog:${n}`)) };
  };
  await sleep(1500);
  let at = await look();
  for (let i = 0; i < 8 && !at.all.get("dialog:OK"); i++) { await sleep(500); at = await look(); }
  // A long window scrolls under its title, down to its OK.
  const top = at.all.get("dialog:title")?.[1] + 45, bottom = at.all.get("dialog:OK")?.[1] - 60;
  for (let i = 0; i < 10 && at.rows.some((r) => !r || r[1] < top || r[1] > bottom); i++) {
    // The rows out of sight say where they would be.
    const first = at.all.get(`dialog:row:${names[0]}`)?.[1], delta = first ? top + 25 - first : -60;
    await c.call("ui.scroll", { x: 1140, y: (top + bottom) / 2, delta, unit: "point" });
    await c.call("ui.move", { x: 660, y: 640 });
    await sleep(1000);
    at = await look();
  }
  if (at.rows.some((r) => !r)) throw new Error(`${where}: no ${names.filter((_, i) => !at.rows[i])} in ${[...at.all.keys()].filter((n) => n.startsWith("dialog:"))}`);
  for (let i = 0; i < 2; i++) { await c.call("ui.key", { key: "Escape" }); await sleep(300); }
  return { shot: at.file, rows: at.rows };
}

const jobs = [];
for (const lesson of loadLessons()) {
  // A picture made by hand, of a menu for one: this script can't hold one open.
  copyDrawn(lesson, out, (step) => wanted(lesson, step));
  if (!lesson.steps.some((step) => step.picture && !step.picture.file && wanted(lesson, step))) continue;
  await c.call("ui.documents", { action: "new" });
  for (const a of lesson.setup?.actions ?? []) await s.run(a);
  // The steps that show this one's result, and the step itself.
  for (const step of lesson.steps) {
    const due = [step, ...lesson.steps.filter((x) => x.picture?.of === step.id)].filter((x) => x.picture && !x.picture.file && (x === step ? !x.picture.of : true) && wanted(lesson, x));
    const made = due.map((x) => ({ step: x, p: x.picture, job: { out: path.join(out, lesson.id, `${x.id}${LIGHT}.png`), numbered: (x.do?.length ?? 0) > 1, numbers: x.picture.numbers ?? [1, 2, 3, 4, 5], marks: [], beside: x.picture.beside && { ...x.picture.beside, file: path.resolve(import.meta.dirname, "..", x.picture.beside.file) } } }));
    for (const { step: x, p, job } of made) {
      // This button says where they are now, so it has to be photographed before going there.
      const leaving = p.button === "ribbon:workspace";
      if (leaving) job.button = { ...await button(p.button, `${lesson.id}/${x.id}`), from: [] };
      if (p.tab) { await c.call("ui.set", { tab: p.tab }); await sleep(300); }
      if (leaving) continue;
      if (p.button === false || p.box) continue;
      const name = p.button ?? x.points_at?.[0] ?? x.demo?.find((a) => a.command)?.command;
      // One click, or several in turn: [handle, dx, dy] each.
      const clicks = !p.menu ? [] : Array.isArray(p.menu[0]) ? p.menu : [p.menu];
      const from = [];
      for (const [i, [handle, dx = 0, dy = 0]] of clicks.entries()) {
        from.push(await button(handle, `${lesson.id}/${x.id}`, `0${i}`));
        await c.call("ui.click", { x: from[i].at[0] + dx, y: from[i].at[1] + dy });
        await sleep(300);
      }
      job.button = { ...await button(name, `${lesson.id}/${x.id}`), from };
      for (const _ of clicks) { await c.call("ui.key", { key: "Escape" }); await sleep(250); }
    }
    for (const m of made) if (m.p.when === "before") await design(lesson, m);
    for (const a of step.demo ?? []) {
      // Zooming stops a turn of the view halfway, and the sketch would come out slanted.
      if (a.camera) await still();
      for (const { step: x, p, job } of made) if (p.then && p.then === a.command) { await sleep(300); job.then = await button(p.then, `${lesson.id}/${x.id}`, "2"); }
      for (const m of made) if (m.p.when === "then" && m.p.then === a.command) await design(lesson, m);
      await s.run(a);
    }
    for (const { step: x, p, job } of made) if (p.then && !job.then) throw new Error(`${lesson.id}/${x.id}: the demo never runs ${p.then}`);
    for (const m of made) if (!["before", "then"].includes(m.p.when)) await design(lesson, m);
    for (const { step: x, p, job } of made) if (p.box) job.box = await box(p.box, `${lesson.id}/${x.id}`);
    // Back to the tab a new design opens on.
    if (made.some((m) => m.p.tab)) await c.call("ui.set", { tab: "MODEL" });
    for (const { step: x, job } of made) { jobs.push(job); console.log(`✓ ${lesson.number} ${x.id}`); }
  }
  await c.call("ui.documents", { action: "close", force: true });
}
c.close();
fs.writeFileSync(path.join(tmp, "jobs.json"), JSON.stringify(jobs));
const r = spawnSync("python3", ["-c", `
import json, math, sys, os
from PIL import Image, ImageDraw, ImageFont
W, STRIP, ALL, S = 436, 118, 336, 2   # the picture in pixels; screenshots have S pixels to a point
RED = (255, 77, 77)
def crop(f, x, y, w, h, left=0):
    im = Image.open(f).convert("RGB")
    x0 = min(max(x * S - w / 2, left * S), im.width - w); y0 = min(max(y * S - h / 2, 0), im.height - h)
    return im.crop((round(x0), round(y0), round(x0 + w), round(y0 + h))), x0, y0
# A step with several things to do numbers its marks like the lines on the page.
# The number sits on the mark's edge, on the side away from the other marks and inside the picture.
def beside(at, marks, w, h):
    away = lambda s: min([99] + [math.hypot(at[0] + s[0] - x, at[1] + s[1] - y) for x, y in marks if (x, y) != at]) - 200 * (not (19 < at[0] + s[0] < w - 19 and 19 < at[1] + s[1] < h - 19))
    return max([(26, -26), (-26, -26), (26, 26), (-26, 26)], key=away)
def badge(d, x, y, n):
    d.ellipse((x - 17, y - 17, x + 17, y + 17), fill=RED)
    d.text((x, y), str(n), fill="white", font=ImageFont.load_default(26), anchor="mm")
# How far the words around cx reach, to each side: columns that aren\'t one flat colour, with no wide gap.
def label_width(im, cx, cy):
    g = im.convert("L")
    def ink(c):
        lo, hi = g.crop((c, round(cy) - 12, c + 1, round(cy) + 12)).getextrema()
        return hi - lo > 40
    cols = [c for c in range(g.width) if ink(c)]
    ends = []
    for step in (-1, 1):
        end = round(cx)
        for c in sorted((c for c in cols if (c - cx) * step >= 0), reverse=step < 0):
            if abs(c - end) > 22: break
            end = c
        ends.append(end)
    return ends
# One button by itself, w pixels wide and h high: a toolbar button, a menu\'s row, or a tab or menu name.
def tile(b, w, h=None, n=None):
    x, y = b["at"]; name = b["name"]; ribbon = 76 < y < 124
    row = name.startswith(("dropdown:", "menu:")); label = name.startswith(("panel:", "ribbon:section:", "tab:"))
    cy = (107 if name.endswith("sketch.finish") else 103) if ribbon else y; h = h or STRIP   # a name on two lines reaches farther down
    if name.startswith("dropdown:construct."): x -= 28   # a wider menu
    elif name.startswith("dropdown:"): x += 13   # its handle stops short of the row\'s dots
    im, x0, y0 = crop(b["shot"], x, cy, w, h, min(102, x - 37) if ribbon and x > 102 else 0)   # not half of the Design button, nor of the box
    cx, cy = x * S - x0, cy * S - y0
    if b.get("small"): bx = (cx - 26, y * S - y0 - 22, cx + 26, y * S - y0 + 22)
    elif row: bx = (cx - 210, cy - 28, cx + 210, cy + 28)
    elif label:
        a, z = label_width(im, cx, cy); bx = (a - 16, cy - 27, z + 16, cy + 27)
    elif ribbon: bx = (cx - 71, cy - 54, cx + 71, cy + 55)
    else: bx = (cx - 30, cy - 30, cx + 30, cy + 30)
    d = ImageDraw.Draw(im); d.rounded_rectangle(bx, 14, outline=RED, width=6)
    if n: badge(d, max(bx[0], 19), max(bx[1] + 24, 19), n)
    return im
for j in json.load(open(sys.argv[1])):
    pic = Image.new("RGB", (W, ALL), (20, 23, 29))
    top = 0
    if j.get("box"):
        # The window ends at 1348; its rows are 33 points apart, a drawn one's boxes a little more.
        rows = j["box"]["rows"]; edge = 1351; wide = 248
        y0 = min(y for x, y in rows) - 21; y1 = max(y for x, y in rows) + 21; k = W / (wide * S)
        im = Image.open(j["box"]["shot"]).convert("RGB").crop((round((edge - wide) * S), round(y0 * S), edge * S, round(y1 * S)))
        im = im.resize((W, round(im.height * k)), Image.LANCZOS); d = ImageDraw.Draw(im)
        for n, (x, y) in zip(j["numbers"], rows):
            half = 1348 - x; bx = ((x - half - 2 - edge + wide) * S * k, (y - 17 - y0) * S * k, W - 3, (y + 17 - y0) * S * k)
            d.rounded_rectangle(bx, 12, outline=RED, width=6)
            if j["numbered"]: badge(d, bx[2] - 24, (bx[1] + bx[3]) / 2, n)   # over the arrow or cross; the name is on the other side
        h = im.height
        if not j.get("design"): pic = Image.new("RGB", (W, h))
        pic.paste(im, (0, 0)); top = h + 6
    b = j.get("button")
    if b:
        # What is clicked first above the menu it opens, or two buttons side by side.
        if b.get("from"):
            clicks = b["from"]
            tiles = [tile(a, W, STRIP if 76 < a["at"][1] < 124 and not a["name"].startswith(("dropdown:", "menu:")) else 60) for a in clicks]
            tiles.append(tile(b, W, 100 if len(clicks) == 1 else 60))
            h = 0
            for t in tiles: pic.paste(t, (0, h)); h += t.height + 2
            h -= 2
        elif j.get("then"):
            half = (W - 6) // 2; h = STRIP; pic.paste(tile(b, half), (0, 0)); pic.paste(tile(j["then"], half), (W - half, 0))
        else:
            h = STRIP; pic.paste(tile(b, W, n=j["numbers"][0] if j["numbered"] else None), (0, 0))
        top = h + 6
        if not j.get("design"): pic = pic.crop((0, 0, W, h))
    if j.get("strip"):
        im, x0, y0 = crop(j["design"]["shot"], *j["strip"]["at"], W, 72); d = ImageDraw.Draw(im)
        for x, y in j["strip"]["marks"]:
            cx, cy = x * S - x0, y * S - y0
            d.ellipse((cx - 30, cy - 30, cx + 30, cy + 30), outline=RED, width=6)
        pic.paste(im, (0, 0)); top = 78
    if j.get("design"):
        h = ALL - top; w = j["design"]["width"] * S; k = W / w
        im, x0, y0 = crop(j["design"]["shot"], *j["design"]["at"], w, h / k)
        im = im.resize((W, h), Image.LANCZOS); d = ImageDraw.Draw(im)
        marks = [((x * S - x0) * k, (y * S - y0) * k) for x, y in j["marks"]]
        for cx, cy in marks: d.ellipse((cx - 22, cy - 22, cx + 22, cy + 22), outline=RED, width=6)
        if j["numbered"]:
            for n, m in zip(j["numbers"][len(j["box"]["rows"]) if j.get("box") else 1 if j.get("button") else 0:], marks):
                dx, dy = beside(m, marks, W, h)
                badge(d, m[0] + dx, m[1] + dy, n)
        pic.paste(im, (0, top))
    if j.get("beside"):
        # Two squares: 112 points of our screen around the button, and the other picture.
        half = (W - 8) // 2; pic = Image.new("RGB", (W, half), (20, 23, 29))
        im, x0, y0 = crop(j["design"]["shot"], *j["design"]["at"], 112 * S, 112 * S); k = half / im.width
        other = Image.open(j["beside"]["file"]).convert("RGB").resize((half, half), Image.LANCZOS)
        im = im.resize((half, half), Image.LANCZOS)
        for one, x, y in [(im, (x * S - x0) * k, (y * S - y0) * k) for x, y in j["marks"]] + [(other, j["beside"]["ring"][0] * half, j["beside"]["ring"][1] * half)]:
            ImageDraw.Draw(one).ellipse((x - 22, y - 22, x + 22, y + 22), outline=RED, width=5)
        pic.paste(im, (0, 0)); pic.paste(other, (W - half, 0))
    os.makedirs(os.path.dirname(j["out"]), exist_ok=True)
    # A color of its own for the marks, or a picture with few of them turns them brown.
    n = 224 if j.get("beside") else 96
    colors = pic.quantize(n - 1, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    colors.putpalette((colors.getpalette()[:3 * (n - 1)] + [0] * (3 * n))[:3 * (n - 1)] + list(RED))
    pic.quantize(palette=colors, dither=Image.Dither.NONE).save(j["out"], optimize=True)
`, path.join(tmp, "jobs.json")], { encoding: "utf8" });
if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${jobs.length} pictures`);
