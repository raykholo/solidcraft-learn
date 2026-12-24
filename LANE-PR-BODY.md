Lessons 51 to 70 now have test cases for every step a check judges: wrong answers a beginner would plausibly give, and
right answers done another way than the demo shows.

Nothing changes for a learner yet. These are two data files for `tools/break-lessons.mjs`, and that tool still has to
import them.

While writing them we read every check in these lessons. `LANE-NOTES.md` lists the checks that would say "Done" to wrong
work, and the ones that would refuse right work, each with the smallest change that cures it. The one to fix first is in
lesson 61: the step names the two halves in an order that its own check seems to refuse.

Nothing here has been run.
