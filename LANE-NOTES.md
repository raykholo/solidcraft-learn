# Wrong answers and other right ways, lessons 31 to 50

Nothing here has been run: no replay, no test, no linter. Every verdict below comes from reading
`presenter/lib/checks.mjs`, the lessons and their demos.

## What is there

- `tools/cases/mistakes-31-50.mjs` and `tools/cases/other-ways-31-50.mjs`, in the shape of the two old files, only
  with steps the old files don't have.
- Every checked step of lessons 31 to 50 now has at least one wrong answer and one other right way (or a text saying
  why there is none), counting old and new files together. We compared the step names; no step is in both, none is missing.
- Left out: the eight steps checked only by the camera. `break-lessons.mjs` has no camera and skips them.
  33 `look-down`, `look-from-side`, `look-down-again`; 35 `look-at-walls`; 37 `turn-under`; 40 `zoom-out`, `make-room`, `turn-frame`.

## To switch them on

`break-lessons.mjs` doesn't read the new files yet (it wasn't ours to edit). Merge them step by step: many lessons are
in both files, so a plain `{ ...OLD, ...NEW }` would drop the old steps of a lesson.

```js
const merged = (...all) => all.reduce((out, more) => {
  for (const [lesson, steps] of Object.entries(more)) out[lesson] = { ...out[lesson], ...steps };
  return out;
}, {});
```

Until the checks below are cured, the tool will report each of these cases as judged wrongly. That is what they are for.

## Checks that accept a wrong answer

"Stuck at" names the later step that then refuses, with nothing there to say why.

### Cured with keys the checks already have

| Lesson, step | Accepted by its code | Why | Smallest cure | Stuck at |
|---|---|---|---|---|
| 31 `hole` | 15 and 10 swapped; 15 from the right end | only volume and outer box | add `{"kind":"holes","holes":[{"center":[15,10],"diameter":6}],"tolerance":0.1}` | nowhere, but `size_say` already promises this |
| 32 `bend` | an arc with a corner where it leaves the line | only its ends | add the arc's middle to `points`: `[25,15]` | `pattern` |
| 33 `shell` | open at the bottom | same volume, same box | `"center_of_mass":{"at":[30,20,6.902],"say":"..."}` | `first-post` |
| 35 `bottom-cap` | the four top edges; the front wall's edges | any patch counts, volume is 0 | `"boxes":[{"min":[0,0,0],"max":[30,20,0]}],"tolerance":0.02` | `stitch`, when both lids close the same end |
| 35 `top-cap` (old case) | the bottom again | the same | the same with Z 15 | `stitch`, likewise |
| 37 `lower-plate` | downward; half to each side | no box | `"boxes":[{"min":[-15,-10,0],"max":[15,10,3]}]` | `upper-start` |
| 37 `lower-hole` (old step, no case) | the hole anywhere on the plate | only volume | `holes` at `[0,0]`, 4.5 | `screw` |
| 37 `upper-plate` (old step, no case) | downward, into the lower plate | no box | boxes of both plates | `screw` |
| 37 `upper-hole` | near a corner | only volume | `holes` with the height too, so that the lower hole doesn't count for it: read `center` Z from `inspect.holes` | `screw` |
| 38 `sample-1` | downward; half to each side | no box | `"boxes":[{"min":[0,0,0],"max":[20,10,5]}]` | `remove-half` |
| 38 `sample-2` | the first rectangle once more; downward | no box | boxes of both blocks, the second `[30,0,0]` to `[50,10,5]` | never: both pass to the end |
| 38 `remove-half` (old step, no case) | the left half, X left at 0 | same volume and mass | the box `[0,0,0]` to `[10,10,5]` | never |
| 40 `rail-draw` (old step, no case) | a line that doesn't start at the dot | only the far end | `"points":[[0,0],[220,0]]`, also in `rail-layout` | `rail` |
| 41 `joint` | Joint at two different corners, so the block jumps | only type and count | the two boxes of `seed` | `row` |
| 43 `variable-round` | big round at the left; back edge; bottom edge | only volume | `"center_of_mass":{"at":[19.962,15.087,9.944],"tolerance":0.02}` (worked out by hand: read the exact values from a replay) | never |
| 44 `plate` | 40 by 60; standing on its side; around the dot | only volume | `"boxes":[{"min":[0,0,0],"max":[60,40,6]}]` | `hole`; 40 by 60 never |
| 45 `hole` | in the middle of the plate | only volume | `holes` at `[10,15]`, diameter 4, `"tolerance":7`: past X 18 the third copy leaves the plate | `pattern` |
| 46 `plate` | from the dot; only X set; below the sheet | only volume | `"boxes":[{"min":[-15,-15,0],"max":[15,15,8]}]` | `hole` |
| 46 `hole` | beside the middle | only volume | `"center_of_mass":{"at":[0,0,4]}` | `resize` |
| 47 `hide-spread` | the circle beside Lift | only asks that Spread is off | also ask `{"kind":"exploded_view","name":"Lift","shown":false}` | never |
| 49 `bar` | 16 by 240; standing on its side; around the dot | only volume | `"boxes":[{"min":[0,0,0],"max":[240,16,4]}]` | `hole`; 16 by 240 never |
| 50 `size` | the long left side; perhaps the right end once more | any two dimensions named thickness | `"points":[[0,40],[4,40]]` for the first; `dof` as a replay reads it for the second | `extrude` |
| 50 `extrude` | all of it to one side | only volume | `"boxes":[{"min":[0,-15,0],"max":[40,15,40]}]` | `holes` |

