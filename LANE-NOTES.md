# Notes: telling wrong sketches and wrong bodies apart

Nothing here was built or run. No lesson, picture or line of `tools/cases/known.mjs` was changed.

- **Known wrong answers:** 136. With the lines below, 99 would be refused, 5 stay, and 32 are joints, balloons and drawings, which another lane has.
- **SolidCraft:** the replies were looked up in the public source of 0.70.0, the version in `.solidcraft-version`.

## What is written

Each key is in both checkers and the schema, with cases in `test/check-cases.json`.

| Asked for | Key | What it does |
|---|---|---|
| 1 | `center.tolerance`, `points_tolerance` | How far a place may be off, in mm. `points_tolerance` holds for the whole list. |
| 2 | `outline.arcs` | `true` counts where arcs end. `"whole"` also counts how far they bulge. |
| 3 | `body` | One body by name or place, for `volume_mm3`, `center_of_mass`, `boxes` and `thick`. |
| 4 | `volume_by` | How much material the step adds, or takes away with a minus. |
| 5 | `inputs` with a text or `{"uses": "width"}` | The text typed in a field, or any formula with that name in it. |
| 6 | `tilt` | The angle between the sketch's sheet and `plane`. |

These were added because some known lines needed them:

| Key | What it does |
|---|---|
| `units` | The unit of a parameter. |
| `size_on` | The line a size stands on. |
| `sits` | The points and directions the newest feature was made with, such as the edges picked for a Fillet. |
| `loose_ends` | How many ends of open curves (lines, arcs, splines, conics) meet no other end. |
| `chosen` | What was chosen in the newest feature's dialog that is no number: a word, yes or no, or how many picks a list has. |

Two things changed for checks we already have. `volume_change` can't be judged when a body couldn't be measured as the step began. And when every choice of an `any` says the same, it is said once, without "one of". One old case was changed to match.

**The text in a dialog:** `timeline.inspect` has it, in `inputs[].expression`, as it was typed. The place of a Box or Cylinder isn't in that list. It is in `definition.corner` or `definition.base`, and the checkers read it from there.

## Limits

- `volume_by` needs the volume from the start of the step. Without it the check can't be judged, so it doesn't fail anyone. The same goes for a body SolidCraft couldn't measure. An open surface has no volume and counts as none.
- `size_on` with a size between two points or lines: the reply we keep doesn't say which points, so the size counts when the line is as long. A size measured from the line itself, a radius or a diameter doesn't count.
- `loose_ends` looks at the learner's own curves only. An end on an edge projected from the part is loose.
- `chosen` needs `null` beside a default choice, because SolidCraft leaves defaults out of the reply. A Rib's Flip can't be asked: which side is right depends on how the line was drawn.
- `sits` reads only the newest feature. A learner who rounds two edges in two goes is refused by a list of two edges.
- `sits` with edges at one height doesn't tell an inner edge from an outer one. That is why `volume_by` stands next to it.
- `tilt` tells the angle, not which way the sheet leans or how high it is.

## Second reading

The code was read again next to the public source of SolidCraft 0.70.0. We found nothing that shouldn't compile. These gave a wrong answer and are fixed, each with cases:

- `size_on` took a radius of the same size, or a size measured from the line itself.
- `loose_ends` saw no ends on splines and conics, so a line that goes on as a spline had a gap.
- `volume_by` counted a body that couldn't be measured as material taken away.
- An arc whose two ends meet reached nowhere with `"arcs": "whole"`.
- The panel asked for loose ends when a path ran back into itself, and didn't say too much or too little for one named body.

The rounds and bevels in the table below were checked against the sizes in the lessons, except lesson 83 and lesson 55, where only the size of the number was.

## Every known wrong answer

"Yes" means that the line for that step in the next table should refuse it.

