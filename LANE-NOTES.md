# Lane notes: messages in plain words, on the current state

`tools/cases/known.mjs` exists, so this copy is the right one. Nothing here was built, run or tested.

## What is written

1. **The draft is on this branch.** Where both had changed the same thing, the current state won: a lesson's `size_say` still comes first when a body is in the wrong place, and the words for exploded views and for "one of several holes" are the current ones. The draft's own versions of those were taken out.
2. **Why the two checks were red.** We read the old run's log on GitHub (reading only).
   - `check-split.mjs`: the draft said "click its icon in History", which also stands in two lessons. It is worded differently now. By looking phrases up we found two more against today's lessons ("its material and its size", "is on the Assemble tab") and changed them.
   - `cargo test --lib`: one test failed, the one that reads every lesson. Four messages still had coordinates: lesson `threaded-holes`, steps `head-seat` and `tap`, and lesson `capstone-drawer-handle`, steps `left-tap` and `right-tap`. The code looked for " hole at (", but a thread or a counterbore stands between "hole" and "at". It looks for both parts now.
3. **A body in the wrong place** names one side, the one that is off the most. When two are off by the same, the first of left, right, front, back, bottom, top is told. One decimal, two under 1 mm. With several bodies the name follows ("the top of Body2").
4. **Zoom.** The message says which way to zoom. The words about Finish Sketch no longer came up in the current code for such a step. One more wrong message could: "An earlier step is open", in a sketch opened again that stands before later steps. A step about the view skips that now.
5. **Corners that don't meet.** When all the lines and arcs a step asks for are there, and a closed shape is missing, both checkers look for ends that nothing else ends at. They say so, with the smallest gap, before any size that is missing. For this the plugin now also reads where lines end in steps that ask for a closed shape.
6. **The welcome-back text** was joined in `controls.rs` (`data`, the path `/all`) into one heading. The declared panel has two headings now: the greeting or the lesson's name (`/all`), and what to do (`/then`). `plugin.next.json` declares the second one.

Also changed, because the new sentences needed it:

- `log.rs`: the log promises to hold nothing from a design. Some new sentences carry a body's name, a material's name or what someone typed on a drawing. The log leaves those out.
- `tools/lib/learnlog.py`: the report counts "a side is off" and "a hole is off" as something in the wrong place.
- `test/check-cases.json`: 60 new cases. A case may have `told`, the panel's exact sentence. The Rust test compares it; the other checker has no panel and skips it. 87 cases have one.

## What a second reading changed

We looked up every call at its definition and found nothing that would keep the code from compiling. Reading is no proof, so the commands below still have to run. These would have told a learner something wrong, and are mended:

- **Too little freedom was called too much.** Where a step asks for at least 2 ways to move and only 1 is left (lesson `sketch-tools`, step `equal`), the panel asked for one more rule. It now says that there is one too many.
- **An earlier hole could get the blame.** Several steps list only their own new hole, so a right hole from an earlier step could be named as wrong, with the advice to undo it. One hole is named now only when no other unlisted hole is less than twice as far from the place. Otherwise the panel uses the older, general sentence.
- **A body left on top of another.** When a new body has the same corners as an earlier, unlisted one, the later one is named.
- **A point out of place** was measured in the open or last sketch, also when the checker had judged another one. Both now go by the same sketch.
- **The log** wrote a search for overlaps that didn't finish down as parts that overlap.

What is left: a hole or a body that is far off, while an earlier unlisted one is much nearer, still puts the blame on the earlier one. The lessons can end that by listing the earlier ones too (see the second table for lessons).

## Old and new sentences

What stands behind "Not quite" or "Still needed" is shortened with "…" where it did not change in meaning. Numbers and names are examples.

### In both checkers

| Old | New |
|---|---|
| Still needed: a body from (0, 0, 0) to (80, 50, 8). / Not quite: the part now ends in the wrong place. … / Not quite: a part isn't as big as it should be, or not in its place. … | Not quite: the right side is 20 mm too far left. Compare the numbers with the task; the Undo arrow at the top takes back your last step. |
| the same, with several bodies | Not quite: the bottom of Body2 is 4 mm too high. Compare the numbers … |
| the same, when every body there belongs elsewhere | Still needed: one more part where the task says. |
| Not quite. That was the other way. Go back, and keep going. | Not quite. That was the other way. Zoom out until it looks smaller. |
| the same, for a step that zooms in | Not quite. That was the other way. Zoom in until it looks bigger. |
| Still needed: 1 closed shape. (all lines there, a corner open) | Not quite. The corners don't meet: two ends are 2 mm apart. Drag one end onto the other. |

