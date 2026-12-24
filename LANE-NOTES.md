# Cases for lessons 11 to 30: notes

Two new files, `tools/cases/mistakes-11-30.mjs` and `tools/cases/other-ways-11-30.mjs`, hold wrong answers for 80
steps and other right ways (or a sentence saying why there is none) for 164 steps. They hold only steps the two old
files don't cover. Together with those, every step of lessons 11 to 30 that `tools/break-lessons.mjs` judges is covered.

## Unbuilt and unproven

Nothing here was run: no replay, no linter, no test, not even an import of the two files. Every statement below comes
from reading the lessons and `presenter/lib/checks.mjs`. In particular:

- `tools/break-lessons.mjs` doesn't read the new files yet. That file wasn't ours to change.
- "Accepted" and "refused" below mean "by the code of the check". Where SolidCraft's own behavior decides, it says so.
- These commands were seen in lessons or in the old files, but not with exactly this kind of value: a sum in
  `construct.plane.at_angle` (angle), `solid.cone` (height), `solid.sphere` (radius), `solid.coil`, `solid.rib`, `solid.web`
  and `solid.thread` (length); centimeters in `surface.extrude` and `surface.extend`; `axis: "Y"` in
  `construct.plane.at_angle`; `flip` together with a plane that is a step in History; `operation: "new"` in
  `solid.cone` and `solid.sphere`, and `operation: "cut"` in `solid.sphere`; `modeled: false` in `solid.thread`;
  `sketch.constraint.fix` with `fixed: false`. If SolidCraft refuses one in a right answer, the case is at fault, not the check.

No command was used that no lesson and no old file has.

## To hook the files up

In `tools/break-lessons.mjs`, merge by lesson and step, as both files have some lessons in common:

```js
import { MISTAKES as MORE_MISTAKES } from "./cases/mistakes-11-30.mjs";
import { OTHER_WAYS as MORE_WAYS } from "./cases/other-ways-11-30.mjs";
// in mistakes():   { ...MISTAKES[lesson.id]?.[step.id], ...MORE_MISTAKES[lesson.id]?.[step.id] }
// in otherWays():  OTHER_WAYS[lesson.id]?.[step.id] ?? MORE_WAYS[lesson.id]?.[step.id]
```

## Wrong work the checks accept

"In the file" means that a case for it is there and will be reported until the check is changed. "Not in the file" means
that the old file already has wrong answers for that step, so we left it alone; the case is worth adding there.
Each cure uses keys the checks have already, unless it says otherwise.

### The learner gets stuck in a later step

| Lesson, step | What is accepted | Why, and where it hurts | Smallest change |
|---|---|---|---|
| 11 `parallel` | The left and right sides made parallel. Not in the file. | Only counts parallel constraints. The top stays loose, so `size`, five steps later, never gets fully constrained. | No key can tell which sides. In `square-corner`, add `"dof": {"max": 2}`: the wrong pair leaves 3 there. |
| 11 `equal` | The bottom and the right side made equal. Not in the file. | Only counts equal constraints. Then 30 and 20 contradict each other in `size`. | Add `"dof": {"min": 2}`; the wrong pair leaves 1. |
| 13 `extrude` | 5 typed as a number instead of `height`. Not in the file. | Only the volume is compared. `long`, nine steps later, then has 6000 mm³ instead of 9600. | Needs a small new rule in both checkers: let `inputs` hold a text, and compare it with the text in the dialog: `"inputs": {"Distance": "height"}`. |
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
| 13 `compact`, `long`, `return` | The sizes typed under Parameters, no row activated. In the file for `return`. | Add `{"kind": "parameters", "active_config": "Compact"}` (or `"Long"`) to the list. |
| 14 `components` | The arm picked first. Not in the file. The first part is the one that stays still, so the base will swing. | `"components": {"Body1": {"grounded": true}, "Body2": {"grounded": false}}`. |
| 14 `joint` | The pin anywhere, such as at a corner of the base. Not in the file. | In `swing`, add `"boxes": [{"min": [-3.464, 0, 4], "max": [8, 15.856, 7]}]`: the arm turned by 60° around the middle. To be tried first: it needs bodies to be reported where the joint puts them. |
| 15 `first-bend`, `second-bend` | The lower line of the edge picked, if SolidCraft then bends the side down. Not in the file. | `first-bend`: `"at": [null, 8.812, 3.31]`. `second-bend`: add `"center_of_mass": {"at": [null, 10.987, 3.893], "tolerance": 0.01, "say": "…"}`. We worked these out by hand; 8.812 came out as the lesson has it. |
| 18 `place` | The dot leveled with the top left corner instead of the bottom one. Not in the file. | Add `"outline": {"bottom": {"min": 0, "max": 0}, "say": "…"}`. |
| 26 `bracket` | All 30 mm to one side. In the file. The rib and the web then stand on the bracket's rim, half of each in the air. | Add `"boxes": [{"min": [0, -15, 0], "max": [40, 15, 40]}]`. |
| 27 `repeat` | Half a turn instead of a full one. In the file. | The points given above for this step. |
| 29 `right-fin`, `left-fin` | Y typed as 1, not -1. In the file for both. The volume and the outer box stay the same. | Add `"center_of_mass": {"at": [null, 0, null], "tolerance": 0.01, "say": "…"}`; the slip moves the balance point by 0.017 mm. |
| 30 `thread` | Cut from the bottom edge up. In the file. Likely the same volume; to be proven. | No key fits: `center_of_mass` looks at the first body, which is the spring. Let it take `"body": 2` in both checkers, then ask for the rod's. |