| Lesson | Step | Wrong answer | Cured | By, or why not |
|---|---|---|---|---|
| 11 sketch-tools | parallel | the left and right sides | no | No: two lines side by side say no order. The degrees of freedom two steps later refuse it. |
| 13 parameters | extrude | 5 typed as a number | yes | inputs |
| 14 components-joints | joint | at a corner of the base | another lane | joints, balloons and drawings |
| 14 components-joints | joint | the arm picked first | another lane | joints, balloons and drawings |
| 21 construction-planes | slope-sketch | the flat sheet | yes | tilt |
| 21 construction-planes | slope-sketch | the sheet above the plate | yes | tilt |
| 21 construction-planes | slope-sketch | the sheet standing up in front | yes | tilt |
| 30 coils-and-threads | thread | from the bottom edge | yes | body with center_of_mass |
| 51 capstone-hinge | joint | the pin instead of the upper half | another lane | joints, balloons and drawings |
| 51 capstone-hinge | joint | a straight edge of the plate instead of the round one | another lane | joints, balloons and drawings |
| 51 capstone-hinge | balloon-1 | the upper half | another lane | joints, balloons and drawings |
| 51 capstone-hinge | balloon-2 | the lower half a second time | another lane | joints, balloons and drawings |
| 51 capstone-hinge | balloons | the upper half once more | another lane | joints, balloons and drawings |
| 58 capstone-phone-stand | sizes | the unit left at mm | yes | units |
| 58 capstone-phone-stand | profile | the upright side at the dot | yes | points_tolerance |
| 58 capstone-phone-stand | wedge | 60 typed as a number | yes | inputs |
| 58 capstone-phone-stand | cable | Y typed as a number | yes | inputs |
| 60 capstone-tool-holder | pocket-outline | in the middle of the block | yes | center with tolerance |
| 60 capstone-tool-holder | pocket-outline | 10 and 15 swapped | yes | center with tolerance |
| 60 capstone-tool-holder | pocket-outline | at the right end | yes | center with tolerance |
| 63 capstone-shelf-bracket | support | 30 typed as a number | yes | inputs |
| 66 capstone-control-knob | groove-circle | around the dot | yes | center with tolerance |
| 66 capstone-control-knob | groove-circle | inside the knob, clear of its edge | yes | center with tolerance |
| 67 capstone-spool-holder | pivot | a straight edge of the plate instead of the round one | another lane | joints, balloons and drawings |
| 68 capstone-pegboard-hook | bend | to the left | yes | points_tolerance |
| 68 capstone-pegboard-hook | bend | from the lower end of the line | yes | points_tolerance |
| 68 capstone-pegboard-hook | peg-circles | 10 from the middle | yes | points_tolerance |
| 68 capstone-pegboard-hook | peg-circles | in front and behind | yes | points_tolerance |
| 70 capstone-planter | profile | 30 and 50 swapped, so the top is the narrow end | yes | points_tolerance |
| 59 capstone-stepped-shaft | section | through the thin part, above the slot | another lane | joints, balloons and drawings |
| 59 capstone-stepped-shaft | section | along the shaft instead of across | another lane | joints, balloons and drawings |
| 59 capstone-stepped-shaft | section | in the view from above | another lane | joints, balloons and drawings |
| 59 capstone-stepped-shaft | dimensions | the height twice | another lane | joints, balloons and drawings |
| 59 capstone-stepped-shaft | section-size | in the front view again | another lane | joints, balloons and drawings |
| 74 capstone-door-wedge | size-back | 18 at the thin end | yes | size_on |
| 72 capstone-desk-tray | dividers | only one of the two strips | yes | volume_by |
| 72 capstone-desk-tray | inside-rounds | where a divider meets the wall | yes | volume_by |
| 72 capstone-desk-tray | inside-rounds | only the far corner | yes | volume_by |
| 71 capstone-bookend | foot-thickness | the short line at the top of the back | yes | size_on |
| 71 capstone-bookend | round | the near one of the two top edges | yes | volume_by, sits |
| 71 capstone-bookend | round | only the top edge | yes | volume_by, sits |
| 75 capstone-cookie-cutter | size | from the top tip to the bottom one | no | No need: the star comes out the same. |
| 75 capstone-cookie-cutter | round | an inner edge on top | no | Not by `sits`: it is as high. `volume_by` would tell it once the right amount has been measured. |
| 75 capstone-cookie-cutter | round | the lower edge of the rim | yes | sits |
| 73 capstone-soap-dish | corners | the four edges around the top | yes | volume_by |
| 73 capstone-soap-dish | corners | only the three you can see | yes | volume_by |
| 73 capstone-soap-dish | drains | toward the back | yes | volume_by |
| 73 capstone-soap-dish | drains | to the left, off the dish | yes | volume_by |
| 73 capstone-soap-dish | rim | only the outer edge | yes | volume_by, sits |
| 73 capstone-soap-dish | rim | the lowest edge for one of them | yes | volume_by, sits |
| 73 capstone-soap-dish | base | the edge of a drain | yes | volume_by |
| 78 capstone-pen-cup | rim | the edge at the bottom | yes | sits |
| 81 capstone-plant-label | dimensions | 100 on a slanted side | yes | size_on |
| 81 capstone-plant-label | tie-circle | in the sunken field | yes | center with tolerance |
| 81 capstone-plant-label | tie-circle | over the end of the label | yes | center with tolerance |
| 81 capstone-plant-label | corners | the two near the point | yes | volume_by |
| 81 capstone-plant-label | corners | only one of the two | yes | volume_by |
| 79 capstone-coaster | round | the edge of the seat | yes | volume_by, sits |
| 79 capstone-coaster | round | the edge at the bottom | yes | volume_by, sits |
| 77 capstone-key-holder | circle | at the upper left, where the shelf goes | yes | center with tolerance |
| 77 capstone-key-holder | circle | in the middle of the plate | yes | center with tolerance |
| 85 capstone-bird-feeder-roof | slope-length | the slope on the right | no | No need: both slopes are as long. |
| 84 capstone-caster-wheel | opening-circle | touching the thick middle | yes | center with tolerance |
| 84 capstone-caster-wheel | opening-circle | over the rim | yes | center with tolerance |
| 84 capstone-caster-wheel | opening-circle | behind the dot, not beside it | yes | center with tolerance |
| 84 capstone-caster-wheel | tread | the inner edges of the rim | yes | volume_by |
| 84 capstone-caster-wheel | tread | only the upper one | yes | volume_by |
| 83 capstone-headphone-hanger | outer-arc | to the left | yes | points_tolerance |
| 83 capstone-headphone-hanger | outer-arc | from the dot, not from the lower end | yes | points_tolerance |
| 83 capstone-headphone-hanger | inner-arc | past the first line | yes | points_tolerance |
| 83 capstone-headphone-hanger | inner-arc | to the right | yes | points_tolerance |
| 83 capstone-headphone-hanger | stem-size | the inner one of the two long lines | yes | size_on |
| 83 capstone-headphone-hanger | round | the two edges of the big curve | yes | volume_by |
| 83 capstone-headphone-hanger | round | only one of the two | yes | volume_by |
| 88 capstone-picture-frame-corner | outline | a square end, no slant | yes | points_tolerance |
| 88 capstone-picture-frame-corner | outline | the slant at the other end | yes | points_tolerance |
| 88 capstone-picture-frame-corner | bevel | the outer edges | yes | volume_by |
| 88 capstone-picture-frame-corner | bevel | only one side | yes | volume_by |
| 86 capstone-wall-vent-cover | lip | the lower edge of the rim | yes | volume_by, sits |
| 86 capstone-wall-vent-cover | lip | the edge of the bowl | yes | volume_by, sits |
| 87 capstone-tape-dispenser | round-back | hanging down | yes | outline with arcs: "whole" |
| 87 capstone-tape-dispenser | nose-size | the short line at the back | yes | size_on |
| 87 capstone-tape-dispenser | axle-sketch | in the low front | yes | center with tolerance |
| 87 capstone-tape-dispenser | axle-sketch | on the edge of the round back | yes | center with tolerance |
| 87 capstone-tape-dispenser | fillets | the short edges at the two ends | yes | volume_by |
| 87 capstone-tape-dispenser | fillets | the upper edges of the low front | yes | volume_by |
| 87 capstone-tape-dispenser | fillets | only one side | yes | volume_by |
| 82 capstone-bottle-cap | top-round | the round edge at the bottom | yes | sits |
| 82 capstone-bottle-cap | top-round | the edge of the opening inside | yes | sits |
| 33 molded-part-features | snap | the hook toward the inside | yes | sits |
| 33 molded-part-features | snap | in the middle of the floor | yes | sits |
| 33 molded-part-features | snap | at the back wall | yes | sits |
| 34 gears | small-pivot | around the other shaft | another lane | joints, balloons and drawings |
| 37 fasteners | screw | from below | yes | body with center_of_mass |
| 42 guided-lofts | rail | bent inward, not outward | yes | outline with arcs: "whole" |
| 43 variable-fillets | face-setbacks | 3 down the front and 6 across the top | yes | body with center_of_mass |
| 43 variable-fillets | face-setbacks | the long edge at the back | yes | body with center_of_mass |
| 43 variable-fillets | face-setbacks | the first block | yes | body with center_of_mass |
| 43 variable-fillets | unequal-bevel | 3 down the front and 6 across the top | yes | body with center_of_mass |
| 43 variable-fillets | unequal-bevel | the long edge at the back | yes | body with center_of_mass |
| 44 first-drawing | section | beside the hole | another lane | joints, balloons and drawings |
| 44 first-drawing | section | up and down, not across | another lane | joints, balloons and drawings |
| 44 first-drawing | section | through the lower left view | another lane | joints, balloons and drawings |
| 44 first-drawing | length | the width | another lane | joints, balloons and drawings |
| 44 first-drawing | length | the thickness | another lane | joints, balloons and drawings |
| 44 first-drawing | width | the length again | another lane | joints, balloons and drawings |
| 44 first-drawing | dimensions | the radius | another lane | joints, balloons and drawings |
| 44 first-drawing | dimensions | the width again | another lane | joints, balloons and drawings |
| 44 first-drawing | thickness | the length of that view | another lane | joints, balloons and drawings |
| 48 assembly-drawing | balloon-base | the block, not the base | another lane | joints, balloons and drawings |
| 48 assembly-drawing | balloons | the base once more | another lane | joints, balloons and drawings |
| 49 detail-break-views | detail | the middle of the bar, where nothing is | another lane | joints, balloons and drawings |
| 49 detail-break-views | detail | the thin view | another lane | joints, balloons and drawings |
| 49 detail-break-views | detail | as big as before | another lane | joints, balloons and drawings |
| 50 capstone-bracket | length | the height | another lane | joints, balloons and drawings |
| 50 capstone-bracket | length | the width of the leg | another lane | joints, balloons and drawings |
| 50 capstone-bracket | height | the length again | another lane | joints, balloons and drawings |
| 50 capstone-bracket | dimensions | the length again | another lane | joints, balloons and drawings |
| 59 capstone-stepped-shaft | thread | from the step up | yes | center_of_mass (an old key) |
| 65 capstone-hose-adapter | thread | from the step up | yes | center_of_mass (an old key) |
| 55 capstone-surface-scoop | round | the lower edge | yes | volume_by, sits |
| 55 capstone-surface-scoop | round | an upright edge at the end | yes | volume_by, sits |
| 59 capstone-stepped-shaft | chamfers | only the top edge | yes | volume_by, sits |
| 59 capstone-stepped-shaft | chamfers | the edge of the step for the lowest one | yes | volume_by, sits |
| 63 capstone-shelf-bracket | rib | sideways instead of into the corner | no | Not safely: the diagonal is drawn by eye, and its rib can be as big as the wrong one. |
| 65 capstone-hose-adapter | large-bevel | the edge of the step | yes | volume_by, sits |
| 65 capstone-hose-adapter | large-bevel | the edge of the hole | yes | volume_by, sits |
| 68 capstone-pegboard-hook | return | beside the end of the curve | yes | loose_ends |
| 68 capstone-pegboard-hook | sweep | the last line left out | yes | chosen |
| 68 capstone-pegboard-hook | tip | an edge of the plate | yes | volume_by |
| 68 capstone-pegboard-hook | pegs | only one of the two | yes | volume_by |
| 70 capstone-planter | shell | walls outward | yes | chosen |
| 70 capstone-planter | rim | the inner edge | yes | volume_by, sits |
| 70 capstone-planter | rim | the edge at the bottom | yes | volume_by, sits |
| 80 capstone-curtain-bracket | roots | only the right side | yes | volume_by |
| 80 capstone-curtain-bracket | roots | the front and back of the arm | yes | volume_by |

