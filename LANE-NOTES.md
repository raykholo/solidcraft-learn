# Lessons 71 to 88: wrong answers and other right ways

**Nothing here has been run.** We wrote the cases and judged the checks by reading the lessons and
`presenter/lib/checks.mjs`. Everything below is what the code should do, not what a run showed.
A second reader went through every case, the volumes and the places again, also without a run; see "Second reading".

## What is there

- `tools/cases/mistakes-71-88.mjs` (`MISTAKES`): wrong answers for the 166 steps that `tools/mistakes.mjs` lacks.
- `tools/cases/other-ways-71-88.mjs` (`OTHER_WAYS`): right answers done differently, or the reason there are none, for the 223 steps that `tools/other-ways.mjs` lacks.
- Lessons 71 to 88 have 296 steps with a check. 44 only watch the camera and 252 check the design.
  `tools/break-lessons.mjs` skips camera steps and works on design commands only, so the 44 have no case.
  The other 252 each have a wrong answer and another right way (or a reason), in an old file or a new one.
  We compared step names as text, without loading the new files.
- `test/cases-71-88.test.mjs`: step names, coverage, command and parameter names, places in History, and six of the
  cures below on made-up designs. Written, not run.

`tools/break-lessons.mjs` doesn't read the new files yet. No step is in both sets, so this is enough:

    import { MISTAKES as MORE_MISTAKES } from "./cases/mistakes-71-88.mjs";
    import { OTHER_WAYS as MORE_WAYS } from "./cases/other-ways-71-88.mjs";
    const own = Object.entries(MISTAKES[lesson.id]?.[step.id] ?? MORE_MISTAKES[lesson.id]?.[step.id] ?? {});
    const own = OTHER_WAYS[lesson.id]?.[step.id] ?? MORE_WAYS[lesson.id]?.[step.id];

Once wired in, it will report the steps below as judged wrongly until their checks are cured. That is intended.

## Do these first

1. **Three Finish Sketch steps say Done after Cancel Sketch.** An older sketch has the same shape, and `newest` then finds that one.
2. **"To one side only" passes** in 71 `width`, 85 `length`, 87 `width` and 87 `axle`. The part ends up beside the middle.
3. **Growing down instead of up passes** in seven steps. The next sketch or cut then misses the part.
4. **A shell opened at the wrong face passes** in 72, 73, 78, 82 and 85.
5. **Fillets one after the other are refused** in 14 steps, although the part is the same.

## One small addition that cures many

`bodies.volume_change` only knows "more" and "less". An optional `volume_by: { value, tolerance }`, the change since the
step began, would tell one edge from two and most wrong edges from right ones, however roughly the outline was
drawn. The `base` snapshot is already passed in. It is needed in `checks.mjs` and `checks.rs`.
Below, "by N" means `volume_by` with N mm³. We worked the numbers out by hand: read them from a run before use.

Two more, equally small:

- `center.tolerance` in the sketch check. It is fixed at 0.05 mm, too strict for "click near".
- `outline` counting arc ends as well as line ends (`lineEnds` in `sketchFacts`).

## Wrong work the check accepts

"Stuck" means a later step fails and doesn't say why. "Looks" means the lesson can be finished, but the part is wrong.

### 71 bookend

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| reach | 60 on the tall line, or on the top of the foot: `sizes` doesn't know which line | stuck at `width` | `outline` with width 60 to 60 |
| height | 80 on the inner line | stuck at `width` | `outline` with height 80 to 80 |
| foot-thickness | 5 on the top of the back | the next step asks for it again | `points: [[60, 5]]` (see "Points" below) |
| thickness | 5 on the top of the foot | stuck at `width` | `points: [[5, 80]]` |
| width | one side only: same volume | stuck at the holes | `boxes` (0, -40, 0) to (60, 40, 80) |
| triangle | behind the back; with a gap | looks; stuck at `brace` | `outline`: left 0 to 5, bottom 0 to 5, right 20 to 60, top 30 to 80 |
| brace | one side only | looks | `center_of_mass` at (null, 0, null) |
| round | only one edge; the near top edge | looks | by 34.3 for one edge. The near top edge has the same length: no cure |

### 72 desk tray

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| outline | 80 by 120; around the dot | stuck at the dividers | `outline`: left 0, bottom 0, width 100 to 140, height 78 to 82 |
| block | downward; both ways | stuck at `shell` | `boxes` (0, 0, 0) to (120, 80, 30), tolerance 10 |
| shell | open at the bottom or front; walls outward | stuck later | `center_of_mass` at (null, null, 9.33), tolerance 1.5 |
| divider-outlines | past the front of the tray | looks | `outline`: bottom -1 to 1 |
| dividers | one strip; downward | looks | by 8436, tolerance 600 |
| notch-outline | middle of the wall; bottom edge | looks | `center` at (null, 30) |
| inside-rounds | one corner; a divider's corner | looks | by 46.4, tolerance 3 |

