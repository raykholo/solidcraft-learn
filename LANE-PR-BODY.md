## What changes for a learner

Nothing yet: no lesson asks for the new checks. Once the lessons take them (LANE-NOTES.md has each one), Next no longer says Done when

- a joint holds the wrong parts or sits in the wrong place,
- two balloons point at the same part,
- a drawing shows the same size twice instead of two sizes,
- a cut or an enlarged detail is taken in the wrong place,
- an angle was entered in millimeters,
- two gears are linked by the wrong ratio.

A section or detail view that the sheet can't draw is no pass either: the panel asks the learner to look.

One message is clearer right away. "Base grounded" now reads "Ground for Base, so that it keeps its place".

## What changes in the code

- Both checkers, the schema and the shared cases have the new keys. Old keys work as before.
- The panel reads a drawing's dimensions and sheets only for a check that asks.
- The manifest names `drawing.dimension.inspect` and `drawing.scene` in place of `sheet.flat_pattern` and `sketch.cancel`, which nothing in the release runs.

## Not tested

Nothing was built or run. LANE-NOTES.md lists the commands that would prove it.
