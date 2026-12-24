# Wrong answers and other right ways, lessons 51 to 70

Nothing here was run. No build, no test, no `npm run break`, no `npm run ci`. Every verdict below comes from reading
the checks, the demos and `presenter/lib/checks.mjs`.

## What is here

- `tools/cases/mistakes-51-70.mjs`: 166 steps with wrong answers.
- `tools/cases/other-ways-51-70.mjs`: 243 steps with another right way, or a sentence saying why there is none.
- We compared step names in these two files, the two old files and the lessons by reading their text. By our count
  lessons 51 to 70 have 274 steps that the tool tries (a check, a demo that changes something, not a camera step).
  All 274 have a wrong answer, and another right way or a reason.
- No step is in both an old and a new file.
- `test/cases.test.mjs`: reads the two files as data, without SolidCraft. Every case names a real step, no step is left
  out or in two files, commands and parameters are spelled as in the lessons, and no answer is the demo itself. It also
  tries four of the balance points below, and the tolerance for lesson 67, on made-up blocks and posts.

A second reading, call by call, changed three things: 57 `grips` picked the lid's edge where the bar covers it (now at
the other end), 56 `component` got its wrong answer, and 67 `hub` turned out to refuse a right one.

## Before the cases count

`tools/break-lessons.mjs` doesn't read the new files yet. It was not ours to edit. It needs the two imports and a
merge by lesson, because a lesson can have steps in both files:

```js
import { MISTAKES as MORE_MISTAKES } from "./cases/mistakes-51-70.mjs";
import { OTHER_WAYS as MORE_WAYS } from "./cases/other-ways-51-70.mjs";
// in mistakes():
const own = Object.entries({ ...MISTAKES[lesson.id], ...MORE_MISTAKES[lesson.id] }[step.id] ?? {});
// in otherWays():
const own = { ...OTHER_WAYS[lesson.id], ...MORE_WAYS[lesson.id] }[step.id];
```

After that, `npm run break` should turn red on the steps marked "case" below. Those are holes in the checks.
Lessons 51 to 70 come after the tool's `BEGINNER` limit, so a step without a case is not an error there.

## Fix these first

1. **61 `components` tells the learner to do what its check refuses.** The step says to click the upper half, then the
   lower half. Lessons 51 and 67 say that the first part clicked is held still. Then Body2 is grounded, and the check
   wants Body1 grounded. Unless SolidCraft sorts the picks, whoever follows the step reads "Not quite". Cure: swap the
   two clicks in the step, or ask for `"Body1": {}, "Body2": {}`. Case in other-ways.
2. **Wrong direction is accepted when only the volume is checked**: 57 `blank`, 60 `block`, 62 `extrude`, 66 `body`.
   The learner is stuck one to three steps later. Cure: a `boxes` entry each.
3. **Wrong end of a shell is accepted**: 54, 55, 57 and 70 `shell`. Cure: `center_of_mass`, values below.
4. **Wrong place of the first hole is accepted**: 52 and 69 `vent`, 60 `pocket-outline`. The row then runs off the part.
5. **Joints between the wrong parts are accepted**: 51 `joint`. Balloons on the wrong parts, too: 51 `balloon-*`.

## Checks that accept a wrong answer

"case" means the wrong answer is in the new file. "old step" means the step has other wrong answers in
`tools/mistakes.mjs`, so by the lane's rule we only note it. Coordinates we worked out by hand are marked "worked out".
Replay the lesson once and read the value before using them.