### 73 soap dish

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| outline | 75 by 110; around the dot | stuck at the slots | `outline`, as in 72 |
| blank | downward | stuck at `shell` | `boxes` (0, 0, 0) to (110, 75, 18), tolerance 8 |
| corners | the edges around the top; three of four | looks | by 989, tolerance 5 |
| shell | open at the bottom or front; walls outward | stuck later | `center_of_mass` at (null, null, 5), tolerance 1.5 |
| slot | along the dish; at the right end | stuck at `drains` | `outline`: left 10 to 26, right up to 30, height at least 15 |
| drains | toward the back; perhaps to the left | looks | by 1639, tolerance 20 |
| rim | one edge; the lowest edge | looks | by 83.7, tolerance 3. The lowest edge gives almost the same change |
| base | the edge of a drain | looks | by 43, tolerance 3 |

### 74 door wedge

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| size-back | 18 at the thin end | stuck at `size` | none here, if the back was drawn at 18. In `size`: `points` for all four corners |
| ridge-section | above the ramp; inside the wedge; near the thick end | stuck at `ridge` or `repeat` | `outline`: left 20 to 30, bottom 3 to 6.7, top 7.3 to 10 |
| hang | down through the ramp; into the thick end | looks | `any` of two `holes` checks, (70, -15, 8) and (70, 15, 8), tolerance 6 |

### 75 cookie cutter

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| size | a tip to an inner corner; top tip to bottom tip | bent star; harmless | `outline` with width 60 to 60. It can't see the second one when the star was drawn at 60 |
| offset | inward | the later rim doesn't fit | `outline` with width at least 61 |
| flange-outline | inward | stuck at `flange` | `outline` with width at least 61 |
| **finish-flange** | **canceled**: the wall's sketch has 16 lines, too | stuck at `flange` | add `plane: "XY", offset: 18` |
| round | an inner edge; the lower edge; no volume is asked for | looks | `volume_change: "less"`. The lower edge: no cure |

### 76 to 78

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| 76 roots | the bend of each hook: same length, same volume | looks | no cure with today's fields |
| 77 circle | where the shelf goes; middle of the plate | stuck at `shelf` or `repeat` | `center` at (30, 25), needs `center.tolerance` 3 |
| 77 shelf-outline | along the pegs; along the front; past the plate | stuck at `shelf`, or looks | `outline`: left 8 to 12, right 168 to 172, bottom 57 to 61, top 65 to 69 |
| 78 shell | open at the bottom or both ends; outward | stuck at `rim` | `center_of_mass` at (0, 0, 39.59), tolerance 0.1 |
| 78 hole | in the floor; in the rim | stuck at `pattern`; looks | let `holes.center` take null, then (null, null, 60), tolerance 20 |
| 78 pattern | around the red line, if SolidCraft builds it | looks | `center_of_mass` at (0, 0, null), tolerance 0.05 |
| 78 rim | the inner edge; the bottom edge | looks | by 40.1, tolerance 1. The bottom edge: add a `center_of_mass` height from a run |

### 79 and 80

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| 79 outline | beside the dot | looks: off-center seat | `points: [[0, 0]]`, as lesson 84 does |
| 79 seat-circle | beside the dot (its cases are in the old file) | looks | `points: [[0, 0]]` |
| 79 disk | downward: same volume | stuck at `seat-sheet` | `boxes` (-50, -50, 0) to (50, 50, 5) |
| 79 slot | inside the seat; over the outer edge | stuck at `grip`; looks | `outline`: left at least 36, right up to 49 |
| 79 round | the seat's edge; the bottom edge | looks | by 67.1, tolerance 2. The bottom edge: no cure |
| 80 arm-outline | lying; with a gap; over the lower screw | stuck at `arm` or `cradle` | `outline`: left 24 to 28, right 32 to 36, bottom 0 to 6, top 50 to 55 |
| 80 roots | front and back; one side | looks | by 13.7, tolerance 3 |

### 81 plant label

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| dimensions | 100 on a slanted side | stuck at `blank` | `outline` with height 110 to 130 |
| blank | downward: the box tolerance of 5 is more than the 3 mm thickness | stuck at `panel-sheet` | `center_of_mass` at (null, null, 1.5) |
| panel | wider than the label; up to the flat end | looks; stuck at the tie hole | `outline`: left -18 to -5, right 5 to 18, bottom 25 to 60, top 90 to 106 |
| tie-circle | in the sunken field; over the end | looks | `center` at (0, 111), needs `center.tolerance` 4 |
| corners | the two near the point; one of two | looks | by 11.6, tolerance 2 |

