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
//   "rings":   points to circle: {"sketch": [x, y]} | {"world": [x, y, z]} | {"plane": "XY"} | {"handle": "nav:slot:fit"} | {"history": 2}: that icon; 2.5: the marker after it
//   "numbers": which lines of `do` the button and the rings belong to (default 1, 2, 3 ...)
//   "zoom":    how much room around the design; more shows it smaller (default 1)
//   "center":  the point in the middle, written like a ring, instead of the design's middle
//   "view":    a view to turn to first
//   "turn":    degrees to turn the design around its upright axis, after that
//   "when":    "after" (default) | "before" the step's demo
//   "file":    a picture from tools/pictures instead of all this
//   "beside":  {"file", "ring": [x, y] from 0 to 1}: a second picture next to this one, for a button that looks
//              different elsewhere
//   "of":      the id of a later step whose result to show, for a step that only talks about it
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
  if (target.handle) return (await handles()).get(target.handle);
  if (target.world) return (await c.call("ui.worldToScreen", { points: [target.world] }))[0];
  const p = await c.call("ui.at", target);
  return Array.isArray(p) ? p : [p.x, p.y];
}

// Where each part of the window is, and how much of it to show, in points.
const PARTS = { axes: [1304, 243, 218], bar: [660, 660, 240], panel: [1226, 330, 260], title: [230, 60, 300] };

async function design(lesson, { step, p, job }) {
  const part = p.part ?? "design";
  if (!part) return;
  let camera;
  if (part !== "design" && part !== "history") {
    job.design = { at: PARTS[part].slice(0, 2), width: PARTS[part][2] };
    if (p.view) { camera = await c.call("ui.camera", {}); await c.call("ui.view", { view: p.view }); await sleep(900); }
  } else {
    // A view the step before turned to may still be on its way.
    for (let last = ""; ; await sleep(150)) {
      camera = await c.call("ui.camera", {});
      if (JSON.stringify(camera) === last) break;
      last = JSON.stringify(camera);
    }
    if (p.view) { await c.call("ui.view", { view: p.view }); await sleep(250); }
    if (p.turn) { await c.call("ui.camera", { yaw: (await c.call("ui.camera", {})).yaw + p.turn * Math.PI / 180 }); await sleep(250); }
    // Nothing to fit in an empty design or sketch: show the planes, about 60 mm across.
    const fit = await c.call("ui.camera", { fit: true }).catch(() => null);
    // In an empty sketch it has nothing to fit: about 100 mm across.
    const drawn = lesson.steps.slice(0, lesson.steps.indexOf(step) + (p.when === "before" ? 0 : 1)).flatMap((x) => x.demo ?? []).concat(lesson.setup?.actions ?? []);
    const empty = !fit || !drawn.some((a) => a.command && !/^sketch\.(create|finish)$|^edit\./.test(a.command));
    await c.call("ui.camera", { distance: (!empty ? fit.distance * 4 : p.rings?.some((r) => r.sketch || r.world) ? 300 : 90) * (p.zoom ?? 1), ...(empty ? { target: [0, 0, 0] } : {}) });
    await sleep(400);
    const now = await c.call("ui.camera", {});
    job.design = { at: (p.center ? await place(p.center) : (await c.call("ui.worldToScreen", { points: [now.target] }))[0]) ?? [CANVAS.x, CANVAS.y], width: 330 };
  }
  if (part === "history") job.strip = { at: [372, 739], marks: [] };
  for (const r of p.rings ?? []) {
    const at = await place(r);
    if (!at) throw new Error(`${lesson.id}/${step.id}: ${JSON.stringify(r)} isn't on screen`);
    (r.history ? job.strip : job).marks.push(at);
  }
  await c.call("ui.move", { x: 660, y: 640 });
  job.design.shot = await shot(`${lesson.id}-${step.id}-d.png`);
  // The demo goes on from the view it had.
  if (camera) await c.call("ui.camera", { target: camera.target, yaw: camera.yaw, pitch: camera.pitch, distance: camera.distance });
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
      if (p.button === false) continue;
      const name = p.button ?? x.points_at?.[0] ?? x.demo?.find((a) => a.command)?.command;
      const all = await handles();
      const at = all.get(name) ?? all.get(`button:${name}`) ?? all.get(`toolbar:${name}`);
      if (!at) throw new Error(`${lesson.id}/${x.id}: no button ${name} on screen`);
      // A name on two lines reaches farther down.
      job.button = { shot: await shot(`${lesson.id}-${x.id}-b.png`), at, middle: name === "sketch.finish" ? 107 : 103 };
    }
    for (const m of made) if (m.p.when === "before") await design(lesson, m);
    for (const a of step.demo ?? []) await s.run(a);
    for (const m of made) if (m.p.when !== "before") await design(lesson, m);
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
for j in json.load(open(sys.argv[1])):
    pic = Image.new("RGB", (W, ALL), (20, 23, 29))
    top = 0
    if j.get("button"):
        x, y = j["button"]["at"]; ribbon = 76 < y < 124
        im, x0, y0 = crop(j["button"]["shot"], x, j["button"]["middle"] if ribbon else y, W, STRIP, 102 if ribbon and x > 102 else 0)   # not half of the Design button
        d = ImageDraw.Draw(im); cx, cy = x * S - x0, (j["button"]["middle"] if ribbon else y) * S - y0
        d.rounded_rectangle((cx - (71 if ribbon else 30), cy - (54 if ribbon else 30), cx + (71 if ribbon else 30), cy + (55 if ribbon else 30)), 14, outline=RED, width=6)
        if j["numbered"]: badge(d, max(cx - 71, 19), cy - 30, j["numbers"][0])
        pic.paste(im, (0, 0)); top = STRIP + 6
        if not j.get("design"): pic = pic.crop((0, 0, W, STRIP)); 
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
            for n, m in zip(j["numbers"][1 if j.get("button") else 0:], marks):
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
