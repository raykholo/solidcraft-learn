# Lane notes: from a beginner's log to what to fix

**Nothing here has been run.** The rule for this lane was to write code only: no script, test, linter or gate was started, not even once.
The code was read through twice, the second time against the plugin's source, and the report below was worked out by hand.

## What the second reading corrected

- Three different messages reach the log as one ("Not quite: something this step doesn't need"). The report now says so where it appears.
- A step done for someone in Watch counted as tried without trouble. It no longer does, and is marked `w` in the strips.
- Watch and the touchpad stay on when a learner is added. The report took the next person for a mouse user who does it alone.
- After the last step, a press of Watch or Mouse made the last Next look refused; Back right after a refused Next hid the refusal.
- The touchpad instructions of five steps were missing, since they come as several lines.
- A file damaged after its log was called cut off. A message cut off with its file now ends in three dots.
- A copy taken between two others is now recognized as the same computer as both.
- Start over, a button on the branch `wip/learn-step-over`, counted as a line we can't read.
- `--before` now says which file has which number, and an empty folder of old lessons stops with a message.

## What is written

| Part | Where |
|---|---|
| Reader: one record per press, cut-off and odd lines, several people and files, breaks | `tools/lib/learnlog.py` |
| Per step: time, refused Next, Hint, Why?, Show me, Back, messages, gave up, stuck | `tools/lib/learnlog.py` |
| Report as text and as one HTML page | `tools/log-report.py` |
| Two rounds side by side, also when a step got another number | `--before`, `--before-lessons` |
| Guesses at the reason, worded as guesses | `Use.guesses`, `GUESSES` |
| How to run a round, and the sheet for whoever watches | `docs/beginner-test.md`, `docs/beginner-notes.md` |
| Six made-up logs, the expected report, unit tests | `test/log/` |

First things to run:

```
python3 -m unittest discover -s test/log
python3 tools/log-report.py test/log/[1-5]-*                                   # should print the report below
python3 tools/log-report.py test/log/6-* --before test/log/[1-5]-* --html /tmp/report.html
npm run ci
```

## Unproven

- All of it: the unit tests, both reports and `npm run ci`. No Rust was changed, so the plugin needs no build for this.
- How the page looks: nobody has opened it, in light, in dark, on a phone or on paper.
- A real log. The made-up ones follow `log.rs` and the code in `lib.rs` that calls it; no `learn.json` written by SolidCraft was at hand.
- When SolidCraft writes `learn.json` to disk. The doc says to close SolidCraft first, to be safe.
- The branch `wip/learn-plain-messages` rewords what the panel says. Once it is in, `test_the_messages_we_look_for_are_in_the_panel` names each
  beginning in `WRONG_PLACE` that has to change with it (at least "the part now ends in the wrong place").
- The unit tests are not part of `npm run ci`, because `package.json` was not ours to change.
- The folder with extra files for this lane was not there. Nothing in the task turned out to need it.

## For the owner to decide

1. **Usual time of a step.** The lessons give minutes only as a whole. We share them out by how much a step asks: one part for reading and
   one for each thing to do. We don't compare people with each other, since a step that stops everyone would then look normal.
2. **"Next three times" means refused three times.** A press that was right doesn't count.
3. **Giving up counts as stuck**, besides the three reasons in the task. Otherwise someone who pressed Hint once and left would not show.
   Someone who got to a step and pressed nothing there is named under their strip, but isn't counted.
4. **`docs/beginner-test.md` used to be a page for testers working alone.** It is now for whoever runs the test. Its questions moved to the notes
   sheet, and a line at the end covers testing alone.
5. **The log needs Learn 0.2.9**, and `tools/learner-setup.sh` still installs 0.2.8 for the build with pictures. Raise it before the first test.
6. `tools/log-table.py` doesn't look in the folder of the setup with pictures; the new report does. We left the table alone, as asked.
   The README names only the table.

## What the log can't tell

- A message counts only if it was there after a press. What the panel said by itself in between is not in the log.
- The time between someone's last press and their leaving is not in the log.
- Whether Watch or a touchpad was on before the log began, or a touchpad that SolidCraft noticed by itself.
- The log keeps 60 letters of a message. Messages from a lesson are filled in from the lesson; others end in three dots.
- It keeps about 12,000 bytes, a few hundred presses. The report says when a log was full.

## The text report of the made-up logs, worked out by hand

This is `test/log/expected-report.txt`, from the files 1 to 5. A unit test compares it with what the tool prints.

