# Names in the lessons that the app doesn't have

## Findings, the surest first

All were worked out by reading. No lesson was changed.

**Sure**

1. Lesson 61, `passage-1` and `passage-2`, line 3: "Set Direction to Y, and Y to -10." The CYLINDER box has no Direction field. It has Face, Reference 1, Reference 2, Size, Diameter or Radius, Height, Placement, X, Y, Z, Operation, Target Bodies and some fields for the new body, but no direction or axis. The hint "check Direction, Y and Operation" names it, too. The demo makes a cylinder along Y; with this box that needs a face picked first, so the step needs another way, not only another word.
2. Lesson 25, `move`, `copy` and `rotate`, last line: "Click OK." The MOVE box ends with **Done**, with Apply beside it.
3. Lesson 41, `row`, hint 2: "Click the first button beside Alignment". The RECTANGULAR PATTERN box shows Alignment only when Object Type is Features. This step uses Components.

**Worth a look**

4. Lesson 36, `far-side`, hint: "Leave Bend Radius at the 2 mm of your rule." The field is under Advanced, which starts closed, and this step doesn't open it.
5. Lesson 33, `snap`: "Catch Direction to -Y". The app writes it with a longer minus sign, "−Y". The meaning is clear, and the tool treats both signs as the same, so it doesn't list this one.
6. Lesson 58, `narrow`, picture: the button shown is Config Table with a 1 on it, but line 1 is "Click Add column. ..." and no line names Config Table.

Read and found right: the box rows, fields, buttons, menus and numbers of the pictures, and the places the hints give ("next to", "in the group", "above the word"). "Click OK" in the hint of lesson 60 `round` is right: there an old feature is edited.

## What is there

- `content/app-names.json`: 15 tabs, 67 dialogs, 410 commands, 9 windows, from the public source at `v0.70.0`. Every command in the lessons' demos has an entry, an entry under another id (`same_as`), or a line in `no_button` that says how it is done by hand.
- `tools/lib/app-names.mjs`: reads the sentences and compares the names, in the steps and in the pictures.
- `tools/app-names.mjs`: the command. `--sure` ends with an error if there is a sure finding. `doc` writes the reference. `source DIR` compares the list with a newer source.
- `test/app-names.test.mjs`: 32 tests, most with small made-up lessons.
- `docs/ui-reference.md`: written by the tool.

## What was run

- `node tools/app-names.mjs doc`, to write the reference: "15 tabs, 67 dialogs, SolidCraft 0.70.0".
- Small throwaway scripts that made the JSON, looked up demo commands in it, looked for its labels in the source, and compared the closing buttons.

## What a second reading changed

The first version was read again line by line, next to the sentences of all lessons. Nothing was run. These faults were found and fixed:

- "Set Girth to Large": a field nobody knows was read together with its value, and so was an unknown value with the field after it. "Distance 3 to 5" was taken for Distance.
- The same unknown name was listed twice, once as sure and once as worth a look.
- A touchpad's or a view control's own hint put the open tab and dialog back to where the step began. Later steps then got wrong findings.
- One button on a wrong tab was listed again in every step after it.
- Lower-case words of the demo's commands ("direction", "girth") counted as names of the lesson, so unknown fields with such a name were passed over.
- Not looked at before: the closing button in hints, hints that give the whole way ("On the Model tab, open Create and ..."), "Type 10 for Distance", "Change Distance to 12", "For Position, ...", "Check that ...", "Create is the word with a small arrow on the ... tab", a second tab in one sentence, "under Faces" in a menu, `short` and `slow`, the arrow beside a button in a picture, a picture's tab, and the number on a picture's button.
- Said now instead of passed over: a set field where no box is known, a picture's rows for a command without a box in the list, an unknown lesson number on the command line.
- `source DIR` never compared the 410 command names and never looked for new buttons. It does both now. It leaves out the four Configure groups, whose list is written once and shared, and it doesn't look for new dialog fields.

## Unproven

- The lesson check has never run, by the rule for this lane. It may report too much or miss something, and the first run will need some tuning. By reading, it reports findings 1 to 4 and 6.
- The tests have never run. `npm run validate` and `npm run split` haven't either.
- The dialogs were read from source, not seen in the running app. Some file names under `from` were corrected after the lookup, and the lookup wasn't repeated. `source DIR` on a checkout of `v0.70.0` proves them.
- Findings in hints are at most "likely", because the tool guesses which box a hint is about. Expect most false ones there and in the narration.
- Fields of windows (Parameters, Configurations, the drawing tools) are only compared with a list of words, not with what shows when.
- `source DIR` reads the ribbon's list with a pattern checked by eye against `v0.70.0`. If that list changes its form, the tool says so.
- The Render tab is left out; no lesson uses it.

## First steps for whoever runs it

1. `node --test test/app-names.test.mjs`
2. `node tools/app-names.mjs 61 25 41`, which should show findings 1 to 3
3. `node tools/app-names.mjs`

## For the owner to decide

- Add these lines to `scripts` in `package.json`: `"names": "node tools/app-names.mjs"` and `"names:doc": "node tools/app-names.mjs doc"`.
- Add `npm run names -- --sure` to `ci` after lessons 25 and 61 are corrected. Before that it would fail. (The tool calls finding 3 "likely", because it depends on an earlier choice.)
- The old reference had remarks from the running app, such as "greyed until a 3D sketch is open". The written one has only names. The old text is in the history.
