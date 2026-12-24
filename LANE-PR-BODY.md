Nothing changes for learners yet. This adds test cases for lessons 11 to 49: what a beginner plausibly does wrong in each step, and other ways to do it right.

They are for the tool that tries to fool every check. Reading the checks for them turned up steps where wrong work reads as Done and the learner gets stuck later, for example a base in the wrong place in lesson 22, a plate that grows downward in lessons 27, 28 and 37, or a box that is open at the bottom in lesson 33. `LANE-NOTES.md` lists each one with the smallest change that cures it.

Neither the cases nor the new tests have been run, and `tools/break-lessons.mjs` does not read the cases yet. The notes say how to hook them up.