### 82 bottle cap

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| shell | open at the top or both ends; outward | stuck at `thread` | `center_of_mass` at (0, 0, 14.35), tolerance 0.1 |
| thread | outside; Modeled left off; from the closed end | looks: the cap won't screw on | `volume_change`, and `volume_by` from a run |
| ridge | downward from the offset | looks | `boxes` (-16, -16, 0) to (17, 16, 24), tolerance 3 |
| grips | around the red line, if SolidCraft builds it | looks | `center_of_mass` at (0, 0, null), tolerance 0.05 |
| top-round | an edge at the bottom | looks | by 21.3, tolerance 1. The outer bottom edge: no cure |

### 83 headphone hanger

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| outer-arc | to the left; from the dot | stuck at `close` or `width` | `outline` with right 30 to 45, once it counts arc ends |
| tip | outside the curve | stuck at `close` | `outline` with right 30 to 42 |
| inner-arc | past the first line; to the right | stuck at `close` | `outline`, once it counts arc ends |
| stem-size | the inner line | almost the same shape | none needed |
| outer-size | 20 on the small curve, when the big one was drawn at 20 | stuck at `size` | no cure with today's fields; `size` does refuse it |
| plate | downward | looks: the plate hangs into the hook | `boxes` (-15, -25, -70) to (40, 25, 6), tolerance 5 |
| round | the big curve; one edge | looks | `volume_by` from a run |

### 84 caster wheel

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| hub-side | up; beside the dot | stuck later | `outline`: left 0 to 0, top 0 to 0, bottom -10 to -3 |
| rim-side | the rim higher than the hub | looks | `outline` with top 0 to 0 |
| revolve | around the red line | stuck at `bore` | `center_of_mass` at (0, 0, null), as lessons 78 and 82 do |
| opening-circle | touching the thick middle; over the rim | looks | `center` at (17, 0), needs `center.tolerance` 1.5 and `any` for other sides |
| **opening-finish** | **canceled**: the bore's sketch is one circle on XY, too | stuck at `opening` | a `feature` check: exactly 3 of `Sketch`, as lesson 82 does |
| tread | inner edges; one edge | looks | by 712, tolerance 60 |

### 85 bird feeder roof

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| outline | upside down; beside the dot | stuck later | `outline`: left 0 to 0, bottom 0 to 0, top at least 30 |
| span | 120 on the slope | stuck later | `outline` with width 120 to 120 |
| slope-length | the right slope | stuck at `pitch`: with 84.8528, a 45 degree corner at the left just misses | no cure with today's fields; two 45 degree angles would avoid it |
| pitch | between the two slopes | stuck at `length` | `outline` with top 59.9 to 60.1 |
| length | one side only: same volume | stuck at `hanging-hole` | `boxes` (0, -80, 0) to (120, 80, 60) |
| underside | open at a slope or an end; outward | stuck or looks | `volume_mm3` 66100, tolerance 20 |
| hanging-hole | down through a slope; one end only | looks | `holes`: `any` of (60, -80, 54) and (60, 80, 54), tolerance 8. One end only: no cure |
| eaves | inner edges; one edge | looks | `volume_by` from a run |

### 86 wall vent cover

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| dish | around the red line: no volume is asked for | stuck at `slot-plane` or later | `center_of_mass` at (0, 0, null) |
| slot | along the copies; through the middle | looks; stuck at `slots` | `outline`: left -30 to -20, right 20 to 30, bottom -30 to -22, top -26 to -18 |
| slots | along the slot; toward the front | looks | `center_of_mass` at (0, 0, null), tolerance 0.3 |
| lip | the lower edge; the bowl's edge | looks | by 21.9, tolerance 1. The lower edge: no cure |

### 87 tape dispenser

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| low-front | to the left; beside the dot | stuck later | `outline`: left 0 to 0, bottom 0 to 0, right at least 100 |
| round-back | hanging down | stuck at `profile` or later | nothing small here |
| profile | the last line to the front end, not to the dot: it closes a shape with the arc and the low front | looks: the lower half is missing | `points: [[0, 0], [0, 0]]`: two ends meet on the dot |
| base-size | 120 on the low top | stuck at `dimensions` | `outline` with width 120 to 120 |
| nose-size | 20 on the back line | almost the same shape | `points: [[120, 20]]` |
| width | one side only: only the count of bodies is checked | stuck at `pocket` | `boxes` (0, -16, 0) to (120, 16, 50), tolerance 2 |
| axle-sketch | in the low front; on the hill's edge | looks | `center` at (30, 25), needs `center.tolerance` 5 |
| axle | one side only: a hole in one wall | looks | `center_of_mass` at (null, 0, null) |
| fillets | the short edges; the upper edges; one side | looks | by 51.5, tolerance 3 |