Also: `inputs` lets every formula through, as it can't work it out. So 12 `plane` accepts `10+10` for 30, and 21 `offset` and
`angle` accept any sum. The value the dialog works out would settle it, if `timeline.inspect` gives one.

## Right work the checks refuse

| Lesson, step | What is refused | Smallest change |
|---|---|---|
| 25 `move` | Moved by 10, then by 20 more. In the file. The block is in the right place, but `MoveFeature` has to be there exactly once. | `"count": {"min": 1}`; the box says where the block has to be. |
| 25 `copy` | Copied 10 back, then the copy moved on by 20. In the file. | `"count": {"min": 2}`. |
| 25 `rotate` | Follows from the two above: one move too many. | `"count": {"min": 3}`. |
| 23 `contact` | Two fillets, one for each pair of edges. Not in the file, as the later demos count places in History. | None now. `"count": {"min": 1}` would accept it, but Show me in `opening` and `repeat` would then point one place too early. |

## Right work the replay can't judge

- 20 `join`: with the right block picked first, the part should keep that block's name, and the demo of `cut` asks for `Body1`.
  The checks accept it. Whether Show me still works for that learner should be tried in the panel.
- 22 `round-top`: the plain Arc tool draws the same top, but lesson 11 shows that it can store its two ends the other way
  around than a tangent arc. The demo of `second-leg` starts at `a1.end`, so it would start at the left end.
- 22 `first-leg`: drawn from the top down, the line's `l1.end` is its foot, and the demo of `round-top` starts there.
- 23 `window-sketch`: the back of the stand lies on the front sheet, so the check accepts it, but its axes may point the
  other way. `break-lessons.mjs` treats only the sheets themselves as turned, so it would draw the window mirrored.
- 14 `joint` with the arm picked first is in the file. If SolidCraft turns the arm the other way then, it is no other right way.

## Steps in neither file

These ask only for a move of the camera, and a run without a window has no camera, so `break-lessons.mjs` skips them:
11 `come-closer`; 12 `see-both`, `zoom-out`, `see-path`; 15 `zoom-out`; 21 `home-boss`; 22 `zoom-out`, `home-path`,
`home-section`; 23 `zoom-out`; 24 `home-block`, `turn-block`; 25 `home-moved`, `home-copy`; 26 `zoom-out`.

## For the owner to decide

1. Whether to take over the changes above. The steps with only a volume (22, 23, 24, 25, 26, 27, 28) are the most worthwhile:
   one `boxes` entry each, and the mistake is named in the step where it is made.
2. Whether three small additions to both checkers are worth it: a text in `inputs`, a leaning plane, and `center_of_mass` for
   a body other than the first.
3. The new files will turn `break-lessons.mjs` red for lessons 13, 18, 21 to 30 until the checks are changed. Hook them up
   together with the changes, or right before.
