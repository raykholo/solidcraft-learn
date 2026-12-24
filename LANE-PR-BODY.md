## What changes for a learner

- **Steps are told done more often by themselves**, also with a larger sketch or several sketches. When a design is too
  large to look at in one go, the panel stops in time and says that Next will check the step. The error about the
  fuel should no longer show.
- **Start over** (next build only) takes back everything done since the step began, and nothing older. It is gray until
  there is something to take back. If that can't be done, for example because something older is changed, it asks first and builds the step again in a
  new design. The lesson window and the chat tutor can start a step over, too.
- **Find** in the Lessons tab: type what you want to do, such as "round an edge", or choose a topic. Up to eight rows come
  back, lessons first, then single steps.
- **Recommended next** at the top of the list is the first lesson not done yet whose groundwork is done.
- **Looking a step up changes no progress.** Someone at step 10 who looks up step 3 stays at step 10. Start in another new
  design goes back there, and so does Start without a new design.

- **No lost presses** (next build): when the plugin's storage is full, the log goes first, then what Start over needs. The
  learner's progress is saved. Before, the press ended with an error.

## For whoever changes a lesson

Run `npm run index` after it. `npm run ci` fails while `content/index.json` is out of date.

## Not proven yet

Nothing was built, and no test was run. `LANE-NOTES.md` has the list and the commands.