### In the panel: sketches

| Old | New |
|---|---|
| Not quite: this sketch is on another plane. … and click the little house (bar at the bottom) so every plane shows. Then start it again on the … | Not quite: this sketch is on another plane. … then the little house (bar at the bottom) to show every plane. Start it again on the … |
| Not quite: a corner or a point isn't in its place. … | Not quite: one end is 5 mm too low and 2 mm too far right. Drag it to its place, or click the Undo arrow at the top and draw it again. |
| the same, for a circle or an arc | Not quite: one center is 5 mm too far left. Drag it to its place, … |
| the same, on a slanted sheet | Not quite: one end is in the wrong place. Drag it to its place, … |
| the same, with nothing drawn | Still needed: a line or circle that reaches the place the task gives. |
| Still needed: two ends that meet at (19, 30). | Not quite: two lines should meet in one corner, and they don't. Drag the end of one onto the end of the other until they join. |
| Still needed: fully defined. / Still needed: exactly 0 degrees of freedom left (now 2). | Not quite: part of the sketch can still move, so a size or a place is missing. Drag a corner to see what moves, then give that part what the task says. |
| Still needed: exactly 1 degree of freedom left (now 2). | Not quite: the sketch can still move more than it should. Compare its sizes and rules with the task, and add the one that is missing. |
| Still needed: exactly 2 degrees of freedom left (now 1). | Not quite: the sketch has one size or rule more than it needs. Click the Undo arrow at the top to take back the last one. |
| Still needed: not fully defined. | Not quite: nothing in the sketch can move any more, and here something should. Click the Undo arrow at the top to take back the last size. |
| Still needed: at least 2 equal constraints. | Still needed: the rule equal, 2 times in all. Click the button with that name, then what the task names. |
| Still needed: at least 1 tangent constraint. | Still needed: the rule tangent. Click the button with that name, then what the task names. |
| Still needed: a dimension set to width. | Still needed: a dimension set to width. Double-click the number of that dimension and type the name instead. |
| Still needed: MAKE 8 mm high (found 12 mm). | Not quite: the text MAKE is 12 mm high, and it should be 8 mm. Double-click the text to change its Height. |
| Still needed: the sketch finished. | Still to do: click Finish Sketch, then press Next. |

### In the panel: holes and parts

| Old | New |
|---|---|
| Not quite: a hole is missing, or its size or place is off. … (one place asked for) | Not quite: a hole is 5 mm too far right and 2 mm too far forward. Click the Undo arrow at the top until it is gone, then make it again and compare the place with the task. |
| the same, right as seen from above | Not quite: a hole begins 8 mm too low, maybe on another face. Click the Undo arrow … |
| the same, with another size | Not quite: the hole is 7.5 mm across, and it should be 5 mm. Change it with a double-click on its icon in History. |
| the same, without its cone | Not quite: the hole should widen to a cone 8 mm across, at 90 degrees (Countersink). Change it … |
| Still needed: a 4.5 mm hole with an 8 mm counterbore 3 mm deep at (10, 30, 8). | Not quite: the hole should have a step 8 mm across and 3 mm deep (Counterbore). Change it … |
| Still needed: an M4 tapped hole (3.3 mm drill) at (30, 10). | Not quite: the hole should have an M4 thread. Change it … |
| the same, with no hole there | Still needed: an M4 tapped hole (3.3 mm drill). Compare the place with the task. |
| Not quite: a hole is missing, or its size or place is off. … (one plain hole asked for, none there) | Still needed: a 4 mm hole. Compare the place with the task. |
| Still needed: 1 body. | Still needed: a solid part. Compare your last step with the task. |
| Still needed: Body1 made of Steel (now Default). | Still needed: Steel for Body1, which has no material yet. The Material button is on the Manage tab. |
| Still needed: Body1 made of Steel (now Aluminum). | Not quite: Body1 is made of Aluminum, and it should be Steel. The Material button is on the Manage tab. |
| Still needed: Body1 at 8 g (now 4). | Not quite: Body1 weighs 4 g, and it should weigh 8 g. Compare its size and its material with the task. |
| Still needed: Body1 at 8 g (now unknown). | Not quite: Body1 has no weight yet. Give it the material from the task; the Material button is on the Manage tab. |
| Still needed: a body named Body3. | Still needed: a body named Body3. The Browser lists the bodies by name. |