| Lesson, step | Accepts | Why | Smallest cure |
|---|---|---|---|
| 51 `joint` (case) | the pin instead of the upper half, if SolidCraft allows a joint between two fixed parts; a level axis from a straight edge | only the type of the joint is compared | checker: `parts: ["Body1", "Body2"]` on a joint, compared with `a` and `b` of `joint.list`. For the axis: read it from the joint, if SolidCraft gives it |
| 51 `balloon-1`, `balloon-2`, `balloons` (case) | a balloon on another part, so the pin can end up with none | only the number of balloons is compared | checker: compare the part each balloon points to |
| 52 `base` (case, if a base takes Flip) | the sheet below the drawing | volume only | `"boxes": [{"min": [0,0,0], "max": [60,40,2]}], "tolerance": 0.1` |
| 52 `near-wall` (case) | the wall at the back | same volume, same box | `"center_of_mass": {"at": [null, 15.433, null], "tolerance": 0.05, "say": …}` (worked out; the back gives 24.567) |
| 52 `hem` (case) | the wall at the back | same volume, same box | `center_of_mass` in Y, value from a replay |
| 52 `vent` (case) | right end or middle; then `vents` can't pass | no place is checked | add `{"kind": "holes", "tolerance": 8, "holes": [{"center": [14, 20], "diameter": 4}]}` |
| 52 `unfold` | Unfold and Refold in one go | the volume is the same folded or flat | add the box of the flat sheet, as lesson 69 does |
| 54 `shell` (case) | open at the bottom; then there is no floor to draw on | same volume, same box | `center_of_mass` `[null, null, 6.902]`, tolerance 0.05 (worked out; open at the bottom gives 13.098) |
| 54 `first-rib` (case) | the upper line; "Show me" in the next step then does the same line twice | the two ribs mirror each other | `center_of_mass` `[null, 19.868, null]`, tolerance 0.05 (worked out) |
| 54 `boss` (case) | any free spot on the floor | no place is checked | `center_of_mass` `[29.549, 19.729, null]`, tolerance 0.1, which allows about 4 mm (worked out) |
| 55 `walls` (case) | one wall instead of four | a surface has no volume; one body either way | `"boxes": [{"min": [0,0,0], "max": [60,40,20]}]`. First see that surface bodies report a box; lesson 35 `walls` is the same |
| 55 `cap-1` (case) | the top instead of the bottom | only counts | a box from `[0,0,0]` to `[60,40,0]` |
| 55 `cap-2` (case) | the bottom a second time, unless SolidCraft refuses it; then `stitch` can't pass | only counts | a box from `[0,0,20]` to `[60,40,20]`. Lesson 35 `top-cap` is the same |
| 55 `shell` (case) | open at the back instead of the front; the handle then hangs on the floor, and all later checks still pass | volume only | `center_of_mass` `[null, 23.950, null]`, tolerance 0.1 (worked out; open at the back gives 16.05) |
| 55 `handle` (case) | half up, half down | the box is out by 2 mm, the tolerance is 3 | add `"thick": 20` |
| 55 `round` (case) | any other edge with 0.8 | radius and "less" only | see "One new key" |
| 56 `shafts` (case) | the post at X 20; the gears then don't mesh | same volume, same box | `center_of_mass` `[19.952, 0, null]`, tolerance 0.01 (worked out; X 20 gives 19.904), as in lesson 34 |
| 56 `first-shaft` (old step) | the post at X 30 | as above | `center_of_mass` `[19.904, 0, null]`, tolerance 0.01 (worked out) |
| 57 `blank` (case) | downward, or half up and half down | volume only | a box from `[-23,-23,0]` to `[23,23,14]` |
| 57 `shell` (case) | open at the bottom | volume only | `center_of_mass` `[null, null, 4.804]`, tolerance 0.05 (worked out) |
| 57 `thread` | a left-hand thread | the volume is the same | no lesson uses another value for Hand, so there is no case. The checker would have to read Hand |
| 57 `rim` (case) | the outer edge at the bottom | same volume | `center_of_mass` in Z, tolerance 0.004, value from a replay. The two differ by about 0.01 |
| 57 `rib` (case) | the bar hanging down below the lid | thickness, depth and "more" only | add `"thick": 14` |
| 57 `grips` (case) | the bars around another axis, if they stay one body | "more" and one body only | `center_of_mass` `[0, 0, null]`, tolerance 0.1 |
| 58 `sizes` (case) | the angle in mm; then the slope can't take it | the check compares the number, not the unit | checker: a `units` map next to `values`, if `parameters.list` gives the unit |
| 58 `profile` (case) | the triangle to the left, upside down, or with its upright side at the dot | three lines and one area only | an `outline` with left −1 to 1, bottom −1 to 1, right 45 to 75. It can't see the side at the dot: that one needs a new key |
| 58 `wedge` (case) | 60 typed as a number; `narrow` fails three steps later, and its message can't say why | the box is the same | checker: let `inputs` take a text, such as `"Distance": "width"`, and compare it as typed |
| 58 `ledge` (old step) | downward | distance and "more" only | add `"thick": 103.923` |
| 58 `cable` (case) | Y as a number, so the gap leaves the middle in Wide | the volume is the same | the same text key: `"Y": "-width/2 - 5"`; it must allow other ways to write it |
| 59 `chamfers` (case) | one of the two edges, or the edge of the step | distance and "less" only | see "One new key" |
| 59 `thread` (case) | started at the step | length and "less" only | checker: read Start side |
| 59 `keyway` (old step) | half to each side, a pocket closed inside the shaft | distance and "less" only | see "One new key" |
| 59 `section` (case) | a cut above the slot, along the shaft, or in another view | only the number of sections | checker: compare the cut line, if `drawing.view.inspect` gives it |
| 59 `dimensions`, `section-size` (case) | the same size twice; a third size in the wrong view | only the number of sizes, over all views | checker: count by view: `{"Front": 2, "Section of Front": 1}` |
| 60 `block` (case) | downward, or half and half; then `pocket-sketch` can't pass | distance and "more" only | a box from `[0,0,0]` to `[90,30,25]`, tolerance 2 |
| 60 `pocket-outline` (case) | the circle anywhere on the top | only the radius | `center` with a tolerance (new; it is fixed at 0.05), `[10, 15]`, tolerance 2 |
| 60 `row` (old step) | the row toward the back, and holes that fall off the end | quantity, pitch and "less" only | `holes` with the six centers, tolerance 3, if SolidCraft lists cuts made with Extrude |
| 60 `slot-outline` (case) | across the holes, or from front to back | only lines, arcs and radii | an `outline` with left 20 to 30, right 60 to 70, bottom 2 to 4, top 6 to 8 |
| 60 `round` (old step), `last-corner` (case) | two edges of three; any other edge | radius and "less" only | see "One new key" |
| 61 `screw-2` (case), `screw-1` (old step) | the screw put in from below | the boxes are out by 1 mm, the tolerance is 1.5 | tolerance 0.5 |
| 62 `extrude` (old step) | 16 mm to one side; the hole then sits on the edge | volume only | a box from `[0,-8,0]` to `[32,8,16]` |
| 63 `support` (case) | 30 as a number, or to one side; `resize` fails eight steps later | no size is checked at all | a box from `[10,-15,0]` to `[50,15,40]`, tolerance 3; and the text key: `"Distance": "shelf_depth"` |
| 63 `diagonal` (old step) | a line anywhere on the sheet | one line only | an `outline` with left 11 to 17, right 24 to 47, bottom 1 to 7, top 14 to 37 |
| 63 `rib` (case) | sideways, and away from the corner if SolidCraft builds it | thickness and "more" only | an upper limit for the change, see "One new key" |
| 65 `shell` (old step) | only one of the two ends open | thickness and "less" only | see "One new key" |
| 65 `small-bevel` (old step), `large-bevel` (case) | any other round edge | distance and "less" only | see "One new key" |
| 65 `thread` (case) | started at the step | as in 59 | as in 59 |
| 66 `body` (case) | downward, or half and half | volume only | a box from `[-12,-12,0]` to `[12,12,16]` |
| 66 `round` (case) | the edge at the bottom | same volume | `center_of_mass` `[null, null, 7.983]`, tolerance 0.005 (worked out; the bottom gives 8.017) |
| 66 `groove-circle` (case) | the circle at the dot, or clear of the edge | only the radius | `center` `[12, 0]` with a tolerance of 0.5 |
| 66 `grip` (case) | around the red line, if some copy cuts | inputs and "less" only | `center_of_mass` `[0, 0, null]`, tolerance 0.05 |
| 66 `bore-arc` (old step) | a flatter arc through the same two ends | the radius isn't compared | add `"radii": [3]`. Clicks at 2 and 2.24 give 3.002, which passes |
| 66 `mark-shape` (case) | the mark beside the knob; then `indicator` cuts nothing | four lines only | an `outline` with left 2 to 8, right 6 to 11.5, bottom −3 to 1, top −1 to 3 |
| 66 `indicator` (case) | the whole top sunk, with the mark left standing | distance and "less" only | an upper limit for the change |
| 67 `hub-profile` (case) | against the axis, or too low; refused only at `hub` | four lines only | an `outline`, but it must also take the left side, which is just as right. Or leave it: `hub` says so one step later |
| 67 `pivot` (case) | an axis from a straight edge | only the type | as in 51 |
| 68 `stem` (case) | to the side, down, or beside the dot | one line only | an `outline` with left 0, right 0, bottom 0, top 35 to 45 |
| 68 `bend` (case) | to the left, or from the lower end | one arc only | `outline` reads line ends only; give it the arc's ends too, then right 17 to 23 |
| 68 `return` (case) | up, beside the curve, or from its start | two lines and one arc only | an `outline` with right 17 to 23 and top up to 45; checker: two ends that meet, anywhere |
| 68 `sweep` (case) | only a part of the way | "more" only | a box from `[-20,-5,-4]` to `[22,5,52]`, tolerance 3 |
| 68 `tip` (case) | an edge of the plate | radius and "less" only | see "One new key" |
| 68 `peg-circles` (case) | the pegs 20 mm apart, or in front and behind | only the radii | two `center` entries at −12.7 and 12.7, tolerance 0.3 across and 2 up |
| 68 `pegs` (case) | one peg of two | the box is the same | `center_of_mass` in X, tolerance about 0.4, value from a replay. One missing peg moves it by about 0.7 |
| 69 `vent` (case) | right end or middle; then `vents` can't pass | no place is checked | `holes` with `[60, 100]`, tolerance 20 |
| 70 `profile` (case) | beside the upright line, below the dot, or with the narrow end up | four lines only | an `outline` with bottom −1 to 1, top 55 to 65, width 45 to 55, and left or right at 0. The narrow end up needs a key of its own |
| 70 `shell` (case) | open at the bottom or at the slanted side, or walls outward | thickness and "less" only | `center_of_mass` `[null, null, 28.5]`, tolerance 5 (worked out; open at the bottom gives 40.5), and a box from `[-50,-50,0]` to `[50,50,60]`, tolerance 5 |
| 70 `rim` (case) | the inner edge, or the edge at the bottom | radius and "less" only | see "One new key" |

