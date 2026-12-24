# Lesson checks tell more wrong sketches and bodies apart

## What changes for a learner

Nothing yet, apart from one message: where a step has several right answers and we would say the same about each, we say it once. The lessons take up the new checks later. Then a step can say "not quite" right away where it says "done" today, for example when:

- a circle or line drawn by eye is in the wrong part of the sketch, or a curve bends the wrong way
- a sketch lies on a flat sheet, not on the slanted one
- the wrong edge, or only one of two edges, is rounded
- a number is typed where the name of a size belongs, so the part would stop following it
- the change is made to the wrong one of several bodies

## What changes for a lesson writer

- `sketch`: `center` takes a `tolerance`, `points` a `points_tolerance`. `outline` counts arcs with `arcs`. New: `tilt`, `size_on`, `loose_ends`.
- `bodies`: `body` names the one that is meant. `volume_by` asks how much material the step adds or takes away.
- `feature`: `inputs` takes a text or `{"uses": "width"}`. `sits` asks where the feature was made, `chosen` what was picked in its dialog, such as which way a Shell goes.
- `parameters`: `units`.

All of them are optional, and the keys we had keep their meaning. One exception: `volume_change` can't be judged when SolidCraft couldn't measure a body as the step began. `schema/lesson.schema.json` explains each one, and `test/check-cases.json` has right, wrong and missing data for both checkers.

## Not tested yet

Nothing here has been built or run. LANE-NOTES.md lists the commands.