```
Learn: where people got stuck
6 people, 5 files. 16 steps tried; someone was stuck at 3.
Stuck means: over 3 times the usual time, Next (or Check) refused 3 times, Show me pressed, or gave up there.
Minutes lost are those over the usual time. The usual time is the step's part of the minutes the lesson says it takes.
File 5: 3 lines we can't read, left out.
File 5 is cut off, so we don't know how it went on.

FIX THESE FIRST

1. Lesson 2, step 3: Draw a line
   Stuck: 4 of 5 people, 11:56 lost
      Person 2: Next refused 3 times
      Person 3: gave up here
      Person 5: Show me
      Person 6: over three times the usual time
   The step says: A line takes two clicks: where it starts and where it ends.
      - Click Line.
      - Click where the line starts, and let go.
      - Move away and click where it ends.
      - Press Esc twice.
   Picture: plugin/learn/pictures/steps/first-sketch/draw-line.png
   They saw:
      Person 1: “Still needed: 1 line.”
      Person 2: “Still needed: 1 line.” ×3
      Person 5: “Still needed: 1 line.”, then “That was one Undo too many. Click Redo, right beside Undo, o…”
   Our guess:
      1 person saw “Still needed: 1 line.” 3 times or more. Perhaps they did not understand the message.
      1 person waited a minute or more and then pressed Hint. Perhaps the instruction is not clear.
      1 person went back too far with Undo. Perhaps the message does not say when to stop.

2. Lesson 2, step 2: Start a sketch
   Stuck: 2 of 5 people, 3:14 lost
      Person 3: over three times the usual time
      Person 5: Show me
   The step says: We draw on the sheet that lies flat, like paper on a table.
      - Click New Sketch.
      - Click the sheet that lies flat. It lights up when you point at it.
   Picture: plugin/learn/pictures/steps/first-sketch/start-sketch.png
   They saw:
      Person 2: “You picked the sheet that stands up in front. This one goes…” ×2
      Person 3: “You picked the sheet that stands up in front. This one goes…”
   Our guess:
      1 person waited a minute or more and then pressed Hint. Perhaps the instruction is not clear.
      1 person got a message about a wrong place or a wrong shape. Perhaps it is not clear where to click, or what to draw.
      1 person pressed Show me at once. Perhaps the step looks too hard.

3. Lesson 3, step 2: Start at the dot
   Stuck: 1 of 1 person, 0:00 lost
      Person 4: Show me
   The step says: Draw a rectangle that starts at the dot in the middle.
      - Click Rectangle.
      - Click exactly on the dot in the middle.
      - Click again, farther up and to the right.
      - Press Esc.
   Picture: plugin/learn/pictures/steps/pin-it-down/pin-corner.png
   Our guess:
      1 person pressed Show me at once. Perhaps the step looks too hard.

TIME ON EACH STEP (one # is 15 seconds, ! is a step where they were stuck, w one done for them in Watch)

Person 1 (learner a, file 1)
   Lesson 1, 2:45:  1 ###  2 ##  3 ##  4 ##  5 ###  6 #
   Lesson 2, 5:35:  1 ##  2 ####  3 ########  4 ####  5 ####  6 ##

Person 2 (learner a, file 2)
   Lesson 2, 9:05:  1 #  2 ########  3! ##################  4 ####  5 ####  6 ##

Person 3 (learner a, file 3)
   Lesson 2, 10:00:  1 #  2! ##################  3! ######################
   Gave up at lesson 2, step 3.

Person 4 (learner a, file 4)
   Lesson 3, 1:50:  1 ##  2! ##  3 ##  4 ##
   Got to lesson 3, step 5, and pressed nothing more there.
   1 break of over 10 minutes, not counted.

Person 5 (learner b, file 4)
   Lesson 2, 4:30:  1 #  2! ##  3! ##############  4w ##  5w #  6w #
   In Watch from lesson 2, step 4. Steps done for them there don't count as tried.

Person 6 (learner c, file 5)
   Lesson 1, 0:50:  5 .  6 ####
   Lesson 2, 8:40:  1 #  2 ####  3! #############################  4 ##

ALL STEPS

Step     People    Stuck   Median    Usual  Refused     Hint     Why?  Show me     Back  Gave up  Title
1.1           1        0     0:35     0:50        0        0        0        0        0        0  Turn the view
1.2           1        0     0:25     0:50        0        0        0        0        0        0  Come closer
1.3           1        0     0:30     0:50        0        0        0        0        0        0  Slide the view
1.4           1        0     0:20     0:50        0        0        0        0        0        0  See the front
1.5           2        0     0:20     0:50        0        0        1        0        0        0  See the top
1.6           2        0     0:32     0:50        0        0        0        0        0        0  Back home
2.1           5        0     0:10     0:25        0        0        0        0        0        0  Pick a sheet
2.2           5        2     1:00     1:16        3        1        0        1        0        0  Start a sketch
2.3           5        4     4:30     2:06        6        4        1        1        1        1  Draw a line
2.4           3        0     1:00     1:41        1        0        0        0        0        0  Draw a rectangle
2.5           2        0     1:00     1:41        0        0        0        0        0        0  Draw a circle
2.6           2        0     0:22     0:51        0        0        0        0        0        0  Finish the sketch
3.1           1        0     0:30     0:39        0        0        0        0        0        0  Start a sketch
3.2           1        1     0:30     1:05        0        0        0        1        0        0  Start at the dot
3.3           1        0     0:20     0:26        0        0        0        0        0        0  Still loose
3.4           1        0     0:30     1:05        1        0        0        0        0        0  Set the width
```

With file 6 as the round after a fix, this part comes before "FIX THESE FIRST":

```
BEFORE AND AFTER

Before: 6 people, 5 files. 16 steps tried; someone was stuck at 3.
File 5: 3 lines we can't read, left out.
File 5 is cut off, so we don't know how it went on.
After: 2 people, 1 file. 6 steps tried; someone was stuck at 1.
With a few people in each round, a difference of one person may be chance.

Lesson 2, step 3: Draw a line
   before: stuck 4 of 5, median 4:30, refused 6, Hint 4, Show me 1, gave up 1
   after:  stuck 1 of 2, median 1:15, refused 1, Hint 0, Show me 1, gave up 0
   fewer stuck

Lesson 2, step 2: Start a sketch
   before: stuck 2 of 5, median 1:00, refused 3, Hint 1, Show me 1, gave up 0
   after:  stuck 0 of 2, median 0:55, refused 0, Hint 0, Show me 0, gave up 0
   fewer stuck

Lesson 3, step 2: Start at the dot
   before: stuck 1 of 1, median 0:30, refused 0, Hint 0, Show me 1, gave up 0
   after:  not tried
   only in one round

Tried in both rounds, with nobody stuck: 4 steps.
```
