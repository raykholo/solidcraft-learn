# Notes: will the lessons still work in the next SolidCraft?

## What is there

- `tools/new-version.mjs`: compare two versions, `--describe` to save one, `--used` to write `content/commands-used.json`.
- `tools/lib/command-diff.mjs`: what we use, the reader for command descriptions, the comparisons, the notes scan, the report.
- `content/commands-used.json`: made from the 88 lessons; 150 commands, 15 of them only named by a button or a tick.
- `test/new-version.test.mjs`: 47 tests with made-up versions. `docs/new-version.md`: release day, limits, a proposed workflow.

## What was run

- `node tools/new-version.mjs --used`: wrote the file. So both modules load, and reading the lessons works.
- Nothing else: no tests, no `npm run ci`, no `solidcraft-cli`, as the rule for this lane asks. The tests were followed by hand.

- After the second reading the file was written again with the same command. It changed in the places of our own build's reads,
  and in the arc button that some pictures open a menu from.

## What the second reading changed

No name, import or call was wrong. These were passed over in silence, or told of the wrong lessons, and are fixed:

- **Commands**: one in neither version; a value the old schema had no name for; a call the old schema refused already; a
  command that has a schema only in the new version; a default said in words or with a unit; several forms of one call; an edit
  where the old version said nothing.
- **Wrong blame**: what only our own build's plugin calls put every lesson at risk. So did a permission for a command only
  our replay uses. Both no longer do.
- **Replies**: yes and no, counts, an error that is new in the same design, new fields inside lists, the camera, and whether
  a drawing is open.
- **Saved versions** keep their small designs, so a design changed later isn't compared with the old one.
- **What to play**: the plugin's test cases need the plugin built first, and the line now says so.

## Unproven

- All unit tests, `npm run ci` with the new file in `content/`, and the whole comparison, by descriptions and by small designs.
- That `solidcraft-cli` builds the 12 small designs in `DESIGNS`. Their commands are written as lessons write them, with other
  sizes. One that isn't built is listed under "Not compared".
- That every field in `FIELDS` shows up in those designs. The report lists the ones that don't.
- That Ajv reads every real command schema. One it can't read is listed under "Not compared".
- The form of the command list (`commands --schemas`) was read in SolidCraft's published source at v0.71.0, not from a run.
- The proposed workflow, and the two lines that build and check the plugin.
- How often a default said in other words, which now counts as possible, comes up in a real release.
- That the made-up id we send for a drawing's view has a form the schema takes. If not, the report names the command.

## Can't be known from solidcraft-cli

- Whether a command counts as a read or an edit, and its permission group: the command list has neither. Groups come from
  SolidCraft's `docs/plugin-runtime.md`. For read or edit, `npm run plugin:test` has to tell.

## 0.70.0 to 0.71.0, a first look

`.solidcraft-version` says 0.70.0, and 0.71.0 is out. We compared the parameters in the Python bindings both releases publish,
with a throwaway script. Every command we use that 0.70.0 has is still in 0.71.0, and no parameter or listed choice we use is
gone: the changes only add. That does not cover defaults, values in replies, buttons or shapes.

## For the owner to decide

- Whether to switch on the proposed workflow. It downloads two archives of about 175 MB, once per new release.
- Whether a renamed or moved button named in a lesson's text should fail the run (exit code 1). It does now.
