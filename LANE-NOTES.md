# Which step pictures are out of date

## What is here

- `tools/lib/pictures-due.mjs`: the fingerprint, the index, the work from git, the split for several windows, and
  the reading of PNG and WebP files.
- `tools/pictures-due.mjs`: the command. Its header lists the options.
- `tools/picture-sheet.mjs`: the contact sheet, one HTML page with the images inside.
- `plugin/learn/pictures/steps/index.json`: still **empty**. `node tools/pictures-due.mjs --mark --from-git` fills it.
- `test/pictures-due.test.mjs`: the tests, with a small made-up course.

**We have run nothing of this**: not the commands, not the tests, not `npm run ci`. It was only read through, twice. The
list below was worked out apart from the new code, by comparing the lessons and images of the five commits with a
throwaway script and by reading the changes it found.

`learn-029` took in the first version of these tools (51c249d) and is merged here, up to 14a710f. **All 117 pictures and both
copies of the list below have been replaced there since**, going by the history of the image files. The list is kept as a check of `--since`.

The second reading changed these things:

- A line of `do` was deleted and the next one got its number: that wasn't noticed. It is now.
- The very first commit made the work from git stop. (`learn-029` had found that, too.)
- Commits from before the tool counted as drawn by the newest drawing code. They count as version 1.
- A broken or half-written image stopped the tool. Now it is due.
- An image of another size than the marked one is due.
- A picture taken without one of its rings kept its old entry and looked right. It leaves the index.
- A step whose `of` names no step was handed to the drawing script, which skips it in silence. It is only reported now.
- One more ring also said "drawing code changed". It says "rings changed".
- `--app=0.71.0` without `--mark` was ignored in silence. It is refused.
- The sheet gives the commands for both themes, and one that marks the others on show as right.

Commands to run first, in this order:

1. `npm run ci`
2. `node tools/pictures-due.mjs --since 671a375` lists what is due now. It ends with exit code 1 when something is. In a
   checkout of 671a375 with these tools, `--since 9e492bb` should give the 75, the 42 and the 2 copies below.
3. `node tools/picture-sheet.mjs --due --since 671a375 --unsure` writes the sheet for them.
4. `node tools/pictures-due.mjs --mark --from-git`, then commit `index.json`.

## What a fingerprint takes in

- The setup and all demos before the picture, and its own demo as far as `when`, `then` and `box` go.
- The button, the rings, the frame, and the numbers as they are really drawn. Defaults written out count as the same.
- Versions of the drawing code, one for each thing it draws (`DRAWING`), so a change to boxes makes only pictures with boxes due.
- A short mark for each line of `do`, only where numbers are drawn. A reworded line is no reason. A line that moved is.

Left out on purpose in pictures of the design: how near the camera was and how far it was slid, and turns before the
last standard view. The script fits the design into the picture itself, so they don't show. This is read from
`step-pictures.mjs`, not proven with an app. It takes 17 steps of lesson 83 off the list.

What it can't see:

- a line that moved **and** got new words, unless a line that was elsewhere before has its number now;
- an image replaced without `--mark` by another one of the same size;
- in git mode, a picture taken again that came out the same to the last byte (it counts as not taken again).

One change of the drawing code came after 671a375: with a window open, the sheet to click is lit (80b466f). `DRAWING` isn't
raised for it, since of the 104 pictures with that in them only two are older: `construction-planes/angle`, dark and light.
Take these two again.

## The list for 9e492bb..learn-029 (671a375)

75 pictures are due: 50 dark, 25 light, in 51 steps. "Both" means dark and light. No image is missing and none is unused.
Each picture is compared with the lessons of the commit it came with.

**13 parameters**

- `extrude`: rings changed, a number names another line (both)

**26 ribs-and-webs**

- `outline-foot`: light: rings changed
- `rib-sketch`: dark: demo changed, rings changed
- `web-sketch`: dark: demo changed, rings changed

**31 direct-edits**

- `hole`: demo changed, rings changed (both)

