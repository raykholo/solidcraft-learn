# Cases for lessons 11 to 49: notes

The files in `tools/cases/`:

- `mistakes-11-30.mjs` and `other-ways-11-30.mjs`: wrong answers for 80 steps, and other right ways (or a sentence saying
  why there is none) for 164 steps.
- `mistakes-31-49.mjs` and `other-ways-31-49.mjs`: the same for lessons 31 to 49, up to the first big project after them.
- `mistakes-more.mjs`: wrong answers the checks let through in steps that the old file has other wrong answers for.
- `index.mjs`: all of these in one table each.

The first four hold only steps the two old files don't cover. Together with those, every step of lessons 11 to 49 that
`tools/break-lessons.mjs` judges is covered, except four with no wrong answer in lesson 44 (see below).
`test/cases.test.mjs` asks for that, and shows with made-up designs that most of the changes proposed here work.

## Unbuilt and unproven

Nothing here was run: no replay, no linter, no test, not even an import of the new files. The new tests are written, not run. Every statement below comes
from reading the lessons and `presenter/lib/checks.mjs`. In particular:

- `tools/break-lessons.mjs` doesn't read the new files yet. That file wasn't ours to change.
- "Accepted" and "refused" below mean "by the code of the check". Where SolidCraft's own behavior decides, it says so.
- These commands were seen in lessons or in the old files, but not with exactly this kind of value: a sum in
  `construct.plane.at_angle` (angle), `solid.cone` (height), `solid.sphere` (radius), `solid.coil`, `solid.rib`, `solid.web`
  and `solid.thread` (length); centimeters in `surface.extrude` and `surface.extend`; `axis: "Y"` in
  `construct.plane.at_angle`; `flip` together with a plane that is a step in History; `operation: "new"` in
  `solid.cone` and `solid.sphere`, and `operation: "cut"` in `solid.sphere`; `modeled: false` in `solid.thread`;
  `sketch.constraint.fix` with `fixed: false`. If SolidCraft refuses one in a right answer, the case is at fault, not the check.
- The same goes for lessons 31 to 49: centimeters in `surface.extrude`; a sum in `count1` and `spacing1` for components; a
  radius in place of a diameter in `solid.cylinder` within `timeline.redefine`; the two loft circles in the other order
  together with a rail; `parts.resize` twice; a second `drawing.sheet.set` that repeats the title; `config.row` with only
  the tick; `joint.as_built` with the base first; `sketch.create` with `flip` on YZ.
- In wrong answers a refusal by SolidCraft counts as refused, so these can't do harm, but may prove nothing: a negative
  distance in `solid.press_pull` and `solid.offset_face`, `heal: false`, `standard_views: false`, a gusset with one support.
- Extruding `"all"` profiles of a word: we took it out of lesson 28, as it probably fills the space in the A.

No command was used that no lesson and no old file has.

## To hook the files up

In `tools/break-lessons.mjs`, replace the two imports of the old files. Nothing else has to change:

```js
import { MISTAKES as OLD_MISTAKES } from "./mistakes.mjs";
import { OTHER_WAYS as OLD_WAYS } from "./other-ways.mjs";
import { MISTAKES as MORE_MISTAKES, OTHER_WAYS as MORE_WAYS, merge } from "./cases/index.mjs";
const MISTAKES = merge(OLD_MISTAKES, MORE_MISTAKES);
const OTHER_WAYS = merge(OLD_WAYS, MORE_WAYS);
```

## Wrong work the checks accept

"In the file" means that a case for it is there and will be reported until the check is changed. "In mistakes-more"
means that the old file already has wrong answers for that step, so the case is in `mistakes-more.mjs`. "Not in a file" says why.
Each cure uses keys the checks have already, unless it says otherwise.

### The learner gets stuck in a later step