## What each lesson should change

Each line goes into the part of the step's `check` that is named; a "new part" goes into its `all`, and a check without `all` needs one around it first. The `say` texts are drafts. The numbers come from the commands in the step's `demo`, worked out by hand, and none was measured in SolidCraft.

| Lesson | Step | JSON | Where the numbers come from |
|---|---|---|---|
| 13 parameters | extrude | feature part: `"inputs": {"Distance": "height"}` | text, no number to prove |
| 21 construction-planes | slope-sketch | sketch part: `"plane": "XY", "tilt": 45` | places, from the demo |
| 30 coils-and-threads | thread | new part in `all`: `{"kind": "bodies", "body": 2, "center_of_mass": {"at": [null, null, 9.51], "tolerance": 0.3, "say": "The thread should start at the top edge of the rod."}}` | balance point, worked out by hand (10.49 from the other end) |
| 58 capstone-phone-stand | sizes | parameters part: `"units": {"angle": "deg"}` | text, no number to prove |
| 58 capstone-phone-stand | profile | sketch part: `"points": [[0, 0], [0, 0], [60, 0], [60, 0], [60, 104], [60, 104]], "points_tolerance": 25` | places, from the demo |
| 58 capstone-phone-stand | wedge | feature part: `"inputs": {"Distance": "width"}` | text, no number to prove |
| 58 capstone-phone-stand | cable | feature part, in place of its `inputs`: `"inputs": {"Length": 18, "Width": 10, "Height": 14, "Y": {"uses": "width"}}` | text, no number to prove |
| 60 capstone-tool-holder | pocket-outline | sketch part: `"center": {"at": [10, 15], "tolerance": 3, "say": "The circle belongs near the left end, halfway from front to back."}` | places, from the demo |
| 63 capstone-shelf-bracket | support | feature part: `"inputs": {"Distance": "shelf_depth"}` | text, no number to prove |
| 66 capstone-control-knob | groove-circle | sketch part: `"center": {"at": [12, 0], "tolerance": 1.5, "say": "The small circle belongs on the edge of the knob, at the right."}` | places, from the demo |
| 68 capstone-pegboard-hook | bend | sketch part: `"points": [[0, 40], [0, 40], [20, 40]], "points_tolerance": 8` | places, from the demo |
| 68 capstone-pegboard-hook | peg-circles | sketch part: `"points": [[-12.7, 0], [12.7, 0]], "points_tolerance": 1` | places, from the demo |
| 70 capstone-planter | profile | sketch part: `"points": [[30, 0], [30, 0], [50, 60], [50, 60]], "points_tolerance": 8` | places, from the demo |
| 74 capstone-door-wedge | size-back | sketch part: `"size_on": {"size": 18, "line": [[80, 0], [80, 18]], "tolerance": 8, "say": "18 belongs on the short line at the right."}` | places, from the demo |
| 72 capstone-desk-tray | dividers | bodies part: `"volume_by": {"value": 8436, "tolerance": 3500}` | volume, worked out by hand; the strips are drawn by eye, so measure a few tries |
| 72 capstone-desk-tray | inside-rounds | bodies part: `"volume_by": {"value": 46.35, "tolerance": 3}` | volume, worked out by hand |
| 71 capstone-bookend | foot-thickness | sketch part: `"size_on": {"size": 5, "line": [[60, 0], [60, 5]], "tolerance": 4, "say": "5 belongs on the short line at the end of the foot."}` | places, from the demo |
| 71 capstone-bookend | round | bodies part: `"volume_by": {"value": -34.34, "tolerance": 1}`<br>feature part: `"sits": {"at": {"edges": [[0, null, 80], [60, null, 0]]}, "say": "Two edges: the outer one at the top and the lower one at the end of the foot."}` | volume, worked out by hand; `sits` needs both edges in one Fillet |
| 75 capstone-cookie-cutter | round | feature part: `"sits": {"at": {"edges": [[null, null, 20]]}, "say": "Round the edge at the top of the rim."}` | places, from the demo |
| 73 capstone-soap-dish | corners | bodies part: `"volume_by": {"value": -988.9, "tolerance": 60}` | volume, worked out by hand |
| 73 capstone-soap-dish | drains | bodies part: `"volume_by": {"value": -1638.8, "tolerance": 400}` | volume, worked out by hand |
| 73 capstone-soap-dish | rim | bodies part: `"volume_by": {"value": -83.74, "tolerance": 4}`<br>feature part: `"sits": {"at": {"edges": [[null, null, 18]]}, "say": "Both edges are at the top of the rim."}` | volume, worked out by hand; `sits` needs both edges in one Fillet |
| 73 capstone-soap-dish | base | bodies part: `"volume_by": {"value": -42.88, "tolerance": 2}` | volume, worked out by hand |
| 78 capstone-pen-cup | rim | feature part: `"sits": {"at": {"edges": [[null, null, 90]]}, "say": "Round the outer edge at the top."}` | places, from the demo |
| 81 capstone-plant-label | dimensions | new part in `all`: `{"any": [{"kind": "sketch", "active": true, "size_on": {"size": 100, "line": [[20, 20], [20, 120]], "tolerance": 8, "say": "100 belongs on one of the long upright lines."}}, {"kind": "sketch", "active": true, "size_on": {"size": 100, "line": [[-20, 20], [-20, 120]], "tolerance": 8, "say": "100 belongs on one of the long upright lines."}}]}` | places, from the demo |
| 81 capstone-plant-label | tie-circle | sketch part: `"center": {"at": [0, 111], "tolerance": 6, "say": "The circle belongs just below the point, in the middle."}` | places, from the demo |
| 81 capstone-plant-label | corners | bodies part: `"volume_by": {"value": -11.59, "tolerance": 1}` | volume, worked out by hand |
| 79 capstone-coaster | round | bodies part: `"volume_by": {"value": -67.12, "tolerance": 2}`<br>feature part: `"sits": {"at": {"edges": [[null, null, 5]]}, "say": "Round the outer edge at the top."}` | volume, worked out by hand |
| 77 capstone-key-holder | circle | sketch part: `"center": {"at": [30, 25], "tolerance": 10, "say": "The circle belongs in the lower left part of the plate."}` | places, from the demo |
| 84 capstone-caster-wheel | opening-circle | sketch part: `"center": {"at": [17, 0], "tolerance": 2.5, "say": "The circle belongs to the right of the dot, clear of the middle and of the rim."}` | places, from the demo |
| 84 capstone-caster-wheel | tread | bodies part: `"volume_by": {"value": -711.9, "tolerance": 60}` | volume, worked out by hand |
| 83 capstone-headphone-hanger | outer-arc | sketch part: `"points": [[0, -50], [0, -50], [40, -50]], "points_tolerance": 8` | places, from the demo |
| 83 capstone-headphone-hanger | inner-arc | sketch part: `"points": [[34, -50], [34, -50], [6, -50]], "points_tolerance": 5` | places, from the demo |
| 83 capstone-headphone-hanger | stem-size | sketch part: `"size_on": {"size": 50, "line": [[0, 0], [0, -50]], "tolerance": 4, "say": "50 belongs on the outer one of the two long lines."}` | places, from the demo |
| 83 capstone-headphone-hanger | round | bodies part: `"volume_by": {"value": -409.8, "tolerance": 22}` | volume, worked out by hand; counts on the edge running on along the straight lines |
| 88 capstone-picture-frame-corner | outline | sketch part: `"points": [[0, 0], [80, 0], [80, 20], [20, 20]], "points_tolerance": 5` | places, from the demo |
| 88 capstone-picture-frame-corner | bevel | bodies part: `"volume_by": {"value": -15.04, "tolerance": 2}` | volume, worked out by hand |
| 86 capstone-wall-vent-cover | lip | bodies part: `"volume_by": {"value": -21.87, "tolerance": 1.5}`<br>feature part: `"sits": {"at": {"edges": [[null, null, 0]]}, "tolerance": 1, "say": "Round the upper edge of the rim."}` | volume, worked out by hand |
| 87 capstone-tape-dispenser | round-back | sketch part: `"outline": {"arcs": "whole", "top": {"min": 35}, "say": "The curve should bend up, away from the lines."}` | places, from the demo |
| 87 capstone-tape-dispenser | nose-size | sketch part: `"size_on": {"size": 20, "line": [[120, 0], [120, 20]], "tolerance": 5, "say": "20 belongs on the short line at the front."}` | places, from the demo |
| 87 capstone-tape-dispenser | axle-sketch | sketch part: `"center": {"at": [30, 25], "tolerance": 5, "say": "The circle belongs in the middle of the round back."}` | places, from the demo |
| 87 capstone-tape-dispenser | fillets | bodies part: `"volume_by": {"value": -51.5, "tolerance": 3}` | volume, worked out by hand |
| 82 capstone-bottle-cap | top-round | feature part: `"sits": {"at": {"edges": [[null, null, 24]]}, "tolerance": 2, "say": "Round the outer edge at the top of the cap."}` | places, from the demo |
| 33 molded-part-features | snap | feature part: `"sits": {"at": {"position": [30, 5, null]}, "toward": {"hook": [0, -1, 0]}, "tolerance": 3, "say": "The clip belongs at the front wall, with its hook toward the outside."}` | places, from the demo |
| 37 fasteners | screw | new part in `all`: `{"kind": "bodies", "body": 3, "center_of_mass": {"at": [null, null, 4.6], "tolerance": 1, "say": "The screw should go in from above."}}` | balance point, a rough estimate (about 1.4 from below) |
| 42 guided-lofts | rail | sketch part: `"outline": {"arcs": "whole", "right": {"min": 12}, "say": "The curve should bend outward."}` | places, from the demo |
| 43 variable-fillets | face-setbacks | new part in `all`: `{"kind": "bodies", "body": 2, "center_of_mass": {"at": [80, 15.0929, 9.9439], "tolerance": 0.001, "say": "It belongs on the second block: the long edge at the front, 3 across the top and 6 down the front."}}` | balance point, worked out by hand; the nearest wrong one is 0.004 away |
| 43 variable-fillets | unequal-bevel | new part in `all`: `{"kind": "bodies", "body": 3, "center_of_mass": {"at": [140, 15.2132, 9.8782], "tolerance": 0.003, "say": "It belongs on the third block: the long edge at the front, 3 across the top and 6 down the front."}}` | balance point, worked out by hand; the nearest wrong one is 0.015 away |
| 59 capstone-stepped-shaft | thread | new part in `all`: `{"kind": "bodies", "center_of_mass": {"at": [null, null, -31.756], "tolerance": 0.05, "say": "The thread should start at the top end."}}` | an estimate (−31.637 from the step up): measure before use |
| 65 capstone-hose-adapter | thread | new part in `all`: `{"kind": "bodies", "center_of_mass": {"at": [null, null, -23.15], "tolerance": 0.25, "say": "The thread should start at the top end."}}` | an estimate (−22.56 from the step up): measure before use |
| 55 capstone-surface-scoop | round | bodies part: `"volume_by": {"value": -1.648, "tolerance": 0.4}`<br>feature part: `"sits": {"at": {"edges": [[null, null, 4]]}, "tolerance": 1, "say": "Round the upper edge."}` | volume, worked out by hand |
| 59 capstone-stepped-shaft | chamfers | bodies part: `"volume_by": {"value": -9.163, "tolerance": 1}`<br>feature part: `"sits": {"at": {"edges": [[null, null, 0], [null, null, -50]]}, "say": "Two edges: the one at the top end and the one at the bottom end."}` | volume, worked out by hand; `sits` needs both edges in one Chamfer |
| 65 capstone-hose-adapter | large-bevel | bodies part: `"volume_by": {"value": -9.294, "tolerance": 0.5}`<br>feature part: `"sits": {"at": {"edges": [[null, null, -40]]}, "say": "The edge belongs to the large end, at the bottom."}` | volume, worked out by hand |
| 68 capstone-pegboard-hook | return | sketch part: `"loose_ends": {"equals": 2}` | places, from the demo |
| 68 capstone-pegboard-hook | sweep | feature part: `"chosen": {"values": {"path": {"min": 3}}, "say": "The rod has to follow all three pieces of the way."}` | text, no number to prove |
| 68 capstone-pegboard-hook | tip | bodies part: `"volume_by": {"value": -2.396, "tolerance": 0.3}` | volume, worked out by hand |
| 68 capstone-pegboard-hook | pegs | bodies part: `"volume_by": {"value": 314.2, "tolerance": 30}` | volume, worked out by hand |
| 70 capstone-planter | shell | feature part: `"chosen": {"values": {"direction": ["inside", null]}, "say": "The walls belong on the inside. Set the direction to Inside."}` | text, no number to prove |
| 70 capstone-planter | rim | bodies part: `"volume_by": {"value": -137.5, "tolerance": 10}`<br>feature part: `"sits": {"at": {"edges": [[null, null, 60]]}, "say": "Round the outer edge at the top."}` | volume, worked out by hand |
| 80 capstone-curtain-bracket | roots | bodies part: `"volume_by": {"value": 13.73, "tolerance": 2.5}` | volume, worked out by hand |