**58 capstone-phone-stand**

- `finish-ledge`: demo changed (both)
- `ledge`: demo changed (both)
- `cable`: demo changed (both)
- `columns`: demo changed (both)
- `narrow`: demo changed, rings changed (both)
- `wide`: demo changed, rings changed (both)
- `return`: demo changed (both)

**59 capstone-stepped-shaft**

- `thin-half`: rings changed (both)
- `profile`: rings changed (both)
- `section-size`: rings changed (both)

**70 capstone-planter**

- `finish`: dark: demo changed
- `shell`: dark: demo changed
- `look-in`: dark: demo changed
- `drain`: dark: demo changed

**71 capstone-bookend**

- `brace`: rings changed (both)
- `round`: demo changed, rings changed, a number names another line (both)

**72 capstone-desk-tray**

- `block`: rings changed (both)
- `divider-first`: rings changed (both)
- `divider-outlines`: demo changed, rings changed (both)
- `divider-finish`: demo changed (both)
- `dividers`: demo changed, rings changed (both)
- `notch-outline`: demo changed (both)
- `notch-finish`: demo changed (both)
- `inside-rounds`: demo changed, rings changed (both)

**80 capstone-curtain-bracket**

- `finish-arm`: dark: demo changed
- `arm`: dark: demo changed
- `cradle-right`: dark: demo changed
- `cradle-outline`: dark: demo changed
- `finish-cradle`: dark: demo changed
- `cradle`: dark: demo changed

**81 capstone-plant-label**

- `panel-sheet`: dark: demo changed
- `panel`: dark: demo changed
- `recess`: dark: demo changed
- `tie-sheet`: dark: demo changed
- `tie-circle`: dark: demo changed
- `tie-size`: dark: demo changed
- `tie-cut`: dark: demo changed

**82 capstone-bottle-cap**

- `back-home`: dark: demo changed
- `ridge-start`: dark: demo changed
- `ridge-section`: dark: demo changed
- `ridge-finish`: dark: demo changed
- `ridge`: dark: demo changed
- `see-ridge`: dark: demo changed
- `grips`: dark: demo changed, rings changed; light: rings changed
- `top-round`: dark: demo changed

**83 capstone-headphone-hanger**

- `see-hook`: demo changed (both)

### Two copies to make again

`capstone-curtain-bracket/cradle-zoom.touchpad.png` and its light twin aren't the picture the lesson names now
(`touchpad-zoom-out`). `node tools/drawn-pictures.mjs` copies them; it needs no SolidCraft.

### 42 more to look at

These came in the same commit as a change to what they show, so git can't say which was first. Two were opened, and
both are wrong:

- `capstone-plant-label/recess.light.png` shows the old label, 30 mm wide; the lesson now says 40.
- `capstone-bottle-cap/ridge-section.light.png` looks at the cap from the side; the learner sees it from above.

- 14 components-joints: `base` (dark and light, 671a375), `arm` (dark and light, 671a375)
- 26 ribs-and-webs: `rib-sketch` (light, d41db85), `web-sketch` (light, d41db85)
- 58 capstone-phone-stand: `bottom-size` (dark and light, ab610ef), `slope` (dark and light, ab610ef)
- 59 capstone-stepped-shaft: `keyway-sketch` (dark and light, 671a375)
- 70 capstone-planter: `finish` (light, d41db85), `shell` (light, d41db85), `look-in` (light, d41db85), `drain` (light, d41db85)
- 72 capstone-desk-tray: `notch-start` (dark and light, 671a375), `notch` (dark and light, 671a375)
- 80 capstone-curtain-bracket: `finish-arm` (light, d41db85), `arm` (light, d41db85), `cradle-right` (light, d41db85), `cradle-outline` (light, d41db85), `finish-cradle` (light, d41db85), `cradle` (light, d41db85)
- 81 capstone-plant-label: `blank` (dark and light, d41db85), `panel-sheet` (light, d41db85), `panel` (light, d41db85), `recess` (light, d41db85), `tie-sheet` (light, d41db85), `tie-circle` (light, d41db85), `tie-size` (light, d41db85), `tie-cut` (light, d41db85)
- 82 capstone-bottle-cap: `back-home` (light, d41db85), `ridge-start` (light, d41db85), `ridge-section` (light, d41db85), `ridge-finish` (light, d41db85), `ridge` (light, d41db85), `see-ridge` (light, d41db85), `top-round` (light, d41db85)

