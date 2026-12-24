**For learners:** nothing changes yet. No lesson is edited here.

**For people who write lessons:** a new tool finds steps that ask for something the app doesn't have.

- `node tools/app-names.mjs` reads all lessons and prints one line per finding: the lesson, the step, the words, and what the app has instead.
- It looks for fields a dialog lacks, choices a field doesn't offer, fields that don't show yet, buttons on another tab or only in a menu, and the wrong closing button (OK or Done). It reads the hints, too. It checks the same names in the pictures, and that a picture's numbers point at the right line.
- Findings are sorted: sure, likely, worth a look.
- `content/app-names.json` holds the names in SolidCraft 0.70.0, with the source file for each dialog.
- `docs/ui-reference.md` is now written from that list. It was at 0.68.0.
- After a SolidCraft release, `node tools/app-names.mjs source DIR` lists the names that are no longer in the new source, and the buttons that are new there.

**Not run yet:** the lesson check and its tests. The findings known so far come from reading and are in `LANE-NOTES.md`.
