# SolidCraft Learn

An interactive CAD course for people who have never used CAD, taught inside [SolidCraft](https://github.com/tangency-labs/solidcraft).
You open SolidCraft, open the lesson window beside it, and either watch SolidCraft do each step while the
window explains it, or do each step yourself while the window checks your work in the live design.

## Two layers, one contract

| Layer | Where | What it is |
|---|---|---|
| Content | `content/` | Lessons and a glossary, as JSON data. No code. |
| Contract | `schema/` | The JSON Schemas the content must follow. |
| Presenters | `presenter/`, `tools/tutor.mjs` | Code that reads the content and plays it. No lesson text. |

You can rewrite a lesson without touching code, or redesign the lesson window without touching a lesson.
CI proves the split on every push:

- every lesson and the glossary validate against the schemas (`npm run validate`), plus checks a schema can't
  express: unique ids, known prerequisites, each concept introduced exactly once;
- no sentence from the content appears in the presenter's code or pages (`npm run split`);
- every lesson's demo, run through a real SolidCraft release, passes the lesson's own checks (`npm run replay`).

## A lesson

Each lesson declares its prerequisites and a list of steps. Each step has:

- `narration`: plain words, one idea;
- `task`: what the learner does in Your-turn mode;
- `demo`: the SolidCraft commands (and camera moves) that do the step in Watch mode;
- `check`: a condition on the live design, such as "a sketch on the XY plane with at least one circle and two
  closed profiles" or "a body of 24 000 mm³". Checks read SolidCraft's exact model, never a mesh;
- `hints`: from gentle to explicit;
- `introduces`: the glossary concepts it explains for the first time.

See `content/lessons/02-first-sketch.json` for a full example and `schema/lesson.schema.json` for every field.

## Three ways to play a lesson

1. **Watch.** SolidCraft does each step through its control channel, with its agent cursor showing which
   button it uses, while the lesson window narrates.
2. **Your turn.** The window gives the task and checks the live design every half second. Hints appear when
   you are stuck, and "Show me" lets SolidCraft do the step.
3. **Assistant tutor.** An assistant teaches in chat from the same files and checks your work with the same
   checker: `tutor/SKILL.md` and `tools/tutor.mjs`.

## Run it

You need Node 20 or newer and a SolidCraft release (0.68.0 or newer).

```sh
npm install
solidcraft --control 7878 &          # SolidCraft with its control channel on
npm run present                      # then open http://127.0.0.1:7979/
```

The lesson window finds the running app by itself (the port file SolidCraft writes beside its token).
If a lesson starts from an empty design and yours has work in it, the window asks before closing it.

## Curriculum

| # | Lesson | Status |
|---|---|---|
| 1 | Look around: what a design is, origin and planes, moving the camera | playable |
| 2 | Your first sketch: planes, lines, rectangles, circles, closed profiles | playable |
| 3 | Pin it down: a constraint, dimensions, and why "fully defined" matters | playable |
| 4 | Extrude: from flat to solid, add and cut | playable |
| 5 | Revolve: round parts, a hole from the gap, joining a second revolve | playable |
| 6 | Fillet and chamfer | playable |
| 7 | Editing history: change a dimension and watch it rebuild | playable |
| 8 | Your first real part | playable |

## Writing lessons

- Write every word yourself. Never copy text, structure, images or exercises from another CAD product's
  tutorials.
- Use only commands SolidCraft really has: `solidcraft-cli commands --id <command>` shows a command's
  parameters. If a lesson needs a command SolidCraft lacks, file an issue upstream instead of faking it.
- Run `npm run ci && npm run replay` before you push.

## License

Code: MIT (`LICENSE`). Lesson content in `content/`: CC BY 4.0 (`content/LICENSE.md`).
