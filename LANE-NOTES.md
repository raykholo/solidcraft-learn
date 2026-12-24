# Lane notes: steps a hand cannot do

**State: written and read through, never run.** No test, no replay and no SolidCraft was started, by the rule for
this lane. There is no report over the 88 lessons and no sample of 15 screenshots yet, so nothing here says how
many findings are real.

## What is there

| File | What it does |
|---|---|
| `tools/reach.mjs` | Replays lessons without the demo's own views and reports the places a learner can't click, at 1366x768 and 1920x1080. `--port`, `--json`, `--left`, `--shots`, lesson or lesson/step |
| `tools/lib/reach.mjs` | The arithmetic, the reading of a step's lines, and the cures. Pure functions |
| `test/reach.test.mjs` | Unit tests for those; they need no SolidCraft |
| `tools/reach-run.sh` | Starts a released SolidCraft on display :210, port 7990, with an empty profile and MemoryMax=6G as a systemd user unit, runs the tool, stops the unit |

## Put it on learn-029 first

This branch starts from an older commit with 12 lessons and no pictures, where the tool has nothing to look at.
All four files are new, so they apply to `learn-029` without a conflict. They were written against its head
(671a375): its `do` lines, `picture.rings`, `picture.numbers` and `session.mjs`.

## How to prove it

```
node --test test/reach.test.mjs
tools/reach-run.sh <solidcraft-0.70.0>/bin/solidcraft sweep-loft/loft 42/upper-start 68/section-start

git worktree add /tmp/learn-before 9e492bb
SOLIDCRAFT_LEARN_CONTENT=/tmp/learn-before/content \
  tools/reach-run.sh <solidcraft-0.70.0>/bin/solidcraft sweep-loft/loft 42/upper-start 68/section-start

tools/reach-run.sh <solidcraft-0.70.0>/bin/solidcraft --shots /tmp/reach-shots > reach-report.txt
```

What we expect at 9e492bb, from reading the lessons and the released app's source:

- **12 loft:** the view is still straight down. Both targets fall on the same point: "close", and the lower one "hidden".
- **68 section-start:** the view is still from the front, so the flat sheet is "edge-on".
- **42 upper-start:** only if the app's home view leaves the point 40 mm up outside the free part. This is the least sure of the three.

At the head each of them has a line or a step that sends the learner to the small house, so all three should be gone.

## What the released app does (0.70.0, from its docs and source)

- New Sketch turns the view only when a person clicks it. `sketch.create` sent as a command doesn't, so the tool turns
  the view itself, by the app's own rule (`faceSketch`).
- Finish Sketch leaves the view where it is (`sketch_exit_view` is `keep`).
- The free part of the window comes from `ui.panel_fixture {}`. Without parameters it only reads. It is documented as
  a tool for the app's own developers, so a later version may drop it; the tool then stops with a clear message.

## Not proven, and known limits

- The settings box of an open tool is taken as 248 points wide at the right, as in `tools/step-pictures.mjs`.
- An empty profile has no Learn panel. `--left N` counts N points at the left as covered.
- After "hold the right mouse button and drag" inside a step, the tool can't know the view. Those targets are listed as
  not judged in `--json`, not as fine.
- A camera step is done by the least its check accepts. Someone who turns further may see more, so findings
  after it say "after a turn by hand".
- Rings on buttons, history icons and drawings are left out.
- When a sketch that already has something drawn is opened again, the zoom is close to the app's, not the same.

## For the owner to decide

1. How wide the Learn panel is for most learners, so that `--left` can get a default.
2. Whether 10 degrees and 12 points are the right limits, after looking at the first report.
