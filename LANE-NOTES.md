# Lane notes: Now you

## What works, and how we know

| What | Command | Result |
|---|---|---|
| Every lesson's demo plays in the released app, to measure its part | one `solidcraft-cli` 0.70.0 replay per lesson | 88 lessons, 0 failures |
| The texts and shapes are written | `node tools/challenge.mjs` with the measured parts | 78 challenges, 60 ready to offer, 10 lessons left out, 0 failed |

That run was made before the second pass below. Nothing was built, compiled, tested or linted, as asked. Everything under "Unproven" was only read.

## Second pass

Read again in full by someone who did not write it. We found nothing that would not compile. We fixed:

1. **Name.** The entry, the cell and the tutor's commands are `now-you`, because the join-panel branch uses `again` for Start over. Stored progress keeps its key `again`.
2. **The panel.** A part left for another lesson goes on in its own design. Another learner gets nothing of it. Watch offers Now you too. Nothing is measured while a sketch is open. An old answer goes away once the design changed.
3. **The comparison.** The app does not list the cone of every screw hole. A hole that goes through is right with or without the listed cone; the volume finds a cone that is missing.
4. **The sizes.** Wrong or unclear lines in 23 entries: missing cones, half circles that could bend either way, sides "bent up" that go down, a wrong edge, ribs told twice, the way a row runs, where a thread starts, and what is copied.
5. **Tests.** 10 new ones for the sizes, 4 new shape cases, and Rust tests for the panel.

## Unproven

- `tools/challenge.mjs` has not run since the second pass. We changed the lines in `content/challenges.json` by hand to what it should write. Its shapes are the measured ones.
- `challenges.json` was measured from the lessons on this branch. `learn-029` has changed since. After joining it, run `node tools/challenge.mjs` and compare.
- The plugin: `lib.rs`, `controls.rs`, `checks.rs`, `progress.rs`, `shape.rs` and `build.rs` have never been compiled, in either build. The panel was never seen.
- `shapeMisses` in `presenter/lib/shape.mjs` and its Rust twin have never run. `test/shape-cases.json` was worked out by hand. The part of the file that measures a design did run.
- All new tests and cases: `test/shape.test.mjs`, `test/challenge.test.mjs`, 6 progress cases, 2 checker cases, the Rust tests, `plugin/learn/tests/now-you-before-a-lesson.json`.
- `npm run validate` (now also checks `content/challenges.json` against its schema) and `npm run split`. New words in the plugin were compared with the lessons by a few searches only. Goals in `challenges.json` count as lesson text there.
- The two new tutor commands, `now-you` and `check-now-you`.
- Whether nine lines of sizes and the picture fit a small window. The picture stands last, so it is the part that goes out of sight.
- Seen while reading, not ours: the test `only_properties_every_app_version_knows` in `controls.rs` lists only `text` for a heading, while headings have had `size` since the larger instructions. It likely fails already.

## How it behaves

- **Now you** is on the last page of a finished lesson that has a part, on the page that waits for an empty design, and on the first step of a lesson picked once more.
- It opens only in an empty design. It never clears one: the page asks for File > New Design, then Start.
- Right means: body count, outer size, volume, center of mass, and holes with their places, compared for each body by itself, in any quarter turn. A mirrored part passes only when the part is symmetric. Otherwise the page says it is the mirror image.
- Only **Check** judges. After a change the page says that the last answer may be old. A re-check after each change has too little fuel to read a whole part.
- A part left halfway goes on when its design is opened again, as a lesson does. If another lesson was started in between, it goes on only in the design as it is still open, not from a file opened again.
- Watch or Do it myself stays as it was for the next lesson.

What the comparison can't see: how several parts lie to each other, a part tilted by less than a quarter turn (it is refused), a cone that is missing by so little that the volume hides it, and a mirror image whose size, volume, center of mass and holes are all symmetric (it passes).

## What a person has to write

1. **18 lessons with something missing** (`todo`), not offered until then: sweep-loft, sheet-metal, combine-bodies, construction-planes, draft-and-split, text-and-emboss, pattern-on-path, molded-part-features, hems-and-folds, weldment-details, guided-lofts, variable-fillets, capstone-frame, capstone-surface-scoop, capstone-tool-holder, capstone-cookie-cutter, capstone-pen-cup, capstone-picture-frame-corner.
2. **47 goals** that only repeat the lesson's name. One sentence that says what the part is.
3. **Six other notes**: to which side a hem folds (enclosure, laptop riser), which sides are open (molded case), which edges are round (key holder, headphone hanger), and a long outline (caster wheel).
4. Then put what you wrote in `by_hand`, so that the tool keeps it.

## Left out