### In the panel: steps, numbers, tables

| Old | New |
|---|---|
| Still needed: one of: a … \| a … | the sentence for the first of those ways |
| Still needed: no extrude with an error. | Not quite: the extrude didn't work out and shows an error. Open it with a double-click on its icon in History, and compare what it asks for with the task. |
| Still needed: the History marker moved before the extrude. | Still to do: the thin mark in History belongs left of the extrude. Drag it there. |
| Still needed: the History marker moved past the extrude. | Still to do: the thin mark in History belongs right of the extrude, at the far end. Drag it there. |
| Still needed: Offset 20 in the construction plane (found 3 cm). | Not quite: Offset in the construction plane is 3 cm, and it should be 20. Change it with a double-click on its icon in History. |
| Still needed: Quantity 3 in the rectangular pattern. | Not quite: the rectangular pattern should have Quantity 3. Set it with a double-click on its icon in History. |
| Still needed: the fillet suppressed. | Not quite: the fillet is still on, and it should be switched off. In Config Table, tick its Suppress box in the active row. |
| Still needed: the rectangular pattern not suppressed. | Not quite: the rectangular pattern is switched off, and it should be on. In Config Table, clear its Suppress box in the active row. |
| Still needed: a parameter named depth. | Still needed: a parameter named depth. Open Parameters to add it. |
| Still needed: width = 60 (now 40). | Not quite: width is 40, and it should be 60. Open Parameters to change it. |
| Still needed: a configuration row named Long. | Still needed: a row named Long. In Config Table, the button Add configuration makes a row. |
| Still needed: a height column. | Still needed: a column for height. In Config Table, the button Add column makes one. |
| Still needed: width = 45 in Compact (now 30 mm). | Not quite: in the row Compact, width is 30 mm, and it should be 45. Open Config Table to change that number. |
| Still needed: configuration Thick active (now Single). | Still to do: make Thick the active row. In Config Table, press the Activate button beside Thick. |
| Still needed: a sheet rule named Channel stock. | Still needed: a sheet metal rule named Channel stock. Open Sheet Rules and give a new rule this name. |
| Still needed: Bend Radius 2 in Fold stock (now 3). | Not quite: Bend Radius in Fold stock is 3, and it should be 2. Open Sheet Rules and choose Fold stock to change it. |

### From the draft, for the lane that has assembly and drawing checks

We left these as the draft had them, but for one phrase that a lesson shares. That lane's words win.

| Old | New |
|---|---|
| Still needed: a component named Arm. | Still needed: a component named Arm. From Bodies makes one; look on the Assemble tab. |
| Still needed: Base grounded. | Still to do: Base should be held in place. Use the command Ground on it. |
| Still needed: Arm free to move. | Not quite: Arm is held in place, and it should be free to move. Click the Undo arrow at the top to take the last Ground back. |
| Still needed: a revolute joint at 60° (now 30). | Not quite: the joint is at 30°, and it should be at 60°. Use Drive Joints and type that angle. |
| Still needed: Pivot at 30° (now unknown). | Not quite: Pivot should be at 30°. Use Drive Joints and type that angle. |
| Still needed: Pivot as a revolute joint. | Not quite: the joint Pivot is of another type, and it should be revolute. Click the Undo arrow at the top until it is gone, then make it again with that Type. |
| Still needed: a revolute joint. | Still needed: a joint of the type revolute. The buttons for joints are on the Assemble tab. |
| Still needed: a joint named Hinge. | Still needed: a joint named Hinge. Compare the names of your joints with the task. |
| Not quite: there is 1 overlapping pair too many. … | Not quite: Pin and Plate overlap, and they shouldn't. Compare their sizes and places with the task. |
| the same, when some should overlap | Not quite: these overlap now: Pin and Plate. Compare with the task which parts should, and how many. |
| Still needed: 1 overlapping pair. | Still to do: two parts should overlap here, and none do. Compare their sizes and places with the task. |
| Still needed: a complete interference check. | Not quite: the search for overlaps didn't get through. Press Next to run it again. |
| Still needed: a saved exploded view. | Still needed: an exploded view with the name in the task. Compare how it is spelled, too. |
| Still needed: an open drawing. | Still needed: a drawing. Drawings have a workspace of their own: open it, and make a drawing there. |
| Still needed: title "Bracket" in the title block (now "Plate"). | Not quite: the title on the sheet says Plate, and it should say Bracket. Double-click it to change it. |
| the same, with nothing there | Still needed: Bracket as the title on the sheet. Double-click its place in the title block and type it. |

