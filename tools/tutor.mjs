#!/usr/bin/env node
// The same lessons and the same checker, for an assistant that teaches in chat
// (tutor/SKILL.md). Talks to the running SolidCraft app over its control channel.
//
//   node tools/tutor.mjs list
//   node tools/tutor.mjs search <words ...>              lessons, then single steps, for what someone wants to do
//   node tools/tutor.mjs lesson <lesson-id>              the lesson as JSON
//   node tools/tutor.mjs prepare <lesson-id> [step-id] [--discard]
//                                                       fresh design + setup + earlier steps' demos
//   node tools/tutor.mjs baseline <lesson-id> <step-id>  remember how the step begins: for its check, and for again
//   node tools/tutor.mjs check <lesson-id> <step-id>     {"ok": true|false|null, "missing": [...]}
//   node tools/tutor.mjs demo <lesson-id> <step-id>      let SolidCraft do the step
//   node tools/tutor.mjs again <lesson-id> <step-id> [--new]
//                                                       the design as it was at baseline; --new: in a new design
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadLessons } from "../presenter/lib/lessons.mjs";
import { AppSession } from "../presenter/lib/session.mjs";
import { drawnReads, evaluate } from "../presenter/lib/checks.mjs";
import { search } from "../presenter/lib/search.mjs";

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

function baseline(lesson, step) {
  try {
    const b = JSON.parse(fs.readFileSync(BASE, "utf8"));
    if (b.step === `${lesson.id}/${step.id}`) return b;
  } catch {}
  return null;
}

/** The lesson's setup, and its earlier steps played: the design a step begins with. */
async function build(s, lesson, index) {
  for (const a of lesson.setup?.actions ?? []) await s.run(a, { animate: false });
  for (const st of lesson.steps.slice(0, index)) for (const a of st.demo ?? []) await s.run(a, { animate: false });
}

async function main() {
  if (cmd === "list") {
    return out(lessons.map(({ id, number, title, summary, prerequisites }) => ({ id, number, title, summary, prerequisites })));
  }
  if (cmd === "search") {
    const index = JSON.parse(fs.readFileSync(new URL("../content/index.json", import.meta.url), "utf8"));
    return out(search(index, process.argv.slice(3).join(" ")).map((r) => {
      const lesson = lessons.find((l) => l.number === r.lesson);
      return r.step ? { lesson: lesson.id, step: lesson.steps[r.step - 1].id, shows: r.name } : { lesson: lesson.id, title: lesson.title };
    }));
  }
  if (cmd === "lesson") {
    const { file, ...lesson } = find().lesson;
    return out(lesson);
  }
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
      await build(s, lesson, index);
      return out({ ok: true, at: step.id });
    }
    if (cmd === "baseline") {
      fs.writeFileSync(BASE, JSON.stringify({ step: `${lesson.id}/${step.id}`, snap: await s.snapshot({ drawn: drawnReads(step.check) }), mark: await s.mark() }));
      return out({ ok: true });
    }
    if (cmd === "again") {
      if (rest.includes("--new")) {
        await s.freshDesign({ keep: true });
        await build(s, lesson, index);
        return out({ ok: true, at: step.id, note: "A new design. The one before stays open in its tab. Run baseline again." });
      }
      if (await s.goBack(baseline(lesson, step)?.mark)) return out({ ok: true, at: step.id });
      return out({ ok: false, needs_confirm: "This design can't go back to where the step began. Ask the learner, then pass --new: it starts a new design, and theirs stays open in its tab." });
    }
    if (cmd === "check") {
      if (!step.check) return out({ ok: true, missing: [], note: "read-only step" });
      return out(evaluate(step.check, await s.snapshot({ drawn: drawnReads(step.check) }), baseline(lesson, step)?.snap ?? null));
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
