# Start this step over: notes

## State

All code is written. **Nothing was built, run, tested or linted**, by the rule for this work. What follows was read
from our code and from SolidCraft 0.70.0's command list, documentation and Apache-2.0 source.

## How it works

- **Panel, next build** (`plugin/learn-src/src/again.rs`). As a step begins, `remember` keeps a sum of the whole design
  and what is needed to put an open sketch back. `start_over` takes a checkpoint, deletes what is new, mends the open
  sketch, and reads the design again. Only the same sum counts. Otherwise the checkpoint puts everything back and the
  panel asks about a new design.
- **Lesson window** (`presenter/`) and **chat tutor** (`tools/tutor.mjs`): a SolidCraft checkpoint at the step's start.
  Going back restores it, older steps included. If that fails, they ask and open a new tab.
- A plugin's run has an empty undo history, and `sketch.cancel` is refused there once older steps exist. That is why
  the panel deletes instead of undoing (row 28 in `docs/upstream-gaps.md`).

## Twelve ways to go wrong, and what the panel's button does

"Asks" means: it changes nothing, then offers the new design.

| # | What happened since the step began | What Start over does |
|---|---|---|
| 1 | Sketch on the wrong sheet | Finishes it and deletes it. An empty one goes when it is finished. |
| 2 | The sketch the step began in was finished | Opens it again with its old contents. |
| 3 | That sketch was canceled and is gone from History | Asks. |
| 4 | Extruded twice | Deletes both, shows the sketch again, and opens it if it was open. |
| 5 | Body deleted by a new step in History | Deletes that step, so the body is back. |
| 6 | Body gone because its older step was deleted | Asks. |
| 7 | Undone too far, so an older step is gone | Asks. The message about Redo stays, and Redo is the shorter way. |
| 8 | An older step renamed, or its size changed | Tries, sees another sum, puts their work back, asks. |
| 9 | New curves, dragged points or other sizes in the open sketch | Deletes the new, then sets the old sizes and places. If the sum differs, asks. |
| 10 | An old curve erased in the open sketch | Asks. |
| 11 | The end mark in History moved | Puts it back. With a sketch open at the start, opening that sketch has to do it; if it doesn't, asks. |
| 12 | A parameter, joint, component, drawing or exploded view added | Deletes it, a parameter only after the sizes and parameters that use it. If an older one was changed, asks. |

It also puts back which component is active, which exploded view shows, which drawing is open, and which origin planes
and axes are hidden. The last of these is only tried: if one can't be hidden or shown, nothing is said.

## What a second reading changed

By reading, we found no name, type or call that wouldn't compile. These were wrong and are fixed:

1. A new parameter was deleted before the size that used it. SolidCraft refuses that, so the button asked for no reason.
2. A large open sketch was not mended at all. Now its new curves go, as these notes had said.
3. Another active component, drawing or exploded view made the sum differ, so the button asked. The next build needs
   `component.activate` and `drawing.close` for this.
4. "Press Start over" could stand on a page without that button.
5. After a press, the button could light up again with nothing to take back, or miss a new size after Start over.
6. The lesson window asked about the new design once more when its page was loaded again after "Not now".
7. A refused first read or checkpoint ended the press with an error. Now it asks.

## Unproven

1. It compiles, in both builds, and the tests pass. New tests: `again.rs`, `lib.rs`, `controls.rs`, `log.rs`,
   `test/player-start-over.test.mjs`, `test/replay.test.mjs`, `test/build-plugin.test.mjs`, `plugin/learn/tests/again-before-a-lesson.json`.
2. A real design comes back to the same sum. If SolidCraft gives anything back differently, such as an order or a
   solver's sixth digit, the button asks more often than it should. It would not damage a design.
3. Each press reads every sketch and list. That should fit the limits of 256 calls and 2,000,000,000 fuel on a large
   lesson, but it wasn't measured. The same goes for the 1,000,000 fuel of the check after a change.
4. The installer accepts the package. `build-plugin.mjs` has to shorten 148 commands to at most 128 and, by our count
   from its rules, comes to 110, with `solid.*` among them.
5. Three buttons fit in one row of a panel 300 points wide. The labels were only estimated.
6. The checkpoint calls and `file.new` with `new_tab` work over the app's control channel.
7. `tools/check-split.mjs` passes. A few new phrases were looked up in the lessons by hand, not all.
8. The tests in `again.rs` talk to a stand-in for SolidCraft that we wrote from its source. Whether the app hides,
   activates and opens in the same way is for a run in the app to show. One case to try: a sketch of an inner component
   open at the start, since opening a sketch may change the active component.

## Known limits

- The button is gray, not hidden: a change in the design may turn a button on or off, but not add one.
- After Undo the button can stay on with nothing to take back, until the next press.
- A size typed right after Start over, before any other press, lights the button only at the next press.
- Folders in the timeline are not compared. Materials are compared only in steps that check them.
- A design with more than 40 sketches has no Start over. An open sketch whose kept data is over 12,000 bytes loses its
  new curves but can't get old places and sizes back; the sum then decides.
- A new design is built from our demos, so a size the learner chose freely in an earlier step becomes ours.

- A plugin may store 64 KiB in all, and SolidCraft ends the press when that is full. The branch `wip/learn-join-panel`
  counts this before it stores; here nothing does. That branch also changes `again.rs`: merge the two, and keep the
  order of deleting from here.

## For the owner to decide

1. **Release build.** `plugin.json` has exactly 128 commands, and Start over needs more. It stays without the button
   until commands are dropped or command groups are released.
2. **Permission.** The review screen would show `solid.*`, which is broader than what we use. Fine, or drop commands?
3. **New tab.** A plugin can't open one, whatever permission it has: SolidCraft allows it only from the window. So the
   learner chooses File > New Design. Worth filing upstream?
4. **Version number.** Not raised.
