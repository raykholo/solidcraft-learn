## What changes for a user

The Lessons tab is no longer only a list of 88 titles.

- **Find**: type what you want to do, such as "round an edge", "screw" or "sheet metal". Up to eight rows come back, lessons first, then single steps ("Fillet: lesson 6, step 1"). Everyday words work, and so does one typing mistake in a longer word.
- **Topic**: choose one of eleven to see only its lessons.
- **Pick a step** and the ones before it are built for you first, on a new design. The page says so. If the open design has work in it, the page asks for File > New Design first and remembers the step.
- **Recommended next** at the top is the first lesson you haven't done whose groundwork you have.

Both builds have it: the released app's panel and our own.

## For whoever changes a lesson

`content/index.json` is written from the lessons. Run `npm run index` after changing one; `npm run ci` fails while the file is out of date. If lessons changed since this branch began, run it once when merging. A command that no lesson used before needs a line with its name and everyday words in `tools/index-lessons.mjs`. The expected rows in `test/search-cases.json` may need a look then, too.

The chat tutor has the same search: `node tools/tutor.mjs search round an edge`.

## Not proven yet

Nothing was compiled and no test was run. See `LANE-NOTES.md`.