| Lesson, step | What is accepted | Why, and where it hurts | Smallest change |
|---|---|---|---|
| 11 `parallel` | The left and right sides made parallel. In mistakes-more. | Only counts parallel constraints. The top stays loose, so `size`, five steps later, never gets fully constrained. | No key can tell which sides. In `square-corner`, add `"dof": {"max": 2}`: the wrong pair leaves 3 there. |
| 11 `equal` | The bottom and the right side made equal. In mistakes-more. | Only counts equal constraints. Then 30 and 20 contradict each other in `size`. | Add `"dof": {"min": 2}`; the wrong pair leaves 1. |
| 13 `extrude` | 5 typed as a number instead of `height`. In mistakes-more. | Only the volume is compared. `long`, nine steps later, then has 6000 mm³ instead of 9600. | Needs a small new rule in both checkers: let `inputs` hold a text, and compare it with the text in the dialog: `"inputs": {"Distance": "height"}`. |
| 18 `directions` | Nothing done, after a round top drawn with Tangent Arc. | Judged by degrees of freedom alone, and the tangent took one away already. The panel says Done, and one is missing at the end. Shown by the right answer "as a tangent arc" for `top-arc`. | Add `"constraints": {"vertical": {"min": 1}}`. |
| 21 `finish-boss` | Sketch canceled. In the file. | The newest sketch is then the plate's, which has four lines, too. `boss` has nothing to extrude. | Add `"offset": 8, "plane": "XY"` and `"points": [[-4, -4], [4, 4]]`. |
| 21 `slope-sketch` | The sketch on the flat sheet, the raised sheet or the front one. In the file. | The check names no plane. The cut comes out wrong three steps later. | No key says "leaning". One step later, `cut-outline` can: `"outline": {"height": {"min": 28.28, "max": 28.29}, "say": "…"}`. On any upright or level sheet the strip is 40 there. A new key `"plane": "leaning"` would catch it at once. |
| 21 `finish-cut` | Sketch canceled. In the file. | The newest sketch is then the boss's, with four lines. | Add `"points": [[-2, -20], [2, 20]]`. |
| 22 `base` | From the dot; on top of the sheet; 40 and 10 swapped. All in the file. | Only the volume is compared. The handle then misses the base or runs through it, and `join`, the last step, has another volume. | Add `"boxes": [{"min": [-20, -5, -4], "max": [20, 5, 0]}]`. |
| 22 `round-top` | The arc begun at the lower end of the line. In the file. | Only the far end is compared. The path has a gap or a fork, and `sweep` fails six checked steps later. | Add `"radii": [15]`, and name both ends: `"points": [[-15, 20], [-15, 20], [15, 20]]`. Named twice, the line and the arc have to meet there. |
| 22 `second-leg` | From the foot of the left leg; beside the end of the arc. Both in the file. | Only (15, 0) is compared. Same end as above. | `"points": [[-15, 20], [-15, 20], [15, 20], [15, 20], [15, 0]]`. |
| 23 `width` | Toward the back; half to each side. Both in the file. | Only the volume is compared. `lighten` then cuts air or half as much, and `opening` misses the stand. | Add `"boxes": [{"min": [0, -60, 0], "max": [70, 0, 90]}]`. |
| 24 `blank` | Downward; half up, half down. Both in the file. | Only the volume is compared. `draft` then comes out bigger, as it is measured from the flat sheet. | Add `"boxes": [{"min": [-20, -15, 0], "max": [20, 15, 20]}]`. |
| 25 `block` | Around the dot; 20 and 10 swapped; standing up. All in the file. | Only the volume is compared. `move` says that the block is in the wrong place, though the move was right. | Add `"boxes": [{"min": [0, 0, 0], "max": [20, 10, 5]}]`. |
| 27 `plate` | Downward; half up, half down. Both in the file. | Only the volume is compared. The next sketch has to be at Z = 4, and there is no face there. | Add `"boxes": [{"min": [-50, -50, 0], "max": [50, 50, 4]}]`. |
| 27 `repeat` | Around a corner of the plate. In the file. | Only lines and shapes are counted. The copies lie beside the plate, and `cut` has too little to cut. | Add `"points": [[35, 0], [0, 35], [-35, 0], [0, -35]]`. |
| 28 `plate` | Downward; half up, half down. Both in the file. | As in 27: the next sketch has to be at Z = 3. | Add `"boxes": [{"min": [-40, -20, 0], "max": [40, 20, 3]}]`. |
| 28 `raised-text`, `engraved-text` | The word partly beside the plate. In the file for both. | The place isn't compared. `raise` then gives more than one body, `engrave` cuts too little. | Add `"outline": {"left": {"min": -40}, "right": {"max": 40}, "bottom": {"min": -20}, "top": {"max": 20}, "say": "…"}`. It sees only straight lines, so a round letter may still stick out a little. |

### Never noticed, and the part is wrong

