# Checks that see which part, where, and what a drawing shows

Written, not run: no build, no test, no linter. Everything below comes from reading.

## What is written

| Key | Kind | Says |
|---|---|---|
| `joints[].parts`, `first` | assembly | which two parts a joint holds, in either order; which was picked first |
| `joints[].axis`, `at`, `tolerance` | assembly | the line it turns about, or the point it sits at, in mm (0.1 unless told) |
| `joints[].say`, `components.*.say` | assembly | the lesson's own sentence for it |
| `links[]` | assembly | which joints are linked, and by what ratio |
| `balloons_on`, `balloon_rows` | drawing | balloons by part, or by row of the parts list |
| `dimensions_in`, `sizes` | drawing | how many different sizes a view shows; which sizes the drawing shows |
| `sections`, `details` | drawing | which view was cut or enlarged, across or up and down, and where |
| `units` | parameters | mm or deg |

- Both checkers, the schema, 98 new shared cases in `test/check-cases.json`, and `test/sheet-marks.json` for reading a sheet.
- One old message changed: "Base grounded" is now "Ground for Base, so that it keeps its place". No key was renamed.
- One and the same joint has to have everything asked of it. Each of `sizes` needs a dimension of its own.
- What can't be read is neither right nor wrong (`ok: null`): a cutting line that isn't drawn, a parts list that can't be made, a dimension that wasn't read, a section or detail view that the sheet doesn't draw. The panel then asks the learner.
- A parts list is matched to the bill of materials only when both have the same row numbers. With other numbers, `balloons_on` can't tell.
- A link between joints that SolidCraft reports with an error doesn't count as a link.
- `place` counts in parts of the view, 0 to 1 from its left and its bottom, so the scale of the sheet doesn't matter.

## Reply fields we rely on

SolidCraft tag v0.70.0, https://github.com/tangency-labs/solidcraft. We saw the same fields in v0.68.0, v0.69.2 and v0.71.0 by searching their sources.

| Command | Fields | Where |
|---|---|---|
| `joint.list` | `joints[]`: `a`, `b`, `a_inside`, `b_inside`, `type`, `name`, `values`, `suppressed`, `frame_a`, `frame_b` (`origin`, `z`, in the world, null when lost) | `crates/engine/src/schema/joints.rs:1541`, `:1532` |
| `joint.list` | `links[]`: `a`, `b`, `ratio`, `error` | `crates/engine/src/schema/joints.rs:1492`, `:1619` |
| `component.list` | `components[]`: `id`, `name`, `children[]`: `id`, `component`, `grounded` | `crates/engine/src/schema/component.rs:820` |
| `parameters.list` | `name`, `unit` ("mm", "deg", "" for none), `value` | `crates/engine/src/schema/parameters.rs:751` |
| `drawing.inspect` | `sheets[].id`, `views[]`: `id`, `kind`, `label`, `parent`, `dimensions`, `balloons` | `crates/engine/src/cmd/drawing.rs:553`, labels `:457` |
| `drawing.inspect` | `parts_lists[].ballooned[]`: `item` (text), `balloons` | `crates/engine/src/cmd/drawing.rs:672` |
| `assembly.bom` | `rows[]`: `item` (number), `definition` (names, "; " between them) | `crates/engine/src/cmd/bom.rs:430` |
| `drawing.dimension.inspect` | `status`, `value`, `text`, `measured_text`, `members`, `layout.dimension_lines` | `crates/engine/src/schema/drawing_dimension.rs:1023`, `:1009` |
| `drawing.scene` | `scene.groups[]`: `object` (a number), `kind`, `items[0]`: `kind`, `closed`, `path` | `crates/geom/src/paper.rs:113`; the cutting line and the detail's outline come first, under the new view's id: `crates/engine/src/drawing_scene.rs:3120`, `:2702`, `:3096` |
| `drawing.scene` | `views[]`: `view` (text id), `status` ("drawn", "placeholder", "failed") | `crates/engine/src/schema/drawing_scene.rs`, `SheetSceneView`; names in `crates/engine/src/drawing_scene.rs:181` |
| `drawing.scene` | `objects[]`: `object` (text id), `kind`, `boundary_mm` | `crates/engine/src/drawing_scene.rs:3432`; ids `crates/geom/src/ids.rs:18` |

## Every assembly, drawing and parameter line of tools/cases/known.mjs

All 34 lines. The last column is the whole new `check` of the step.