## Unproven, and what would prove it

| What | Command |
|---|---|
| The JavaScript checker, the cases and the schema test | `node --test test/` |
| The Rust checker with the same cases, and the panel's words | `cargo test` in `plugin/learn-src` |
| The lessons still fit the schema | `node tools/validate.mjs` |
| No new wording repeats five words of a lesson (searched by hand only) | `node tools/check-split.mjs` |
| The numbers above, once a lesson has them | `npm run replay` for the right answers, then `node tools/break-lessons.mjs <lesson>` for the wrong ones |

Look at these first:

- **Balance points in lesson 43:** the right and the nearest wrong one are 0.004 mm apart.
- **Threads in lessons 59 and 65, the screw in lesson 37:** the numbers are estimates.
- **Lesson 72, dividers:** the strips are drawn by eye, so the tolerance is wide.

## What the owner should decide

1. **Do the five extra keys stay?** `units`, `size_on`, `sits`, `loose_ends` and `chosen` go beyond the six parts. Without them, the lines that name them in the first table stay uncured. We suggest keeping them.
2. **Must two edges be done in one go?** It matters for `sits` in lessons 59 (chamfers), 71 and 73 (rim). If two goes are fine, leave `sits` out there. `volume_by` then still catches the wrong answers with another amount, but only counts what was done since the step began.
3. **Which lessons go first?** We suggest lessons 13, 58 and 63: they ask for text only, so there is no number to measure.

A line of `tools/cases/known.mjs` can go once `tools/break-lessons.mjs` says its wrong answer is refused.
