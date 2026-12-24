# Names in the lessons that the app doesn't have

## Findings, the surest first

All were worked out by reading. No lesson was changed.

**Sure**

1. Lesson 61, `passage-1` and `passage-2`, line 3: "Set Direction to Y, and Y to -10." The CYLINDER box has no Direction field. It has Face, Reference 1, Reference 2, Size, Diameter or Radius, Height, Placement, X, Y, Z, Operation, Target Bodies and some fields for the new body, but no direction or axis. The hint "check Direction, Y and Operation" names it, too. The demo makes a cylinder along Y; with this box that needs a face picked first, so the step needs another way, not only another word.
2. Lesson 25, `move`, `copy` and `rotate`, last line: "Click OK." The MOVE box ends with **Done**, with Apply beside it.
3. Lesson 41, `row`, hint 2: "Click the first button beside Alignment". The RECTANGULAR PATTERN box shows Alignment only when Object Type is Features. This step uses Components.

**Worth a look**

4. Lesson 36, `far-side`, hint: "Leave Bend Radius at the 2 mm of your rule." The field is under Advanced, which starts closed, and this step doesn't open it.
5. Lesson 33, `snap`: "Catch Direction to -Y". The app writes it with a longer minus sign, "−Y". The meaning is clear.

Read and found right: the box rows, fields, buttons, menus and numbers of the pictures, and the places the hints give ("next to", "in the group", "above the word"). "Click OK" in the hint of lesson 60 `round` is right: there an old feature is edited.

## What is there

- `content/app-names.json`: 15 tabs, 67 dialogs, 410 commands, 9 windows, from the public source at `v0.70.0`. Every command in the lessons' demos has an entry, an entry under another id (`same_as`), or a line in `no_button` that says how it is done by hand.
- `tools/lib/app-names.mjs`: reads the sentences and compares the names, in the steps and in the pictures.
- `tools/app-names.mjs`: the command. `--sure` ends with an error if there is a sure finding. `doc` writes the reference. `source DIR` compares the list with a newer source.
- `test/app-names.test.mjs`: 18 tests, most with small made-up lessons.
- `docs/ui-reference.md`: written by the tool.

## What was run

- `node tools/app-names.mjs doc`, to write the reference: "15 tabs, 67 dialogs, SolidCraft 0.70.0".
- Small throwaway scripts that made the JSON, looked up demo commands in it, looked for its labels in the source, and compared the closing buttons.

## Unproven

- The lesson check has never run, by the rule for this lane. It may report too much or miss something, and the first run will need some tuning. By reading, it reports findings 1 to 3.
- The tests have never run. `npm run validate` and `npm run split` haven't either.
- The dialogs were read from source, not seen in the running app. Some file names under `from` were corrected after the lookup, and the lookup wasn't repeated. `source DIR` on a checkout of `v0.70.0` proves them.
- The Render tab is left out; no lesson uses it.

## First steps for whoever runs it

1. `node --test test/app-names.test.mjs`
2. `node tools/app-names.mjs 61 25 41`, which should show findings 1 to 3
3. `node tools/app-names.mjs`

## For the owner to decide

- Add these lines to `scripts` in `package.json`: `"names": "node tools/app-names.mjs"` and `"names:doc": "node tools/app-names.mjs doc"`.
- Add `npm run names -- --sure` to `ci` after lessons 25 and 61 are corrected. Before that it would fail. (The tool calls finding 3 "likely", because it depends on an earlier choice.)
- The old reference had remarks from the running app, such as "greyed until a 3D sketch is open". The written one has only names. The old text is in the history.