| Lesson | Step | Line in known.mjs | Cured, by reading | `check` |
|---|---|---|---|---|
| 14 components-joints | joint | at a corner of the base | cured | `{"all": [{"kind": "assembly", "joints": [{"type": "revolute", "parts": ["Body1", "Body2"], "first": "Body1", "axis": {"along": "Z", "through": [0, 0, null]}, "say": "The arm doesn't turn about the middle of the base yet. Undo the joint and make it again: the base, then the arm, then the middle of the base."}]}, {"kind": "bodies", "count": {"equals": 2}}]}` |
| 14 components-joints | joint | the arm picked first | cured | the same |
| 34 gears | small-pivot | around the other shaft | cured | `{"all": [{"kind": "assembly", "joints": [{"name": "Large pivot", "type": "revolute", "parts": ["Spur Gear M1 Z40", "Body1"], "axis": {"along": "Z", "through": [30, 0, null]}}, {"name": "Small pivot", "type": "revolute", "parts": ["Spur Gear M1 Z20", "Body1"], "axis": {"along": "Z", "through": [0, 0, null]}, "say": "This joint sits on the other shaft. Undo it and set Position to the rim of the small gear's own hole."}]}, {"kind": "bodies", "count": {"equals": 3}, "boxes": [{"min": [-15, -15, -3], "max": [45, 15, 4]}, {"min": [9.003444015700914, -20.996555984299086, 0], "max": [50.996555984299086, 20.996555984299086, 4]}, {"min": [-10.994513431238227, -10.994513431238227, 0], "max": [10.994513431238227, 10.994513431238227, 4]}], "tolerance": 0.05}]}` |
| 37 fasteners | screw | from below | cured: the seat joint sits at the foot of the plates then, at height 0 | `{"all": [{"kind": "assembly", "components": {"Screw": {}}, "joints": [{"type": "rigid", "name": "Screw seat", "at": [0, 0, 6], "say": "The screw came in from below. Undo it and click the rim of the hole on top."}]}, {"kind": "feature", "type": "RevolveFeature", "count": {"equals": 1}, "healthy": true}, {"kind": "bodies", "count": {"equals": 3}, "volume_mm3": {"value": 3766.77309195682, "tolerance": 0.05}, "boxes": [{"max": [15, 10, 3.0000000000000004], "min": [-15, -10, -4.440892098500626e-16]}, {"max": [15, 10, 6.000000000000001], "min": [-15, -10, 2.9999999999999987]}, {"max": [3.49999999999998, 3.499999999999986, 10.000000000000002], "min": [-3.5000000000000258, -3.5000000000000178, -4.0000000000000036]}], "tolerance": 0.15}]}` |
| 44 first-drawing | section | beside the hole | cured | `{"kind": "drawing", "views": {"section": {"equals": 1}}, "sections": [{"of": "Above Front", "line": "level", "place": {"up": {"min": 0.36, "max": 0.64}}, "say": "The cut has to run from left to right through the hole, in the view from above. Undo it and try again."}]}` |
| 44 first-drawing | section | up and down, not across | cured | the same |
| 44 first-drawing | section | through the lower left view | cured | the same |
| 44 first-drawing | length | the width | cured | `{"kind": "drawing", "views": {"section": {"equals": 1}}, "dimensions": {"min": 1}, "sizes": [{"value": 60}]}` |
| 44 first-drawing | length | the thickness | cured | the same |
| 44 first-drawing | width | the length again | cured | `{"kind": "drawing", "views": {"section": {"equals": 1}}, "dimensions": {"min": 2}, "sizes": [{"value": 60}, {"value": 40}]}` |
| 44 first-drawing | dimensions | the radius | cured | `{"kind": "drawing", "views": {"section": {"equals": 1}}, "dimensions": {"min": 3}, "sizes": [{"value": 60}, {"value": 40}, {"value": 12, "say": "The hole is 12 mm across. Set the dimension to show the diameter."}]}` |
| 44 first-drawing | dimensions | the width again | cured | the same |
| 44 first-drawing | thickness | the length of that view | cured | `{"kind": "drawing", "views": {"section": {"equals": 1}}, "dimensions": {"min": 4}, "sizes": [{"value": 60}, {"value": 40}, {"value": 12}, {"value": 6}]}` |
| 48 assembly-drawing | balloon-base | the block, not the base | cured | `{"kind": "drawing", "balloons": {"equals": 1}, "parts_list_rows": {"equals": 2}, "balloons_on": {"Body1": {"equals": 1}}}` |
| 48 assembly-drawing | balloons | the base once more | cured | `{"kind": "drawing", "balloons": {"equals": 2}, "parts_list_rows": {"equals": 2}, "balloons_on": {"Body1": {"equals": 1}, "Body2": {"equals": 1}}}` |
| 49 detail-break-views | detail | the middle of the bar, where nothing is | cured | `{"kind": "drawing", "views": {"detail": {"equals": 1}}, "details": [{"of": "Above Front", "place": {"right": {"min": 0.03, "max": 0.07}, "up": {"min": 0.3, "max": 0.7}}, "larger": 3, "say": "The small view has to show the hole, larger than before. Undo it and draw the circle around the hole in the view from above."}]}` |
| 49 detail-break-views | detail | the thin view | cured | the same |
| 49 detail-break-views | detail | as big as before | cured if the sheet drew its views no larger than 1:1; it picks that scale itself | the same |
| 50 capstone-bracket | length | the height | cured | `{"kind": "drawing", "dimensions": {"min": 1}, "sizes": [{"value": 40, "way": "across"}]}` |
| 50 capstone-bracket | length | the width of the leg | cured | the same |
| 50 capstone-bracket | height | the length again | cured | `{"kind": "drawing", "dimensions": {"min": 2}, "sizes": [{"value": 40, "way": "across"}, {"value": 40, "way": "up"}]}` |
| 50 capstone-bracket | dimensions | the length again | cured | `{"kind": "drawing", "dimensions": {"min": 3}, "sizes": [{"value": 40, "way": "across"}, {"value": 40, "way": "up"}, {"value": 30}]}` |
| 51 capstone-hinge | joint | the pin instead of the upper half | cured | `{"all": [{"kind": "assembly", "joints": [{"type": "revolute", "parts": ["Body1", "Body2"], "axis": {"along": "Z", "through": [0, 0, null]}, "say": "The joint has to hold the two halves and turn about the pin. Undo it and make it again."}]}, {"kind": "interference", "count": {"equals": 0}}, {"kind": "bodies", "count": {"equals": 3}}]}` |
| 51 capstone-hinge | joint | a straight edge of the plate instead of the round one | cured | the same |
| 51 capstone-hinge | balloon-1 | the upper half | cured | `{"kind": "drawing", "balloons": {"equals": 1}, "parts_list_rows": {"equals": 3}, "balloons_on": {"Body1": {"equals": 1}}}` |
| 51 capstone-hinge | balloon-2 | the lower half a second time | cured | `{"kind": "drawing", "balloons": {"equals": 2}, "parts_list_rows": {"equals": 3}, "balloons_on": {"Body1": {"equals": 1}, "Body2": {"equals": 1}}}` |
| 51 capstone-hinge | balloons | the upper half once more | cured | `{"kind": "drawing", "balloons": {"equals": 3}, "parts_list_rows": {"equals": 3}, "balloons_on": {"Body1": {"equals": 1}, "Body2": {"equals": 1}, "Body3": {"equals": 1}}}` |
| 58 capstone-phone-stand | sizes | the unit left at mm | cured | `{"kind": "parameters", "values": {"width": 60, "angle": 60}, "units": {"angle": "deg"}}` |
| 59 capstone-stepped-shaft | section | through the thin part, above the slot | cured | `{"kind": "drawing", "views": {"section": {"equals": 1}}, "sections": [{"of": "Front", "line": "level", "place": {"up": {"min": 0.1, "max": 0.4}}, "say": "The cut has to run across the shaft, through the slot, in the front view. Undo it and try again."}]}` |
| 59 capstone-stepped-shaft | section | along the shaft instead of across | cured | the same |
| 59 capstone-stepped-shaft | section | in the view from above | cured | the same |
| 59 capstone-stepped-shaft | dimensions | the height twice | cured | `{"kind": "drawing", "dimensions": {"min": 2}, "sizes": [{"value": 50, "way": "up"}, {"value": 16, "way": "across"}]}` |
| 59 capstone-stepped-shaft | section-size | in the front view again | cured | `{"kind": "drawing", "dimensions": {"min": 3}, "dimensions_in": {"Section of Front": {"min": 1}}}` |
| 67 capstone-spool-holder | pivot | a straight edge of the plate instead of the round one | cured | `{"all": [{"kind": "assembly", "joints": [{"type": "revolute", "parts": ["Body1", "Body2"], "axis": {"along": "Z", "through": [0, 0, null]}, "say": "The hub has to turn about its own middle. Undo the joint and click a round edge for it."}]}, {"kind": "bodies", "count": {"equals": 2}}]}` |