We suggest taking all of the ones from d41db85 again. Those from ab610ef and 671a375 are likely right, since these
commits took them again because of that change.

### As words for step-pictures.mjs

Dark:

```
node tools/step-pictures.mjs parameters/extrude ribs-and-webs/rib-sketch ribs-and-webs/web-sketch direct-edits/hole capstone-phone-stand/finish-ledge capstone-phone-stand/ledge capstone-phone-stand/cable capstone-phone-stand/columns capstone-phone-stand/narrow capstone-phone-stand/wide capstone-phone-stand/return capstone-stepped-shaft/thin-half capstone-stepped-shaft/profile capstone-stepped-shaft/section-size capstone-planter/finish capstone-planter/shell capstone-planter/look-in capstone-planter/drain capstone-bookend/brace capstone-bookend/round capstone-desk-tray/block capstone-desk-tray/divider-first capstone-desk-tray/divider-outlines capstone-desk-tray/divider-finish capstone-desk-tray/dividers capstone-desk-tray/notch-outline capstone-desk-tray/notch-finish capstone-desk-tray/inside-rounds capstone-curtain-bracket/finish-arm capstone-curtain-bracket/arm capstone-curtain-bracket/cradle-right capstone-curtain-bracket/cradle-outline capstone-curtain-bracket/finish-cradle capstone-curtain-bracket/cradle capstone-plant-label/panel-sheet capstone-plant-label/panel capstone-plant-label/recess capstone-plant-label/tie-sheet capstone-plant-label/tie-circle capstone-plant-label/tie-size capstone-plant-label/tie-cut capstone-bottle-cap/back-home capstone-bottle-cap/ridge-start capstone-bottle-cap/ridge-section capstone-bottle-cap/ridge-finish capstone-bottle-cap/ridge capstone-bottle-cap/see-ridge capstone-bottle-cap/grips capstone-bottle-cap/top-round capstone-headphone-hanger/see-hook
```

Light:

```
THEME=light node tools/step-pictures.mjs parameters/extrude ribs-and-webs/outline-foot direct-edits/hole capstone-phone-stand/finish-ledge capstone-phone-stand/ledge capstone-phone-stand/cable capstone-phone-stand/columns capstone-phone-stand/narrow capstone-phone-stand/wide capstone-phone-stand/return capstone-stepped-shaft/thin-half capstone-stepped-shaft/profile capstone-stepped-shaft/section-size capstone-bookend/brace capstone-bookend/round capstone-desk-tray/block capstone-desk-tray/divider-first capstone-desk-tray/divider-outlines capstone-desk-tray/divider-finish capstone-desk-tray/dividers capstone-desk-tray/notch-outline capstone-desk-tray/notch-finish capstone-desk-tray/inside-rounds capstone-bottle-cap/grips capstone-headphone-hanger/see-hook
```

The 42, dark, then light:

```
node tools/step-pictures.mjs components-joints/base components-joints/arm capstone-phone-stand/bottom-size capstone-phone-stand/slope capstone-stepped-shaft/keyway-sketch capstone-desk-tray/notch-start capstone-desk-tray/notch capstone-plant-label/blank
THEME=light node tools/step-pictures.mjs components-joints/base components-joints/arm ribs-and-webs/rib-sketch ribs-and-webs/web-sketch capstone-phone-stand/bottom-size capstone-phone-stand/slope capstone-stepped-shaft/keyway-sketch capstone-planter/finish capstone-planter/shell capstone-planter/look-in capstone-planter/drain capstone-desk-tray/notch-start capstone-desk-tray/notch capstone-curtain-bracket/finish-arm capstone-curtain-bracket/arm capstone-curtain-bracket/cradle-right capstone-curtain-bracket/cradle-outline capstone-curtain-bracket/finish-cradle capstone-curtain-bracket/cradle capstone-plant-label/blank capstone-plant-label/panel-sheet capstone-plant-label/panel capstone-plant-label/recess capstone-plant-label/tie-sheet capstone-plant-label/tie-circle capstone-plant-label/tie-size capstone-plant-label/tie-cut capstone-bottle-cap/back-home capstone-bottle-cap/ridge-start capstone-bottle-cap/ridge-section capstone-bottle-cap/ridge-finish capstone-bottle-cap/ridge capstone-bottle-cap/see-ridge capstone-bottle-cap/top-round
```

## Lines for other files

**tools/step-pictures.mjs**: it marks what it took, and stops a lesson after its last wanted picture.

```js
// with the imports
import { markPictures } from "./lib/pictures-due.mjs";

// after `const wanted = ...`
// As they are before the first shot: someone may edit one while this runs.
const lessons = loadLessons();
const missed = new Set();

// in design(), after `process.exitCode = 1;`
missed.add(`${lesson.id}/${step.id}`);

// instead of `for (const lesson of loadLessons()) {`
for (const lesson of lessons) {

// instead of `for (const step of lesson.steps) {`; the lines before the loop
const shown = lesson.steps.filter((x) => x.picture && !x.picture.file && wanted(lesson, x)).map((x) => lesson.steps.findIndex((y) => y.id === (x.picture.of ?? x.id)));
for (const step of lesson.steps.slice(0, Math.max(...shown) + 1)) {

// in `job: { ... }`, one more field
id: `${lesson.id}/${x.id}`,

// at the end, before the last console.log
const taken = jobs.map((job) => job.id);
if (taken.length) markPictures({ root: path.resolve(import.meta.dirname, ".."), lessons, ids: taken, missed: [...missed], theme: LIGHT ? "light" : "dark", app: process.env.APP_VERSION });
```

And in its header: "A change that makes pictures come out different raises the number of that part in DRAWING
(tools/lib/pictures-due.mjs)." `APP_VERSION` is for a SolidCraft other than the one in `.solidcraft-version`.
Several windows may finish at once: the index is written by one process at a time.

**tools/build-plugin.mjs**: `index.json` lies among the pictures and would go into the package. Leave it out:

```js
cpSync(join(source, nextPictures), join(pkg, "pictures"), { recursive: true, filter: (from) => !from.endsWith("index.json") });
```

If `plugin/dist/learn-next` is there from an earlier build, it must be deleted once. `build.rs` looks only into the
folders in `steps`, so the index doesn't reach the panel.

**package.json**: `"pictures:due": "node tools/pictures-due.mjs"`. Not part of `ci`, or every changed demo would stop it
until its pictures are taken.

## Unproven

- Everything above that needs running, the sheet's look in a browser, and the thresholds for "nearly one color" (97%)
  and "nearly the same" (under 0.4% different).
- The split counts seconds from the waits written in `step-pictures.mjs`; nobody measured them. Only the shares matter.
- WebP: only the size is read. Pixels are compared for PNG, which is all there is now.

## For the owner to decide

1. Whether to put the lines into `step-pictures.mjs` now. Without them the index has to be marked by hand after each run.
2. Three pictures in `tools/pictures` have no light twin: `export-menu`, `cube-front` and `cube-top`. The panel shows the
   dark one then. The tool only notes it, since no script can take them.
3. In lesson 82, `ridge-section` tells the learner to click at -1 and 1, while its demo and rings are at -0.6 and 0.6.
4. `learn-029` left the empty `index.json` out. The tools work without the file and make it with the first `--mark`. It could move out of `plugin/` (one constant, `INDEX`), which would make the line in `build-plugin.mjs` needless.