### The panel as it opens

| Old | New |
|---|---|
| One heading: "Welcome back. Press Start to go on with lesson 5: …" | Two headings: "Welcome back." and "Press Start to go on with lesson 5: …" |

## What a lesson should change

No lesson was touched. `say` goes into the entry of `boxes` named here; the rest of the step stays.

| Lesson | Step | Exact JSON |
|---|---|---|
| `exploded-view` | `lift` | the third hint quotes words the panel no longer says: `"Not right yet? The number was not 1. Use Undo once, then save the view again."` |
| `exploded-view` | `spread` | the third hint, for the same reason: `"Not right yet? The number was not 2. Use Undo once, then save the view again."` |
| `draft-and-split` | `split` | first entry of `boxes`: `"say": "The block should be cut across its length, into a left and a right half. Click the Undo arrow at the top, then split it once more, with YZ as the Splitting tool."` |
| `move-copy-scale` | `rotate` | second entry of `boxes`: `"say": "The copy should turn around its bottom corner, far left. Click the Undo arrow at the top, then set Pivot there and Z Angle to 90."` |
| `move-copy-scale` | `scale` | second entry of `boxes`: `"say": "The copy should shrink toward its bottom corner nearest you. Click the Undo arrow at the top, then set Base point there."` |
| `weldment-details` | `brace` | third entry of `boxes`: `"say": "The brace belongs in the inner corner, on top of the lying tube, with both legs 60 long and 4 thick."` |

So that a right part from an earlier step is never named, these steps can list it too. Each entry is added to the step's `boxes`:

| Lesson | Step | Exact JSON |
|---|---|---|
| `components-joints` | `arm` | `{"min": [-20, -20, 0], "max": [20, 20, 4]}` |
| `assembly-drawing` | `block` | `{"min": [0, 0, 0], "max": [40, 30, 4]}` |
| `capstone-hinge` | `leaf-2-plate`, `leaf-2-barrel`, `leaf-2` | `{"min": [-25, -4, 0], "max": [4, 4, 9]}` |
| `capstone-hinge` | `pin` | `{"min": [-25, -4, 0], "max": [4, 4, 9]}, {"min": [-4, -4, 11], "max": [25, 4, 20]}` |
| `capstone-pipe-clamp` | `block-2` | `{"min": [-25, -10, -10], "max": [25, 10, -0.5]}` |

The same goes for holes. In these steps, copy the entry of `holes` from the earlier step into this one's list: `threaded-holes` (`clearance` into `head-seat`; both into `tap`), `fasteners` (`lower-hole` into `upper-hole`), `capstone-drawer-handle` (`left-tap` into `right-tap`), `capstone-bookend` (`first-hole` into `second-hole`), `capstone-hook-rail` and `capstone-key-holder` (`mount-1` into `mount-2`), `capstone-curtain-bracket` (`lower-screw` into `upper-screw`).

## What is unproven, and what would prove it

| What | Command |
|---|---|
| The Rust compiles; both checkers' shared cases; the panel's exact sentences; every message of every lesson | `cargo test --manifest-path plugin/learn-src/Cargo.toml --lib` |
| The two headings, the log, the declared panel matches the manifest | `cargo test --manifest-path plugin/learn-src/Cargo.toml --lib --features next` |
| No five words in a row shared with a lesson. We looked phrases up by hand, not every run of five. | `npm ci && npm run split` |
| The other checker's cases, and the log report | `npm test` |
| The lessons still pass their own checks | `npm run replay` |
| The package takes the new heading | `npm run plugin:build:next && node tools/check-next.mjs` |

Nobody has seen the panel with these words. Three things to look at there:

- The welcome-back page in a new design, and the page for someone new, which has an empty second line above the button.
- A rectangle with one corner open: does dragging one end onto the other join them in SolidCraft, or does it take the Coincident rule too?
- The check after each change in a sketch with many lines. More steps now read where lines end, which costs a little of the listener's fuel.

## For the owner to decide

- **Front and back.** "Too far forward" means toward someone who looks at the part from the front. After turning the view it looks otherwise. We think that is fine, since the lessons use the same words.
- **One side only.** A part that is moved as a whole also names just one side. That is what the brief asks for; the draft had told how far the whole part is off.
- **Goal and lines in a design opened again.** The panel's second heading still holds the goal and the numbered lines together. A heading for each would leave up to four empty lines on the welcome page.
