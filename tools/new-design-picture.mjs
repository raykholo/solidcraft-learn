// Makes pictures/new-design.png and its light twin: File, then New Design, outlined in the open menu.
//   node tools/new-design-picture.mjs [--port 7935]      (the window as for tools/step-pictures.mjs)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { connectToApp } from "../presenter/lib/control.mjs";

const at = process.argv.indexOf("--port");
const c = await connectToApp({ port: at > 0 ? Number(process.argv[at + 1]) : 7935 });
const out = new URL("../plugin/learn/pictures/", import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "learn-new-design-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DRAW = `
import sys
from PIL import Image, ImageDraw
shot, out = sys.argv[1:3]
im = Image.open(shot).convert("RGB").crop((80, 0, 745, 513))
d = ImageDraw.Draw(im)
for box in ((230, 6, 342, 67), (255, 75, 647, 133)):
    d.rounded_rectangle(box, 13, outline=(255, 77, 77), width=8)
im.resize((436, 336), Image.Resampling.LANCZOS).quantize(128, method=Image.Quantize.MEDIANCUT).save(out, optimize=True)
`;
for (const theme of ["light", "dark"]) {
  await c.call("ui.prefs", { theme });
  await sleep(900);
  await c.call("ui.click", { x: 182, y: 17 });
  await sleep(700);
  const shot = path.join(tmp, `${theme}.png`);
  await c.call("ui.screenshot", { path: shot });
  await c.call("ui.click", { x: 700, y: 500 });
  const r = spawnSync("python3", ["-c", DRAW, shot, path.join(out, theme === "light" ? "new-design.light.png" : "new-design.png")], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  console.log(`✓ ${theme}`);
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(0);