The lines in `known.mjs` stay until the lessons take these checks. `tools/break-lessons.mjs` then says which can go.

## Steps without such a line that gain by it

The two steps that link the gears have no check today, so Next passes them with nothing done.

| Lesson | Step | `check` |
|---|---|---|
| 34 gears | gear-link | `{"kind": "assembly", "links": [{"joints": ["Small pivot", "Large pivot"], "ratio": -0.5, "say": "The gears are linked, but not by their sizes. Undo the link and make it again with 10 and 20."}]}` |
| 56 capstone-gear-pair | link | `{"kind": "assembly", "links": [{"joints": ["Small pivot", "Large pivot"], "ratio": -0.5, "say": "The gears are linked, but not by their sizes. Undo the link and make it again with 10 and 20."}]}` |
| 34 gears | large-pivot | `{"all": [{"kind": "assembly", "joints": [{"name": "Large pivot", "type": "revolute", "parts": ["Spur Gear M1 Z40", "Body1"], "axis": {"along": "Z", "through": [30, 0, null]}}]}, {"kind": "bodies", "count": {"equals": 2}, "boxes": [{"min": [-15, -15, -3], "max": [45, 15, 4]}, {"min": [9.003444015700914, -20.996555984299086, 0], "max": [50.996555984299086, 20.996555984299086, 4]}], "tolerance": 0.05}]}` |
| 56 capstone-gear-pair | small-pivot | `{"all": [{"kind": "assembly", "joints": [{"name": "Large pivot", "type": "revolute", "parts": ["Spur Gear M1 Z40", "Body1"], "axis": {"along": "Z", "through": [30, 0, null]}}, {"name": "Small pivot", "type": "revolute", "parts": ["Spur Gear M1 Z20", "Body1"], "axis": {"along": "Z", "through": [0, 0, null]}}]}, {"kind": "bodies", "count": {"equals": 3}, "boxes": [{"min": [-15, -25, -3], "max": [55, 25, 5]}, {"min": [9.003444015700914, -20.996555984299086, 1], "max": [50.996555984299086, 20.996555984299086, 5]}, {"min": [-10.994513431238227, -10.994513431238227, 1], "max": [10.994513431238227, 10.994513431238227, 5]}], "tolerance": 0.9}]}` |
| 41 assembly-patterns | joint | `{"all": [{"kind": "assembly", "joints": [{"type": "rigid", "parts": ["Body1", "Body2"]}]}, {"kind": "bodies", "count": {"equals": 2}, "boxes": [{"min": [-10, -20, -3], "max": [70, 20, 0]}, {"min": [0, 6, 0], "max": [8, 14, 6]}], "tolerance": 0.5, "size_say": "The small block has moved. Click the Undo arrow at the top, then use As-Built, which leaves both parts where they are."}]}` |
| 61 capstone-pipe-clamp | joint | `{"all": [{"kind": "assembly", "joints": [{"type": "rigid", "parts": ["Body1", "Body2"]}]}, {"kind": "bodies", "count": {"equals": 2}}]}` |