### One new key that cures most of the "less" checks

`"volume_change": "less"` passes any cut on any edge. A key `volume_change_mm3: {"min": …, "max": …}` would compare how
much came off or on. Rough drawing doesn't matter much to it, because an edge treatment depends on that edge alone:

- 59 `chamfers`: about 3.0 for the top edge and 6.2 for the bottom one, so 8 to 10.
- 60 `round`: about 64.4 for three edges 25 mm high; `last-corner`: about 21.5.
- 55 `round`, 65 `shell`, 66 `indicator`, 68 `tip`, 70 `rim`: read the value from a replay.

It can't tell two like edges apart, such as the lowest edge and the step in 65 `large-bevel`, or the upper and the
lower edge in 55 `round`. For those the checker would have to read which edges the dialog holds.

## Checks that refuse a right answer

| Lesson, step | Refuses | Why | Smallest cure |
|---|---|---|---|
| 61 `components` (case) | the two halves in the order the step names | see "Fix these first" | swap the clicks, or don't ask which one is grounded |
| 67 `hub` (case, on `hub-profile`) | a hub half a millimeter larger on every side, which "at about 4.3 and 68" and "about 15 and 98" allow; the learner reads it one step after the drawing | its volume is off by about 1750, the tolerance is 1100 | tolerance 2200. Half a turn is off by 9700 and stays refused |
| 53 `trim`, `caps` (case) | the four legs in two goes, for example a forgotten leg on its own | `"count": {"equals": 1}` on the command | `"count": {"min": 1}`. The boxes and the volume judge the result already |
| 59 `chamfers` (case) | the two edges one after the other | the same | `{"min": 1}`, together with the volume key |
| 64 `fillets` (old step) | the two edges one after the other | the same | `{"min": 1}`. The exact volume judges the result |
| 60 `round` (old step) | a forgotten edge on its own; the hint tells how to avoid it | the same, and `last-corner` wants exactly 2 | `{"min": 1}` and `{"min": 2}` |
| 57 `grips`, 66 `grip` (case) | −360, which gives the same ring | `"Total angle": 360` | drop that input and add the `center_of_mass` above |
| 53 `front-routes` (case), `back-routes` | lines drawn on a Front sheet whose own axes point down | `points` compares the sketch's own numbers; `outline`, one step earlier, turns them to the design's | use the same `outline` as the step before |
| 62 `lower-arm` to `lower-tip` and `upper-tip`, 64 `left-foot` to `top-length` (old steps in part) | the same | the same | let `points` use the design's axes, as `center` and `outline` do. It is one change in `checks.rs` and one in `checks.mjs`; look at the lessons that draw on a side face first |