- look-around: It makes no part.
- first-sketch: It makes no part.
- pin-it-down: It makes no part.
- parameters: It is about named sizes and saved sets of them. The part is a plain block.
- materials-and-mass: It is about materials. The parts are plain blocks.
- first-drawing: It makes a drawing. The part is only there to be drawn.
- config-suppression: It is about saved sets of sizes for one part.
- exploded-view: It is about a view. The parts are there from the start.
- assembly-drawing: It makes a drawing. The parts are only there to be drawn.
- detail-break-views: It makes a drawing. The part is only there to be drawn.

## For the owner to decide

1. Offer only lessons with an empty `todo`? We do. The other 18 show no button.
2. Is a finished lesson needed first? We say yes. Then the button never appears for someone who skipped the lesson.
3. The version numbers of the plugin are unchanged.
4. The order of merging: join-panel, step-over and find change the same files (`lib.rs`, `controls.rs`). We suggest join-panel first, then this one.

A path in the brief that isn't there: the folder with the lane's name and `.in` at the end.

## Ten generated texts

### 1. shell-hole

**Hollow a block into an open box, then put a simple hole and a counterbored hole in its floor.**

- Outside: 60 wide, 40 deep and 20 high. All sizes are in mm.
- Hole 6 across, right through, seen from the top: 18 from the left, in the middle from front to back.
- Hole 6 across with a step 12 across and 2 deep, right through, from the top, starting 16 in from the top: 42 from the left, in the middle from front to back.
- Hollow, with walls 4 thick, open at the top.

Hint names, in order: New Sketch, Rectangle, Extrude, Shell, Hole, Hole.

### 2. revolve

**Make the part from the lesson "Revolve: round parts" again.**

- Outside: 64 wide, 64 deep and 30 high. All sizes are in mm.
- Hole 20 across, right through, seen from the top: in the middle from left to right, in the middle from front to back.
- Turned, one half of it seen from the front: rectangle 10 x 30, 10 from the line it spins around and in the middle from bottom to top.
- Turned, one half of it seen from the front: rectangle 12 x 4, 20 from the line it spins around and right at the bottom.

Hint names, in order: New Sketch, Rectangle, Revolve, New Sketch, Rectangle, Revolve.

For a person: goal: say what the part is.

### 3. primitive-solids

**Build a toy rocket without a sketch, from ready-made shapes: a cylinder, a cone, a ball and two boxes.**

- Outside: 36 wide, 20 deep and 59 high. All sizes are in mm.
- Solid: a cylinder 20 across, its center in the middle from left to right and in the middle from front to back. It goes 40 high, 4 from the bottom.
- Solid: a cone 20 across that ends in a point, its center in the middle from left to right and in the middle from front to back. It goes 15 high, right at the top.
- Solid: a ball 4 across, its center in the middle from left to right, in the middle from front to back and 4 from the bottom.
- Solid: a block 15 wide, 2 deep and 4 high, right at the right, in the middle from front to back and right at the bottom.
- Solid: a block 15 wide, 2 deep and 4 high, right at the left, in the middle from front to back and right at the bottom.

Hint names, in order: Cylinder, Cone, Sphere, Box, Box.

### 4. capstone-bracket

**Make a wall bracket.**

- Outside: 40 wide, 30 deep and 40 high. All sizes are in mm.
- 2 times hole 5 across, right through, seen from the top: at (25, 7) and (25, 23). The numbers in brackets are counted from the left and from the front.
- Solid, seen from the front: shape from (0, 0) to (40, 0), (40, 4), (4, 4), (4, 40), (0, 40), (0, 0). It goes the whole way from front to back. The numbers in brackets are counted from the left and from the bottom.
- Round edges, radius 2: the edge you see as a point, looking from the front, at (4, 4). The numbers in brackets are counted from the left and from the bottom.

Hint names, in order: New Sketch, Line, Dimension, Extrude, Fillet, Hole, Hole.

For a person: goal: say a little more about the part.

### 5. capstone-stepped-shaft

**Make a stepped shaft.**

- Outside: 16 wide, 16 deep and 50 high. All sizes are in mm.
- Turned, one half of it seen from the front: shape from (0, 50) to (4, 50), (4, 30), (8, 30), (8, 0), (0, 0), (0, 50). The numbers in brackets are counted from the line it spins around and from the bottom.
- Slanted edges, 0.5: the circle 8 across, right at the top and the circle 16 across, right at the bottom.
- M8x1.25 thread, 10 long, starting at the top, really cut, not only marked.
- Cut away, seen from the front: rectangle 4 x 15, in the middle from left to right and 5 from the bottom. It goes 10 from front to back, starting 2 past the front.

Hint names, in order: New Sketch, Line, Revolve, Chamfer, Thread, New Sketch, Rectangle, Extrude.

