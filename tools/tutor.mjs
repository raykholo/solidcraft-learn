#!/usr/bin/env node
// The same lessons and the same checker, for an assistant that teaches in chat
// (tutor/SKILL.md). Talks to the running SolidCraft app over its control channel.
//
//   node tools/tutor.mjs list
//   node tools/tutor.mjs lesson <lesson-id>              the lesson as JSON
//   node tools/tutor.mjs prepare <lesson-id> [step-id] [--discard]
//                                                       fresh design + setup + earlier steps' demos
//   node tools/tutor.mjs baseline <lesson-id> <step-id>  remember the camera for camera_moved
//   node tools/tutor.mjs check <lesson-id> <step-id>     {"ok": true|false|null, "missing": [...]}
//   node tools/tutor.mjs demo <lesson-id> <step-id>      let SolidCraft do the step
//   node tools/tutor.mjs now-you <lesson-id>             the lesson's part without its steps: goal, sizes, tools
//   node tools/tutor.mjs check-now-you <lesson-id>       whether the open design has that part's shape
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { AppSession } from "../presenter/lib/session.mjs";
import { evaluate } from "../presenter/lib/checks.mjs";

const [cmd, lessonId, stepId, ...rest] = process.argv.slice(2);
const lessons = loadLessons();
const out = (x) => console.log(JSON.stringify(x, null, 2));
const BASE = path.join(os.tmpdir(), "solidcraft-learn-baseline.json");

function find() {
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`no lesson ${lessonId}; try: ${lessons.map((l) => l.id).join(", ")}`);
  const index = stepId ? lesson.steps.findIndex((s) => s.id === stepId) : 0;
  if (index < 0) throw new Error(`lesson ${lessonId} has no step ${stepId}`);
  return { lesson, index, step: lesson.steps[index] };
}

/** The part once more, without steps (content/challenges.json). */
async function nowYou(lesson) {
  const file = JSON.parse(fs.readFileSync(new URL("../content/challenges.json", import.meta.url), "utf8"));
  const one = file.lessons[lesson.id];
  if (!one || one.todo.length) return out({ ok: false, missing: [], note: file.left_out[lesson.id] ?? "Its sizes aren't written down completely yet." });
  if (cmd === "now-you") return out({ goal: one.goal, sizes: one.sizes, tools: one.tools.map((t) => t.tool), picture: `plugin/learn/pictures/lessons/${lesson.id}.png` });
  const s = await AppSession.open({ port: process.env.SOLIDCRAFT_PORT ? Number(process.env.SOLIDCRAFT_PORT) : undefined });
  try {
    const now = await s.snapshot();
    if (now.inspect.active_sketch != null) return out({ ok: false, missing: ["A sketch is still open."] });
    return out(evaluate({ kind: "shape", ...one.shape }, now));
  } finally {
    s.close();
  }
}

async function main() {
  if (cmd === "list") {
    return out(lessons.map(({ id, number, title, summary, prerequisites }) => ({ id, number, title, summary, prerequisites })));
  }
  if (cmd === "lesson") {
    const { file, ...lesson } = find().lesson;
    return out(lesson);
  }
  if (cmd === "now-you" || cmd === "check-now-you") return nowYou(find().lesson);
  const { lesson, index, step } = find();
  const s = await AppSession.open({ port: process.env.SOLIDCRAFT_PORT ? Number(process.env.SOLIDCRAFT_PORT) : undefined });
  try {
    if (cmd === "prepare") {
      if (lesson.setup?.fresh_design) {
        if (!rest.includes("--discard") && !(await s.isEmpty())) {
          return out({ ok: false, needs_confirm: "The open design has work in it. Ask the learner, then pass --discard." });
        }
        await s.freshDesign();
      }
      for (const a of lesson.setup?.actions ?? []) await s.run(a, { animate: false });
      for (const st of lesson.steps.slice(0, index)) for (const a of st.demo ?? []) await s.run(a, { animate: false });
      return out({ ok: true, at: step.id });
    }
    if (cmd === "baseline") {
      fs.writeFileSync(BASE, JSON.stringify({ step: `${lesson.id}/${step.id}`, snap: await s.snapshot() }));
      return out({ ok: true });
    }
    if (cmd === "check") {
      if (!step.check) return out({ ok: true, missing: [], note: "read-only step" });
      let base = null;
      try {
        const b = JSON.parse(fs.readFileSync(BASE, "utf8"));
        if (b.step === `${lesson.id}/${step.id}`) base = b.snap;
      } catch {}
      return out(evaluate(step.check, await s.snapshot(), base));
    }
    if (cmd === "demo") {
      for (const a of step.demo ?? []) await s.run(a);
      return out({ ok: true });
    }
    throw new Error(`unknown command ${cmd}`);
  } finally {
    s.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