The last two rows matter only if the app ever opens the Front sheet that way. The demos ask for `flip`, and the checker's
own comment says it can happen. Lessons 52, 53, 55 and 69 have the same `points` on the flat sheet, turned around.

We don't list the checks that want the named command (Cylinder, Mirror, Rib) as faults. The step names it, and later
steps count it. 54 `draft` also wants all four walls in one go, but its later demos name steps by their place in History,
so a split there would break them.

## What is unproven

- Everything. The two files and the new test have not been loaded by Node, not even for their syntax. We read them line
  by line and compared the step and command names as text.
- Cases that rest on a guess about SolidCraft. If one of these turns up as wrongly judged, look at the case first:
  - 52 and 69 `base` without a rule: takes the rule in use.
  - 53 `start-back`: Offset 240 on XZ lands at Y = +240.
  - 53 `front-legs`, `back-legs`: a Mitre corner changes nothing on lines that don't meet.
  - 53 `front-routes`: XZ without `flip` has its Y axis pointing down.
  - 56 `large`, `small`, both pivots, 51 `components`, `explode`: Undo takes back a whole gear, joint or view.
  - 58 `slope` with the sloping line first keeps the same angle.
  - 54 and 57 ribs, and 63 `rib`: Depth and Thickness take a sum.
  - 59 `chamfers`, 66 `grip`: an edge can be picked at its left or back point.
  - 60 `row` stays right after the circle is drawn a millimeter off.
  - 67 `hub` with Join: the sleeve touches the stand nowhere. The lesson says that Join glues them. If SolidCraft
    leaves it apart, the result is right, and the case must go.
  - 68 `bend` as an arc through three points: its far end is `a1.end`, as with Tangent Arc. If not, the next steps of the
    demo start at the wrong end, and `sweep` fails.
  - 59 `thread` on the thick part and 65 `thread` on the wall of the hole: SolidCraft refuses a size that doesn't fit.
  - 52 `vent` in the wall: a hole without a depth goes through both walls. If it stops after one, the check accepts it,
    and the cure for `vent` covers it.
  - 56 `component`: Ground can be switched off for the only part.
- Commands and parameter names are all used by a demo or by the two old files. Some values are new:
  drives of 9, 45 and 180, `start: "l1.start"` for an arc,
  `arrows: "right"` on a section line, `grounded: false`, and section points of our own. We used
  `flip` on a base made from a sketch, where no lesson does.
- The numbers marked "worked out" are hand calculations.

## For the owner to decide

1. Which of the cures go into the lessons before the release. We suggest the five under "Fix these first".
2. Whether the checker gets the new keys: `volume_change_mm3`, a text in `inputs`, a tolerance for `center`, `parts` on
   joints, and what a balloon points to. Both checkers and the schema need each of them.
3. Whether `points` should follow the design's axes.