For a person: goal: say a little more about the part.

### 6. capstone-cable-clip

**Build a printable C-shaped cable clip with a constrained profile, rounded inside corners and a simple desk mounting hole.**

- Outside: 32 wide, 16 deep and 16 high. All sizes are in mm.
- Hole 4 across, right through, seen from the top: 26 from the left, in the middle from front to back.
- Solid, seen from the front: shape from (0, 0) to (32, 0), (32, 3), (3, 3), (3, 13), (20, 13), (20, 16), (0, 16), (0, 0). It goes the whole way from front to back. The numbers in brackets are counted from the left and from the bottom.
- Round edges, radius 2: the edge you see as a point, looking from the front, at (3, 3). The numbers in brackets are counted from the left and from the bottom.
- Round edges, radius 2: the edge you see as a point, looking from the front, at (3, 13). The numbers in brackets are counted from the left and from the bottom.

Hint names, in order: New Sketch, Line, Dimension, Extrude, Fillet, Fillet, Hole.

### 7. capstone-planter

**Make a small plant pot: draw half of it, spin it, hollow it out, add four holes for the water and round the rim.**

- Outside: 99.23 wide, 99.23 deep and 60 high. All sizes are in mm.
- 4 times hole 4 across, right through, seen from the top: at (34.61, 49.61), (49.61, 34.61), (49.61, 64.61) and (64.61, 49.61). The numbers in brackets are counted from the left and from the front.
- Turned, one half of it seen from the front: shape from (0, 0) to (30, 0), (50, 60), (0, 60), (0, 0). The numbers in brackets are counted from the line it spins around and from the bottom.
- Hollow, with walls 3 thick, open at the top.
- Round edges, radius 1: the circle 100 across, right at the top.

Hint names, in order: New Sketch, Line, Revolve, Shell, Hole, Circular Pattern, Fillet.

### 8. capstone-soap-dish

**Build a soap dish with round corners, thin walls, five slots for the water and smooth edges.**

- Outside: 110 wide, 75 deep and 18 high. All sizes are in mm.
- Round edges, radius 8: front left, front right, back right and back left.
- Hollow, with walls 3 thick, open at the top.
- Cut away, seen from the top: slot 35 long and 4 wide with round ends, 18 from the left and in the middle from front to back. It goes 3 deep from the bottom. 5 of these in a row, going to the right, 17 from one to the next.
- Round edges, radius 0.75: top front and the edge you see as a point, looking from the side, at (3, 18). The numbers in brackets are counted from the front and from the bottom.
- Round edges, radius 0.75: bottom front.

Hint names, in order: New Sketch, Rectangle, Extrude, Fillet, Shell, New Sketch, Slot, Extrude, Rectangular Pattern, Fillet, Fillet.

### 9. capstone-hook-rail

**Make a rail for the wall: a long plate, two screw holes and three equal hooks.**

- Outside: 220 wide, 44 deep and 28 high. All sizes are in mm.
- 2 times hole 4.5 across with a cone 9 across at 90°, right through, from the top, starting 22 in from the top: at (12, 16) and (208, 16). The numbers in brackets are counted from the left and from the front.
- Solid, seen from the top: rectangle 220 x 32, in the middle from left to right and right at the front. It goes 6 high, right at the bottom.
- Solid, seen from the side: shape from (12, 6) to (44, 6), (44, 28), (38, 28), (38, 12), (12, 12), (12, 6). It goes 8 from left to right, 30 from the left. The numbers in brackets are counted from the front and from the bottom. 3 of these in a row, going to the right, 70 from one to the next.
- Round edges, radius 2: the edge you see as a point, looking from the side, at (12, 6). The numbers in brackets are counted from the front and from the bottom.

Hint names, in order: New Sketch, Rectangle, Extrude, Hole, Hole, New Sketch, Line, Extrude, Rectangular Pattern, Fillet.

### 10. capstone-plant-label

**Make a label for a plant pot: a thin tag with a point, a sunken field to write on and a hole for a string.**

- Outside: 40 wide, 120 deep and 3 high. All sizes are in mm.
- Hole 4 across, right through, seen from the top: in the middle from left to right, 111 from the front.
- Solid, seen from the top: shape from (20, 0) to (40, 20), (40, 120), (0, 120), (0, 20), (20, 0). It goes the whole way from bottom to top. The numbers in brackets are counted from the left and from the front.
- Cut away, seen from the top: rectangle 22 x 45, in the middle from left to right and 55 from the front. It goes 0.5 deep from the top.
- Round edges, radius 3: back left and back right.

Hint names, in order: New Sketch, Line, Dimension, Extrude, New Sketch, Rectangle, Extrude, New Sketch, Circle, Dimension, Extrude, Fillet.
