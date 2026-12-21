// Drives SolidCraft's UI through a relay outside the sandbox. Same args as before:
//   node walk-ui.mjs shot:/abs/path.png click:X,Y text:hi key:Enter wait:1000 handles:learn
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), ".bridge");
fs.mkdirSync(dir, { recursive: true });
const id = `${Date.now()}-${process.pid}`;
fs.writeFileSync(path.join(dir, `req-${id}.tmp`), JSON.stringify({ args: process.argv.slice(2) }));
fs.renameSync(path.join(dir, `req-${id}.tmp`), path.join(dir, `req-${id}.json`));
const res = path.join(dir, `res-${id}.txt`); const t0 = Date.now();
while (!fs.existsSync(res)) { if (Date.now() - t0 > 120000) { console.error("no reply from the relay in 120 s"); process.exit(1); } await new Promise(r => setTimeout(r, 100)); }
process.stdout.write(fs.readFileSync(res, "utf8")); fs.rmSync(res);
