Learn can keep a log of which button someone pressed, and when. Until now we could only print it as a table.
`tools/log-report.py` turns logs from one or more people into a report that says which steps to fix first.

- **Fix these first:** up to five steps, those that stopped the most people on top, then those that cost the most minutes. Each has the
  step's instruction and picture, the messages people saw in their order, and a guess at the reason, worded as a guess.
- **Time on each step:** a strip for each person, then a table with every step.
- **Before and after:** `--before` puts an earlier round beside this one.
- As text, or with `--html` as one page that needs no other file, in light and dark and on paper.
- It reads cut-off and damaged logs, tells two copies of one log from two computers, and takes a gap of over ten minutes for a break.
- Steps done for someone in Watch are marked and don't count as tried.
- People are numbers. Names are never read, and nothing leaves the computer.

`docs/beginner-test.md` is now one page on how to run a round: what to prepare, what to say, the log, the report, and how to delete it.
`docs/beginner-notes.md` is a sheet for whoever watches. The plugin and the lessons are unchanged.
