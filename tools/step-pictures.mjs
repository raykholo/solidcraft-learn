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
//   "part":    "design" (default) | "axes" (the axis view) | "bar" (the bottom bar) | "history" | false
//   "rings":   points to circle in the design: {"sketch": [x, y]} | {"world": [x, y, z]} | {"dimension": "d1"} | {"handle": "timeline:..."}
//   "zoom":    how much room around the design; more shows it smaller (default 1)
//   "center":  the point in the middle, written like a ring, instead of the design's middle
//   "view":    a view to turn to first
//   "when":    "after" (default) | "before" the step's demo
// }
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { connectToApp } from "../presenter/lib/control.mjs";
import { AppSession } from "../presenter/lib/session.mjs";

const args = process.argv.slice(2);
const port = args[0] === "--port" ? Number(args.splice(0, 2)[1]) : undefined;
const only = args;
const out = new URL("../plugin/learn/pictures/steps/", import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "learn-steps-"));
const c = await connectToApp({ port });
const s = new AppSession();
s.client = c;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wanted = (lesson, step) => !only.length || only.includes(lesson.id) || only.includes(`${lesson.id}/${step.id}`);

// Where the design is drawn: between the panels, above the bottom bar.
const CANVAS = { x: 660, y: 420 };
const handles = async () => new Map((await c.call("ui.handles", {})).map((h) => [h.name, [h.x, h.y]]));
const shot = async (name) => { const f = path.join(tmp, name); await sleep(350); await c.call("ui.screenshot", { path: f }); return f; };

async function place(target) {
  if (target.handle) return (await handles()).get(target.handle);
  if (target.world) return (await c.call("ui.worldToScreen", { points: [target.world] }))[0];
  const p = await c.call("ui.at", target);
  return Array.isArray(p) ? p : [p.x, p.y];
}

const jobs = [];
for (const lesson of loadLessons()) {
  if (!lesson.steps.some((step) => step.picture && wanted(lesson, step))) continue;
  await c.call("ui.documents", { action: "new" });
  for (const a of lesson.setup?.actions ?? []) await s.run(a);
  for (const step of lesson.steps) {
    const p = step.picture;
    const make = p && wanted(lesson, step);
    const job = { out: path.join(out, lesson.id, `${step.id}.png`), marks: [] };
    if (make && p.button !== false) {
      const name = p.button ?? step.points_at?.[0] ?? step.demo?.find((a) => a.command)?.command;
      const all = await handles();
      const at = name && (all.get(name) ?? all.get(`button:${name}`) ?? all.get(`toolbar:${name}`));
      if (!at) { if (p.button || step.points_at) throw new Error(`${lesson.id}/${step.id}: no button ${name} on screen`); }
      else job.button = { shot: await shot(`${lesson.id}-${step.id}-b.png`), at };
    }
    const design = async () => {
      const part = p.part ?? "design";
      if (!part) return;
      if (part !== "design") {
        const all = await handles();
        const spot = { axes: all.get("axis_view:z"), bar: all.get("nav:slot:fit"), history: all.get("history:last") }[part];
        const dx = part === "history" ? 60 : 0, dy = part === "axes" ? 26 : part === "bar" ? -30 : -30;
        job.design = { at: [spot[0] + dx, spot[1] + dy], width: 218 };
      } else {
        if (p.view) { await c.call("ui.view", { view: p.view }); await sleep(200); }
        const was = await c.call("ui.camera", { fit: true });
        const room = await c.call("ui.camera", { distance: was.distance * 4 * (p.zoom ?? 1), ...(p.center?.world ? { target: p.center.world } : {}) });
        await sleep(400);
        const middle = p.center ? await place(p.center) : (await c.call("ui.worldToScreen", { points: [room.target] }))[0];
        job.design = { at: middle ?? [CANVAS.x, CANVAS.y], width: 330 };
      }
      for (const r of p.rings ?? []) job.marks.push(await place(r));
      await c.call("ui.move", { x: 660, y: 640 });
      job.design.shot = await shot(`${lesson.id}-${step.id}-d.png`);
    };
    if (make && p.when === "before") await design();
    for (const a of step.demo ?? []) await s.run(a);
    if (make && p.when !== "before") await design();
    if (make) { jobs.push(job); console.log(`✓ ${lesson.number} ${step.id}`); }
  }
  await c.call("ui.documents", { action: "close", force: true });
}
c.close();
fs.writeFileSync(path.join(tmp, "jobs.json"), JSON.stringify(jobs));
const r = spawnSync("python3", ["-c", `
import json, sys, os
from PIL import Image, ImageDraw
W, STRIP, ALL, S = 436, 108, 330, 2   # the picture in pixels; screenshots have S pixels to a point
RED = (255, 77, 77)
def crop(f, x, y, w, h):
    im = Image.open(f).convert("RGB")
    x0 = min(max(x * S - w / 2, 0), im.width - w); y0 = min(max(y * S - h / 2, 0), im.height - h)
    return im.crop((round(x0), round(y0), round(x0 + w), round(y0 + h))), x0, y0
for j in json.load(open(sys.argv[1])):
    pic = Image.new("RGB", (W, ALL), (20, 23, 29))
    top = 0
    if j.get("button"):
        x, y = j["button"]["at"]; ribbon = 76 < y < 124
        im, x0, y0 = crop(j["button"]["shot"], x, 100 if ribbon else y, W, STRIP)
        d = ImageDraw.Draw(im); cx, cy = x * S - x0, (100 if ribbon else y) * S - y0
        d.rounded_rectangle((cx - (66 if ribbon else 30), cy - (50 if ribbon else 30), cx + (66 if ribbon else 30), cy + (46 if ribbon else 30)), 14, outline=RED, width=6)
        pic.paste(im, (0, 0)); top = STRIP + 6
        if not j.get("design"): pic = pic.crop((0, 0, W, STRIP)); 
    if j.get("design"):
        h = ALL - top; w = j["design"]["width"] * S; k = W / w
        im, x0, y0 = crop(j["design"]["shot"], *j["design"]["at"], w, h / k)
        im = im.resize((W, h), Image.LANCZOS); d = ImageDraw.Draw(im)
        for x, y in j["marks"]:
            cx, cy = (x * S - x0) * k, (y * S - y0) * k
            d.ellipse((cx - 22, cy - 22, cx + 22, cy + 22), outline=RED, width=6)
        pic.paste(im, (0, top))
    os.makedirs(os.path.dirname(j["out"]), exist_ok=True)
    pic.quantize(96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(j["out"], optimize=True)
`, path.join(tmp, "jobs.json")], { encoding: "utf8" });
if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${jobs.length} pictures`);