| Lesson, step | What is accepted | Smallest change |
|---|---|---|
| 13 `compact`, `long`, `return` | The sizes typed under Parameters, no row activated. In the file for `return`, in mistakes-more for the other two. | Add `{"kind": "parameters", "active_config": "Compact"}` (or `"Long"`) to the list. |
| 14 `components` | The arm picked first. In mistakes-more. The first part is the one that stays still, so the base will swing. | `"components": {"Body1": {"grounded": true}, "Body2": {"grounded": false}}`. |
| 14 `joint` | The pin anywhere, such as at a corner of the base. In mistakes-more. | In `swing`, add `"boxes": [{"min": [-3.464, 0, 4], "max": [8, 15.856, 7]}]`: the arm turned by 60° around the middle. To be tried first: it needs bodies to be reported where the joint puts them. |
| 15 `first-bend`, `second-bend` | The lower line of the edge picked, if SolidCraft then bends the side down. In mistakes-more. | `first-bend`: `"at": [null, 8.812, 3.31]`. `second-bend`: add `"center_of_mass": {"at": [null, 10.987, 3.893], "tolerance": 0.01, "say": "…"}`. We worked these out by hand; 8.812 came out as the lesson has it. |
| 18 `place` | The dot leveled with the top left corner instead of the bottom one. In mistakes-more. | Add `"outline": {"bottom": {"min": 0, "max": 0}, "say": "…"}`. |
| 26 `bracket` | All 30 mm to one side. In the file. The rib and the web then stand on the bracket's rim, half of each in the air. | Add `"boxes": [{"min": [0, -15, 0], "max": [40, 15, 40]}]`. |
| 27 `repeat` | Half a turn instead of a full one. In the file. | The points given above for this step. |
| 29 `right-fin`, `left-fin` | Y typed as 1, not -1. In the file for both. The volume and the outer box stay the same. | Add `"center_of_mass": {"at": [null, 0, null], "tolerance": 0.01, "say": "…"}`; the slip moves the balance point by 0.017 mm. |
| 30 `thread` | Cut from the bottom edge up. In the file. Likely the same volume; to be proven. | No key fits: `center_of_mass` looks at the first body, which is the spring. Let it take `"body": 2` in both checkers, then ask for the rod's. |

Also: `inputs` lets every formula through, as it can't work it out. So 12 `plane` accepts `10+10` for 30, and 21 `offset` and
`angle` accept any sum. The value the dialog works out would settle it, if `timeline.inspect` gives one.

### Lessons 31 to 49

All in the file, unless it says otherwise.

| Lesson, step | What is accepted | What comes of it | Smallest change |
|---|---|---|---|
| 31 `hole` | 15 and 10 swapped; 15 from the right end. | The text says that the place is wrong, but only the volume is compared. Show me in `heal` then points beside the hole. | Add `{"kind": "holes", "holes": [{"center": [15, 10, 10], "diameter": 6}]}`. |
| 33 `shell` | Open at the bottom. | Volume and outer box are the same. The posts and the lip have no floor and no rim. | Add `"center_of_mass": {"at": [null, null, 6.902], "tolerance": 0.01, "say": "…"}`; upside down it is 13.098. |
| 34 `small-pivot` | The large gear joined once more, under the small one's name. | The small gear stays loose until `drive`, three steps later. | No key says which parts a joint holds. |
| 37 `lower-plate` | Downward; half up, half down. | The next sketch has to be at Z = 3. | Add `"boxes": [{"min": [-15, -10, 0], "max": [15, 10, 3]}]`. |
| 37 `lower-hole`, `upper-hole` | 15 and 10 swapped. `lower-hole` is in mistakes-more. | The two holes don't meet, and the screw and the nut end up in the wrong place. | Add a `holes` check: center (0, 0, 3) and (0, 0, 6), diameter 4.5. |
| 38 `sample-1` | Downward; half up, half down. | The cut in `remove-half`, the last step, misses the block. | Add `"boxes": [{"min": [0, 0, 0], "max": [20, 10, 5]}]`. |
| 38 `sample-2` | The first rectangle extruded once more; downward. | Two blocks in the same place. Never noticed. | Add the box above and `{"min": [30, 0, 0], "max": [50, 10, 5]}`. |
| 42 `finish-upper` | Sketch canceled. | The newest sketch is then the lower circle. `plain` has nothing to lead to. | Add `"plane": "XY", "offset": 40`. |
| 42 `rail` | Bent toward the middle. | Refused three steps later, in `guided`. | No key: `center` looks at circles only. Let it take arcs, too. |
| 43 `variable-round` | The big round at the left end; the back edge; the bottom edge. | Never noticed. | Add `"center_of_mass": {"at": [19.962, 15.087, 9.944], "tolerance": 0.02, "say": "…"}`. |
| 43 `face-setbacks` | On the first block's back edge. | Never noticed. | The same line as for `variable-round`: the first block must not have changed. |
| 43 `face-setbacks`, `unequal-bevel` | On the right block, but its back edge. | Never noticed. | Needs `center_of_mass` for a body other than the first. |
| 44 `plate` | 60 and 40 swapped; around the dot. | The hole can't be where the next check wants it. | Add `"boxes": [{"min": [0, 0, 0], "max": [60, 40, 6]}]`. |
| 45 `hole` | At the right end. | The copies in `pattern` fall off the plate. | Add `{"kind": "holes", "holes": [{"center": [10, 15], "diameter": 4}], "tolerance": 5}`. |
| 46 `plate` | X and Y, or only Y, left at 0. | The hole sits at the plate's corner or edge. | Add `"boxes": [{"min": [-15, -15, 0], "max": [15, 15, 8]}]`. |
| 47 `hide-spread` | Lift clicked, not Assembled. | The parts stay apart; it is the last step. | Add a second check: `{"kind": "exploded_view", "name": "Lift", "shown": false}`. |
| 49 `bar` | 240 and 16 swapped; around the dot. | The hole can't be where the next check wants it. | Add `"boxes": [{"min": [0, 0, 0], "max": [240, 16, 4]}]`. |

