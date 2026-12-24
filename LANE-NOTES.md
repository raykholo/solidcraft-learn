# Lane notes: find the lesson for what you want to do

Branch `wip/learn-find`, on top of `learn-029` (671a375). By the owner's rule for this lane, nothing was built, compiled,
tested or linted, and no gate was run. The code was read through instead.

## What is there

| Part | Where |
|---|---|
| The index and what writes it | `content/index.json` (88 lessons, 238 single steps), `tools/index-lessons.mjs`, `npm run index` |
| The matcher, twice | `plugin/learn-src/src/search.rs` and `presenter/lib/search.mjs`; both run `test/search-cases.json` |
| The panel | a form with **Find** and **Topic** above the list, in both manifests and `describe()`; entries `find` and `topic` |
| Picking a step | row `r05-06-01` is lesson 6, step 1; the earlier steps play as when a lesson is resumed, then the page says so |
| Recommended next | row `00`, above lesson 1; the press works out which lesson that is |
| The tutor | `node tools/tutor.mjs search <words>` |
| Tests, not run | `test/search.test.mjs`, tests in `search.rs`, `find_tests` in `lib.rs`, three `plugin/learn/tests/pick-*.json` |

## What was run

- `node tools/index-lessons.mjs`: wrote the index. Run twice with the same tool and lessons, the file had the same SHA-256.
- The JavaScript matcher, for the searches below. `test/search-cases.json` holds what it gave, after we read the rows. So
  these cases show that the two matchers agree and that nothing moves. They don't show that the choice of rows is right.
  "weldment" was added later, with its rows worked out by hand.
- `node tools/tutor.mjs search round an edge`: printed the rows.

## The searches

"6/1" is lesson 6, step 1.

| Typed | Lessons | Single steps |
|---|---|---|
| a thread | 30 Coils and threads; 19 Threaded holes; 57 Capstone: jar lid; 59 Capstone: stepped shaft; 65 Capstone: hose adapter; 82 Capstone: bottle cap | Thread 30/3; Cosmetic thread 19/6 |
| round an edge | 6 Fillet and chamfer; 43 Variable fillets; 66 Capstone: control knob; 73 Capstone: soap dish; 79 Capstone: drink coaster; 71 Capstone: bookend | Fillet 6/1; Variable radius fillet 43/2 |
| a drawing | 44 Your first drawing; 48 Assembly drawing; 11 Sketch tools; 49 Detail and break views; 50 Capstone: wall bracket; 51 Capstone: hinge | Create Drawing 44/4; Drawing dimension 44/6 |
| sheet metal | 15 Sheet metal; 36 Sheet metal flanges; 39 Hems and folds; 69 Capstone: laptop riser | Sheet metal rule 15/1; Unfolding sheet metal 15/13 |
| fillet | 6 Fillet and chamfer; 43 Variable fillets; 11 Sketch tools; 8 Your first real part; 23 Capstone: phone stand | Fillet 6/1; Sketch Fillet 11/14; Variable radius fillet 43/2 |
| filet | 6 Fillet and chamfer; 43 Variable fillets; 11 Sketch tools; 8 Your first real part; 23 Capstone: phone stand | Fillet 6/1; Sketch Fillet 11/14; Variable radius fillet 43/2 |
| chamfr | 6 Fillet and chamfer; 43 Variable fillets; 7 Editing history; 59 Capstone: stepped shaft; 65 Capstone: hose adapter; 74 Capstone: door wedge | Chamfer 6/5; Two-distance chamfer 43/6 |
| BEVEL! | 6 Fillet and chamfer | Chamfer 6/5 |
| screw | 10 Shell and hole; 19 Threaded holes; 30 Coils and threads; 33 Molded part features | Screw clearance 19/2; Screw boss 33/4; Fastener (screw, nut) 37/13; Counterbore 10/3 |
| bolt | 19 Threaded holes; 30 Coils and threads; 37 Standard fasteners | Thread 30/3; Nut 37/15; Screw clearance 19/2; Tapped hole 19/6; Resize Part 37/16 |
| copy | 25 Move, copy and scale; 9 Mirror and pattern; 27 Slots and polygons; 32 Pattern on Path | Move / Copy 25/2; Body copy 25/4; Mirror 9/1; Pattern 9/2 |
| hollow | 10 Shell and hole; 54 Capstone: molded case; 57 Capstone: jar lid; 70 Capstone: planter pot; 78 Capstone: pen cup | Shell 10/1 |
| hollow a box | 10 Shell and hole; 54 Capstone: molded case | none |
| lid | 57 Capstone: jar lid; 30 Coils and threads; 33 Molded part features | Thread 30/3; Lip 33/7; Snap Fit 33/9 |
| bend | 11 Sketch tools; 15 Sheet metal; 36 Sheet metal flanges; 39 Hems and folds | Bend allowance 36/8; Bend radius override 36/6; Refold 15/14; Fold 39/10 |
| holes | 10 Shell and hole; 19 Threaded holes; 27 Slots and polygons; 31 Direct edits | Hole 10/2; Tapped hole 19/6; Screw clearance 19/2; Delete Face 31/5 |
| holow | 10 Shell and hole; 54 Capstone: molded case; 57 Capstone: jar lid; 70 Capstone: planter pot; 78 Capstone: pen cup | Shell 10/1 |
| 3d print | none | Make a print file 8/15 |
| save | 45 Configurations and suppression; 47 Exploded view; 58 Capstone: parameter-driven phone stand; 13 Parameters and configurations | Save 8/14 |
| spring | 30 Coils and threads | Coil 30/1 |
| hinge | 51 Capstone: hinge; 14 Components and joints | Revolute joint 14/10 |
| parts list | 48 Assembly drawing; 51 Capstone: hinge | Parts List 48/5 |
| how much does it weigh | 38 Materials and mass | Material 38/5 |
| make a hole for a screw | 10 Shell and hole; 19 Threaded holes; 37 Standard fasteners; 61 Capstone: pipe clamp; 63 Capstone: shelf bracket; 71 Capstone: bookend | Screw clearance 19/2; Tapped hole 19/6 |
| put in a screw | 10 Shell and hole; 19 Threaded holes; 30 Coils and threads; 33 Molded part features | Screw clearance 19/2; Screw boss 33/4; Fastener (screw, nut) 37/13; Counterbore 10/3 |
| wall hook | 76 Capstone: wall hook rail | none |
| mirror | 9 Mirror and pattern; 18 Sketch constraints; 41 Assembly patterns; 63 Capstone: shelf bracket; 88 Capstone: picture frame corner | Mirror 9/1; Mirror Components 41/7; Symmetry 18/9 |
| f | 2 Your first sketch; 4 Extrude: from flat to solid; 6 Fillet and chamfer; 8 Your first real part | Face 4/4; Fillet 6/1; Flange 15/5; Fold 39/10 |
| xyzzy | none | none |
| hole, topic Holes and screws | 10 Shell and hole; 19 Threaded holes; 37 Standard fasteners; 50 Capstone: wall bracket; 52 Capstone: electronics cover | Hole 10/2; Tapped hole 19/6; Screw clearance 19/2 |
| (nothing), topic Tube frames | 17 Weldments; 40 Weldment details; 53 Capstone: table frame | none |
| drawing, topic Bent sheet metal | none | none |
| weldment, topic Tube frames | 17 Weldments; 40 Weldment details; 53 Capstone: table frame | Weldment 17/1 |
| rond corner | 88 Capstone: picture frame corner; 6 Fillet and chamfer; 11 Sketch tools; 28 Text and emboss | Fillet 6/1; Chamfer 6/5; Gusset 40/13; Sketch Fillet 11/14 |

