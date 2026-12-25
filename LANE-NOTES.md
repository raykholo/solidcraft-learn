# Lane notes: steps a hand cannot do

**State: written, read through twice, never run.** No test, no replay and no SolidCraft was started, by the rule for
this lane. There is no report over the 88 lessons and no sample of 15 screenshots yet, so nothing here says how
many findings are real.

## What is there

| File | What it does |
|---|---|
| `tools/reach.mjs` | Replays lessons without the demo's own views and reports the places a learner can't click, at 1366x768 and 1920x1080. `--port`, `--json`, `--left`, `--shots`, lesson or lesson/step |
| `tools/lib/reach.mjs` | The arithmetic, the reading of a step's lines, and the cures. Pure functions |
| `test/reach.test.mjs` | Unit tests for those; they need no SolidCraft |
| `tools/reach-run.sh` | Starts a released SolidCraft on display :210, port 7990, with an empty profile and MemoryMax=6G as a systemd user unit, runs the tool, stops the unit |

## Second reading

We looked every call up in the docs and source of SolidCraft 0.70.0 (`ui.camera`, `ui.view`, `ui.at`, `ui.pick`,
`ui.handles`, `ui.documents`, `ui.panel_fixture`, and the fields of `ui.inspect`) and held the reading of steps against
all lessons of `learn-029`. No call has a wrong name. These would have given a wrong report:

- Targets on different lines of a step were never compared, so "close" could not be found at 12 loft.
- "Hold the wheel and drag" was taken as zooming out (lesson 23), and rolling the wheel "away from you" as zooming out
  too (67 hub-profile).
- After a click on a body's face the app looks at that point; the tool looked at a corner of the face. The app's zoom
  margins are exact now, and a circle counts with its rim.
- A sketch whose plane passes through a face could hide that the face is seen edge-on.
- Coming closer went to the middle of the view, not to where the step points.
- When SolidCraft can't be reached or the lessons can't be read, the exit code was 1, the same as for findings. It is 2 now.
- Cures that differ between the two window sizes are both told, and a finding made only after the sketch opened has
  its picture too.

## Put it on learn-029 first

This branch starts from an older commit with 12 lessons and no pictures, where the tool has nothing to look at.
All four files are new, so they apply to `learn-029` without a conflict. They were written against its head
(671a375) and read again against 77f4761: its `do` lines, `picture.rings`, `picture.numbers` and `session.mjs`.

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
- "Hold the wheel and drag" is done as the smallest slide that brings the next targets into the free part.
- Coming closer in a step of its own goes toward the next step's first target. The step names its place only in words.
- An arc counts with its ends, not its bulge, when a drawn sketch is opened again.
- `learn-029` asks for SolidCraft 0.71.0 now. We read 0.70.0, so the calls should be checked there too.
- A camera step is done by the least its check accepts. Someone who turns further may see more, so findings
  after it say "after a turn by hand".
- Rings on buttons, history icons and drawings are left out.

## For the owner to decide

1. How wide the Learn panel is for most learners, so that `--left` can get a default.
2. Whether 10 degrees and 12 points are the right limits, after looking at the first report.