The boxes that sit within hundredths need a tight `tolerance` (0.02 to 0.1); the default is 0.1. `center_of_mass` only
speaks when volume and boxes are right, so the messages for a wrong size stay as they are.

### Need something new in the checks

| Lesson, step | Accepted by its code | Smallest change |
|---|---|---|
| 33 `first-post` | in the middle; in the upper right corner | A `bodies` key `added_at: {at, tolerance}`: the middle of what this step added, `(V1*c1 - V0*c0) / (V1 - V0)`, from `base` and now. Here `[10,10,null]`, tolerance 5. A plain `center_of_mass` would need to allow for the rough places of the earlier posts, too. |
| 33 `second-post` | in the lower right corner | `added_at` `[50,30,null]`, tolerance 5 |
| 33 `snap` | in the middle; at the back wall | `added_at` `[30,5,null]`, tolerance 3 |
| 33 `snap` | the hook toward the inside | `feature.inputs` compares numbers only, and lets any other text pass. Compare as text when the lesson asks for a text: `"Catch Direction":"-Y"`. First see how `timeline.inspect` writes it. |
| 34 `small-pivot` | around the other shaft | `joint.list` gives no place for a joint. The gear only moves off in `drive`: add its box there, read from a replay. Nothing refuses it today. |
| 42 `rail` | bent inward | A sketch key for a rough point on an arc, such as `"through":[{"at":[20,20],"tolerance":3}]`. `guided` refuses it later, because its box allows 3 mm. |
| 43 `face-setbacks` | 6 across the top and 3 down the front; the back edge | `center_of_mass` reads only the first body. Let it name one: `"body":1`. |
| 43 `unequal-bevel` | the same two | the same with `"body":2`. With the right cut the middle is at Y 15.213, Z 9.878, with the wrong one at 15.198 and 9.863: tolerance 0.005. |
| 44 `section` | beside the hole; up and down; through the lower left view | Its parent shows in the label: a key `"labels":["Section of Above Front"]` cures the last. Where the line runs must be read with `drawing.view.inspect`. |
| 44 `length`, `width`, `dimensions`, `thickness` | any other dimension, even the same one twice | They only count. Ask for the measured values (60, 40, 12, 6) if `drawing.inspect` gives them. Counting by view, which the snapshot has, would refuse the same size measured in another view, and that is a right answer. |
| 48 `balloon-base`, `balloons` | the other part; the same part twice | They only count. Ask that the balloons name two different rows, if `drawing.inspect` says which. |
| 49 `detail` | the plain middle; the thin view; 1:1 | `labels` as above for the view, and the scale if `drawing.inspect` gives it |
| 49 `break` | along the bar, if SolidCraft makes it at all | `breaks` is read already: compare its angle, too |
| 50 `length`, `height`, `dimensions` | any other dimension, even the same one twice | as in lesson 44, with 40, 40 and 30 |