## What a second reading changed

Every call was looked up at its definition, and the panel's behavior in SolidCraft 0.70.0's own source. We found nothing
that would not compile. Three things gave a wrong result:

1. **"Recommended next" stood at the bottom of the list.** SolidCraft puts rows whose names are numbers first and all others
   after them. `00-07` is no number, so it came after lesson 88. The row is `00` now.
2. **A step picked earlier could come back.** Its number stayed when a lesson was found again in its design, and the page
   could then promise to build up to a step nobody had asked for. It is cleared now.
3. **A topic hid 14 single steps of its own lessons.** "Weldment" counted as sketching, because its step draws a sketch, so
   choosing Tube frames hid it. A new word now takes a topic its lesson has. Those 14 lines of `content/index.json` were
   changed by the same rule but not by the tool: `npm run index` should leave the file as it is.

A panel that opens also no longer writes the list twice, which cost fuel. That source also settled two questions: a text field
sends its value for each letter and keeps what is being typed, and a choice sends its text.

## Unbuilt and unproven

1. **The Rust compiles nowhere yet**, in neither build. The Rust matcher has not been compared with the JavaScript one.
2. **`npm run ci` has not been run**, so neither the new tests nor `check-split` on the new sources. We looked for
   the topics' names and the panel's new phrases in the lessons by hand and found none; comments were only read.
3. **Typing in the real app.** Read in the source of 0.70.0, not tried. Each search clears the panel's data and writes it all
   again, since data can't take rows out of a list. If the list flickers, look at `look_for`. Our own build's host was not read.
4. **The recommended row** is worked out again at the press. If the learner finished that lesson in another design meanwhile,
   the press opens the next one, not the one the row names.
5. **Fuel.** `find` and `topic` are edit entries with the full budget. `shown` has the small budget of a listener and now also
   reads the rows of a search that is on: measure it with a long one, such as the topic Projects. The released build stores one page more, about 6 KB by estimate, of its 64 KiB.
6. **The first search after an install, in the released build**, takes the long way once: there is no page yet to put the rows in.

## For the owner to decide

1. **Does a step picked by itself count as progress?** Now it does, as when a lesson is resumed: the steps we built are noted
   as done, Start goes on from there (also for someone who was further on in that lesson), and finishing the last step marks the whole lesson done. We'd rather not count it, but
   that changes what is stored, so we left it.
2. **"Recommended next" starts at the front.** Someone who began at lesson 40 gets lesson 1. That is what was asked for; Start
   still goes on from where they were.
3. **The topics' names** (Sketching, Solid shapes, Holes and screws and so on) are ours. "Sheet metal" is a lesson's
   title, which the split check does not allow in the plugin's sources, so that topic is "Bent sheet metal".

## When merging

- `wip/learn-listener-fuel`, `wip/learn-plain-messages`, `wip/learn-step-over` and `wip/learn-now-you` also change files this
  branch changes (`lib.rs`, `tools/tutor.mjs`, `tutor/SKILL.md`). None of them has a search.
- `wip/learn-step-over` and `wip/learn-now-you` each add an entry named `again`, one for "Start over" and one for "Now you".
  One of the two needs another name before both go in.
- Two existing lines grew by one number each: the group of the Lessons tab in `plugin.json` and `plugin.next.json`. Without
  that the field would not show. All else in the manifests is added at the end of a list.
- Lessons that changed in the meantime need `npm run index`.
- SolidCraft's docs were read at version 0.70.0, the version in `.solidcraft-version`.