## Unproven, and what would prove it

| What | Command |
|---|---|
| The JavaScript checker, the shared cases, the sheet reading, the schema | `node --test test/` |
| The Rust checker and reader: never compiled | `cargo test` in `plugin/learn-src` |
| The schema on every lesson, and the manifest | `node tools/validate.mjs`, `node tools/build-plugin.mjs` |
| No sentence of a lesson in our sources | `node tools/check-split.mjs` |
| Each row of the tables, against SolidCraft | put the check in the lesson, then `node tools/replay-lessons.mjs <lesson>` and `node tools/break-lessons.mjs <lesson>` |
| Time and fuel of `drawing.scene` in the panel | the plugin in SolidCraft, lesson 44, step section, then Next |

- `replay-lessons.mjs` prints "needs a window" for `ok: null`. Seen on one of these steps, it means the drawing could not be read.
- Lesson 37 relies on the joint a screw gets, `Screw seat`, whose place is the rim of the hole (`crates/engine/src/cmd/parts.rs:2861` on).
- We take from the source, but have not seen in a reply: that a 60° dimension writes the degree sign in `measured_text`, and that a diameter gives the diameter as its `value`.

- A second reading looked up every call and reply field at its definition, in our code and in the v0.70.0 sources. It found nothing that would stop the build, but nothing was built.
- `balloons_on` takes the parts list to be one of the whole design. `drawing.inspect` doesn't say which component a list is of, so a list of one subassembly with the same row numbers would be misread. No lesson makes one.
- A joint whose two places are both lost counts as wrong, not as unreadable: it no longer has a place on either part.

## Merging with the branch for shapes

`wip/learn-check-keys-shape` also adds `units` to `parameters`. Our messages now read as they do there, so the cases of both pass with either code. Keep one copy of it in `checks.mjs`, in `checks.rs` and in the schema: two copies would tell a miss twice. Keep the schema from here, which takes only mm and deg; our schema test refuses "degrees", and theirs takes any text.

## For the owner to decide

1. **Two commands left the manifest.** A host takes 128 names and we had 128. `drawing.dimension.inspect` and `drawing.scene` took the places of `sheet.flat_pattern` and `sketch.cancel`, which no lesson and no code of the panel runs. To undo it, swap them back; `sizes`, `dimensions_in`, `sections` and `details` then stop the run in the panel.
2. **Who puts the checks into the lessons.** The sentences in `say` are suggestions.