`added_at` would also tell in 45 `round` which corner was rounded. Another corner passes there today and does no harm,
so we did not write it as a wrong answer.

## Checks and demos that go against a right answer

No case in `other-ways-31-50.mjs` is refused by the code as we read it. These right answers are, or run into trouble one step later.
We left them out of the cases, because a case has to keep the rest of the lesson working.

- **31 to 50, steps that ask for a feature type** (31 `box`, `lengthen`, `thicken`; 32 `plate`, `stud`; 33 `box`; 34 `support`;
  43 `first-block` and the other blocks): the same shape made with another tool is refused, for example Press Pull in place of
  Offset Face in 31 `thicken`, or a sketch and Extrude in place of Box. The steps name the tool, and later demos count the steps
  in History, so we would keep this. It should only be said in words: "Use Offset Face for this one."
- **32 `line`, drawn from right to left**: accepted, but the demo of `bend` starts at `l1.end`, which is then the left end. If Show me
  can't tell the two apart, it draws the arc at the wrong end. Smallest cure: start the arc at the place `[25,5]`.
- **40 `rail-draw`, drawn from right to left**: accepted, but the demo of `trim` cuts `"end":"end"`, then the wrong end.
  Smallest cure: leave `end` out, if the command cuts the nearer end by itself as its box does.
- **50 `first-hole` at Y +8**: accepted on purpose, but the demo of `holes` then drills at Y +8 again, and `holes` misses the one at -8.
  Drilling by hand works. Smallest cure: Show me picks the side that is still free, or `first-hole` accepts only Y -8.
- **50 `outline`, drawn without the level and upright marks**: accepted, then `size` refuses it for want of three level and three
  upright sides. Its hint says what to do. Smallest cure: ask for them in `outline` already.
- **41 `joint`**: the step says As-Built, the demo uses Joint. Both pass; the demo should show what the step says.

## Unproven

- Everything. No file has been loaded, no case replayed, `npm run ci` has not been run.
- Wrong answers we expect SolidCraft itself to refuse, which counts as refused: 33 `lip` on a side wall, 35 `bottom-cap` with
  two edges, 36 `refold` with Unfold once more, 37 `resize` on the nut, 40 `brace` with one tube twice, 42 `plain` with one circle twice.
- 31 `heal` with Heal off: refused if the open skin has no volume or another one than the solid.
- 36 and 39 `base` without a rule: right only if the active rule is taken.
- 34 `drive` by the large gear: right only if the gear link works from both sides.
- 37 `nut` clicked at the other side: right if the nut's six sides don't turn with the spot clicked.
- 45 `thick` and the rows after it: right if a row that changes takes effect with the next Activate.
- Texts such as `"2+2"` or `"0.2 cm"` in a number field: used for many commands in the old files, here also for `solid.press_pull`,
  `solid.offset_face`, `solid.shell`, `plastic.snap_fit`, `gear.insert`, `solid.pattern.path` and `solid.chamfer`.
- Every command is used by a lesson or by an old file. Some values are not: `standard_views: false`, `grounded: false`,
  `diameter: false`, `angle_rad: 0`, `scale: "1:1"`, an explosion without a name or scale, and `rails` given to `solid.loft`
  itself (the lessons give them through `timeline.redefine`).

We would have liked to try clicks for which we found no command in the lessons: the Swap Ends, Flip and Flip Sides boxes, a drawing
view deleted, and an explosion with parts moved by hand.

## To decide

1. Cure the first table now? All 23 are changes to lesson files only.
2. Add `added_at`, `center_of_mass.body`, text inputs and drawing labels to both checkers? They cure most of the second table.
3. Say it in words when the shape is right but the tool is another one, or accept it?
