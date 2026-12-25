**For learners:** pictures that match the text. After a lesson changes, we can now tell which of its pictures show the
old state, so none is forgotten.

**For us:**
- `node tools/pictures-due.mjs` lists the step pictures to take again, and why: the demo changed, the rings changed, a
  number names another line, the light twin is missing, or the picture is no longer used. Changed text that doesn't
  show in a picture is no reason.
- `--since <commit>` works it out from git. `--parts 4` gives the commands for four SolidCraft windows at the same time.
- `node tools/picture-sheet.mjs` puts pictures on one page, dark beside light with the step's lines, and points out
  failed shots and pictures that are the same as the step before's. At the bottom are the commands to take the ticked
  ones again and to mark the others as right.

The index of the pictures is still empty; `node tools/pictures-due.mjs --mark --from-git` fills it from the history.
No lesson and no picture changes here. The tools and their tests have not been run yet.