Not in a file, as nothing in today's checks could tell:

- 44 `length`, `width`, `dimensions`, `thickness`: any dimension counts, on any view, also the same one four times. A new key
  with the values, such as `"values": [60, 40, 12, 6]`, would do.
- 44 `section`: a cut beside the hole. The view is only counted.
- 48 `balloon-base`, `balloons`: both balloons on the same part. They are only counted.
- 33 `snap`: the hook toward the middle. The volume is the same, and the balance point moves by less than 0.001 mm.
- 45 `round`: another upright corner. It does no harm later.

The balance points for 33 and 43 are worked out by hand, those for 43 with the plain formula for a round that grows evenly.
SolidCraft's own round differs from it by less than 1 mm³, which is why the tolerance there is wider.

## Right work the checks refuse

| Lesson, step | What is refused | Smallest change |
|---|---|---|
| 25 `move` | Moved by 10, then by 20 more. In the file. The block is in the right place, but `MoveFeature` has to be there exactly once. | `"count": {"min": 1}`; the box says where the block has to be. |
| 25 `copy` | Copied 10 back, then the copy moved on by 20. In the file. | `"count": {"min": 2}`. |
| 25 `rotate` | Follows from the two above: one move too many. | `"count": {"min": 3}`. |
| 23 `contact` | Two fillets, one for each pair of edges. Not in the file, as the later demos count places in History. | None now. `"count": {"min": 1}` would accept it, but Show me in `opening` and `repeat` would then point one place too early. |

| 42 `guided` | The rail bent through about (18, 20), which `rail` accepts and its task allows ("near"). Not in the file: by our estimate the volume is some 6200 mm³ less, just past the tolerance of 6000. | Try it first; then a tolerance of 9000. |
| 31 `lengthen`, `thicken` | The same length in two goes. Not in the file. | `"count": {"min": 1}`; volume and box say the rest. |

## Right work the replay can't judge

- 20 `join`: with the right block picked first, the part should keep that block's name, and the demo of `cut` asks for `Body1`.
  The checks accept it. Whether Show me still works for that learner should be tried in the panel.
- 22 `round-top`: the plain Arc tool draws the same top, but lesson 11 shows that it can store its two ends the other way
  around than a tangent arc. The demo of `second-leg` starts at `a1.end`, so it would start at the left end.
- 22 `first-leg`: drawn from the top down, the line's `l1.end` is its foot, and the demo of `round-top` starts there.
- 23 `window-sketch`: the back of the stand lies on the front sheet, so the check accepts it, but its axes may point the
  other way. `break-lessons.mjs` treats only the sheets themselves as turned, so it would draw the window mirrored.
- 14 `joint` with the arm picked first is in the file. If SolidCraft turns the arm the other way then, it is no other right way.

- 32 `line`, 40 `rail-draw`: drawn from the right end. The checks accept it, but the next demos count on the line's direction.
- 35 `bottom-cap`: the top closed first. The check accepts it, and the demo of `top-cap` would close the top again.

## Steps in neither file

These ask only for a move of the camera, and a run without a window has no camera, so `break-lessons.mjs` skips them:
11 `come-closer`; 12 `see-both`, `zoom-out`, `see-path`; 15 `zoom-out`; 21 `home-boss`; 22 `zoom-out`, `home-path`,
`home-section`; 23 `zoom-out`; 24 `home-block`, `turn-block`; 25 `home-moved`, `home-copy`; 26 `zoom-out`; 33 `look-down`, `look-from-side`,
`look-down-again`; 35 `look-at-walls`; 37 `turn-under`; 40 `zoom-out`, `make-room`, `turn-frame`.

## For the owner to decide

1. Whether to take over the changes above. The steps with only a volume (22 to 28, 37, 38, 44, 46, 49) are the most worthwhile:
   one `boxes` entry each, and the mistake is named in the step where it is made.
2. Whether small additions to both checkers are worth it: a text in `inputs`, a leaning plane, `center_of_mass` for a body
   other than the first, `center` for arcs, and the values of a drawing's dimensions.
3. The new files will turn `break-lessons.mjs` red for most of lessons 11 to 49 until the checks are changed. Hook them up
   together with the changes, or right before.
4. Lessons 50 to 88, the projects, are still open: the old files leave many of their steps without a case.
