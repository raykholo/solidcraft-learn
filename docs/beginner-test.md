# How to run a beginner test

Three to five people who have never used a CAD program do lessons 1 to 3, one at a time, while you sit beside them and
say little. Plan an hour for each. Afterward one command shows which steps to fix first. We test the lessons, not the people.

## Before they come

1. Set up a computer with a mouse: `tools/learner-setup.sh` says how. The log needs the build with pictures and Learn 0.2.9 or
   newer: with those, the **Learners** tab has a **Keep a log** button.
2. Do lesson 1 yourself up to step 3, so you know it works. Then, in the **Learners** tab, press **Stop** and **Delete log**.
3. Print [the notes sheet](beginner-notes.md), one for each person.

## For each person

1. In the **Learners** tab, press **Add learner**. Leave the name as it is, "Learner 2" for example, and write that number on the
   notes sheet. Never type a real name.
2. Tell them about the log and ask if it is all right: *"It notes which button you press in this panel, and when. It has no name
   in it, it stays on this computer, and we delete it afterward."* If they agree, press **Keep a log**. If not, press **Stop**, and use
   only the notes sheet.
3. Open a new design and the **Lesson** tab, and give them the chair.
4. Say: *"We are testing the lessons, not you. Where you get stuck, the lesson is wrong. Do what the panel says, and say out loud
   what you are looking for. I can't help, but the buttons in the panel can. You can stop at any time."*
5. While they work, don't point, explain, nod, or name a button. If they ask, say: *"What would you try?"* If they are stuck for
   five minutes and unhappy, say: *"Let's stop here. That helps us."* and write down the step.
6. When they are done, ask the questions on the notes sheet. Then make the report, or copy the log, before the next two people:
   it holds a few hundred presses, and then the oldest go.

## The log

It is in `plugin-user-data/learn.json` in SolidCraft's data folder. After `learner-setup.sh --pictures`, that is
`~/.local/share/solidcraft-learn-pictures/data/solidcraft/plugin-user-data/learn.json`. The same file holds everyone's progress and the
names typed in the **Learners** tab, so don't put it online. The report shows no names. It counts the people, and adds the log's letter
to find their notes sheet: learner a is the first one in the **Learners** tab, b is "Learner 2", c is "Learner 3". That holds as long as
nobody is removed during the round.

## The report

Close SolidCraft, then run this in a copy of this repository:

```
python3 tools/log-report.py --html report.html       # the log on this computer, as a page to read or print
python3 tools/log-report.py one.json two.json        # logs from several computers, as text
python3 tools/log-report.py new.json --before old.json --html report.html    # the same steps before and after a fix
```

It begins with up to five steps to fix first: what the step says, what people saw, and a guess at the reason. Check each guess
against the notes sheet. "Gave up" also means that time ran out, so compare that with the sheet, too. A gap of more than ten
minutes counts as a break. Steps done for them in **Watch** don't count as tried. If steps were added or moved since the first
round, add `--before-lessons` and a folder with the old lessons.

## Afterward

Press **Stop**, then **Delete log**, and delete your copies. `learner-setup.sh new-learner` first copies everything to the
setup's `backups` folder, so a log from before that is in there, too. `learner-setup.sh --pictures remove` takes away the whole setup, backups included.

**Testing without you?** Send them [Start here](start.md) and the questions on the notes sheet. That way installs the build without a log.