### 88 picture frame corner

| Step | Accepted | Effect | Smallest cure |
|---|---|---|---|
| outline | a square end; the slant at the wrong end | stuck at `mirror` | ask for the 45 degrees, or `points` for the four corners with a tolerance of 3. Today's 0.05 would refuse a click "at about" the place |
| rail | downward | stuck at `rabbet` | `boxes` (0, 0, 0) to (80, 20, 10), tolerance 3 |
| **ledge-finish** | **canceled**: the outline is four lines on XY, too | stuck at `rabbet` | a `feature` check: exactly 2 of `Sketch` |
| mirror | at the square end; at the long inner side | stuck at `bevel` | `boxes` (0, 0, 0) to (80, 80, 10), tolerance 3 |
| slot-outline | under the ledge; across the outer edge | stuck at `slot`; looks | `outline`: left at least 25, bottom at least 1, top up to 14 |
| bevel | the outer edges; one side | looks | by 15, tolerance 2 |

## Right work the check refuses

- **One edge after the other.** 14 steps want an exact number of fillets or chamfers: 71 `round`, 72 `inside-rounds`,
  73 `corners` and `rim`, 74 `nose`, 76 `roots`, 77 `roots`, 80 `roots`, 81 `corners`, 83 `round`, 84 `tread`,
  85 `eaves`, 87 `fillets`, 88 `bevel`. Cure: `min` for `equals`. In 73, `base` must then change to `min`, too.
  Do it together with `volume_by`, or one edge too few gets easier to miss.
  In 73 `corners` there is no case for it: two fillets move every later place in History by one, and the demos of
  `cut` and `drains` name places. A learner who does it is refused at `corners` all the same.
- **73 `cut` and 84 `bore`, with All as the extent.** The hole is the same, but the check wants "Distance", which we expect
  such an extrude not to list. Cure: drop `inputs` and use `volume_by`.
- **Points in sketches whose own axes point another way.** `points` compares the sketch's own numbers, while `outline` and
  `center` place them in the design. Someone whose front sheet runs the other way would be refused in 80 `cradle-right`
  and `cradle-outline`, and in 86 `bowl-side` and `section`. Cure: put `points` through `place()`, too. Until then the
  `points` cures above share the weakness. We have no case for this; the tool stops after a turned sketch.

## What else we don't know

- Whether SolidCraft accepts every command here. For wrong work a refusal is fine; for right work it would be our mistake.
- **Which way the axes run in a sketch on an upright face.** 72 `notch-start` has one, clicked as the step asks. No demo
  sketches on such a face, and the tool draws the next circle by the sketch's own numbers. If it then refuses `notch`,
  the case is at fault, not the check.
- 75 `size` with the right tip first: whether a level size between two ends may be given from right to left.
- Whether picks on edges and faces land where we mean. We worked the places out by hand.
- Whether these stay harmless later on: 83 `outer-arc` and `inner-arc` a millimeter off, and 75 with another line clicked for the offset.
- Commands and parameters all occur in a demo or in the two old files. One value is new: the thread size `M32` in 82, a wrong answer.

## Second reading

Changed after reading everything again:

- 73 `corners`: the way with two fillets is gone, for the reason above.
- 75 `rim-left`: "from the bottom up" became "in two goes". The demo of `flange-outline` offsets `l1` to a side, and
  with `l1` at the bottom that side may be the inner one. The old file does the same in 75 `left-half`: worth a look there.
- 74 `size`, 81 `top-width`, 83 `stem-size`: the size between two ends now runs to the right or up.
- 86 `section`: the end that misses the first point is 2 mm away, not 1, so that it can't snap onto it.
- 82 `thread`: the label said the edge was clicked at the back; only the wall is.
- 87 `profile` was missing among the wrong work a check accepts. 88 `outline` had a cure that refused right work.

## For the owner to decide

1. Add `volume_by`, `center.tolerance` and arc ends in `outline`? Without them about half of the "looks" rows stay.
2. Should fillets made one after the other count as right? We say yes, as lesson 6 does.
3. Which "looks" rows matter? A rounding on the wrong edge spoils nothing that follows. Any you leave should lose its case.
