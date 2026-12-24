"""python3 -m unittest discover -s test/log
The logs here are made up. expected-report.txt was worked out by hand from the first five; its lessons 1 to 3 are the
ones of this repository, so a new step, title or instruction there means a new expected report."""
import base64
import importlib.util
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
spec = importlib.util.spec_from_file_location("log_report", ROOT / "tools" / "log-report.py")
report = importlib.util.module_from_spec(spec)
spec.loader.exec_module(report)
learnlog = report.learnlog

COURSE = learnlog.load_course(ROOT / "content" / "lessons")
FIRST = sorted(HERE.glob("[1-5]-*"))
AFTER = [HERE / "6-after-the-fix.txt"]
T = 1800000000


def round_of(*logs, course=COURSE):
    """A round out of logs given as text, one file each."""
    with tempfile.TemporaryDirectory() as folder:
        paths = []
        for i, log in enumerate(logs):
            paths.append(Path(folder) / f"{i}.txt")
            paths[-1].write_text(log, encoding="utf-8")
        return learnlog.read_round(paths, course)


def log(*presses):
    """Lines out of (seconds, "who place event|said")."""
    return "".join(f"{T + at} {rest}\n" for at, rest in presses)


def use(round_, lesson, step, person=1):
    return next(u for u in round_.uses if (u.lesson, u.step, u.person.number) == (lesson, step, person))


class Reading(unittest.TestCase):
    def test_a_line(self):
        presses, odd = learnlog.parse(f"{T} b 1.4 check|Not quite. That | this.\n{T} b - start\n")
        self.assertEqual([p.line for p in presses], [(T, "b", 1, 4, "check", "Not quite. That | this."), (T, "b", None, None, "start", "")])
        self.assertEqual(odd, 0)

    def test_odd_lines_are_counted_and_left_out(self):
        presses, odd = learnlog.parse(f"0061553 b 1.4 done\nhello\n\n{T} b 1.4 don\n{T} b 1.4\n{T} b 1.4 done\r\n{T}")
        self.assertEqual(([p.event for p in presses], odd), (["done"], 5))

    def test_a_new_learners_line_has_the_last_ones_step(self):
        presses, _ = learnlog.parse(f"{T} b 3.5 add\n{T} a 3.5 learner\n")
        self.assertEqual([p.place for p in presses], [None, None])

    def test_a_cut_off_file(self):
        for end in ("", "\\", "\\u20", "\\n18000"):
            lines, _, cut = learnlog.log_in('{"log.on":1,"log":"' + f"{T} a 1.1 check|Say \\\"when\\\"." + end)
            self.assertTrue(cut)
            self.assertTrue(lines.startswith(f'{T} a 1.1 check|Say "when".'), end)
        self.assertEqual(learnlog.log_in('{"learners": {"v"')[0], "")

    def test_a_file_without_a_log(self):
        self.assertEqual(learnlog.log_in('{"learners": {"v": 1}}')[0], "")
        self.assertEqual(learnlog.log_in('{"log": 5}')[0], "")

    def test_two_copies_of_one_log_count_once(self):
        old = log((0, "a 1.1 start"), (10, "a 1.1 hint"), (10, "a 1.1 hint"), (20, "a 1.1 done"))
        r = round_of(old, old + log((50, "a 1.2 done")))
        self.assertEqual((len(r.people), r.people[0].files), (1, [1, 2]))
        self.assertEqual((use(r, 1, 1).count("hint"), use(r, 1, 1).seconds, use(r, 1, 2).seconds), (2, 20, 30))

    def test_learner_a_of_two_computers_is_two_people(self):
        one = log((0, "a 1.1 start"), (10, "a 1.1 hint"), (20, "a 1.1 done"), (40, "a 1.2 done"))
        other = log((5, "a 1.1 start"), (10, "a 1.1 hint"), (25, "a 1.1 done"), (45, "a 1.2 done"))
        self.assertEqual(len(round_of(one, other).people), 2)

    def test_when_a_learner_was_added_decides(self):
        def file(created):
            return learnlog.File(1, learnlog.parse(log((0, "a 1.1 start")))[0], 0, False, frozenset({("a", created)}))
        self.assertTrue(learnlog.same_computer(file(7), file(7)))
        self.assertFalse(learnlog.same_computer(file(7), file(8)))

    def test_an_id_given_out_again_is_someone_new(self):
        r = round_of(log((0, "b 1.1 start"), (9, "b 1.1 done"), (20, "a 1.2 remove"), (30, "b - add"), (40, "b 1.1 start"), (60, "b 1.1 done")))
        self.assertEqual(len(r.people), 2)


class Steps(unittest.TestCase):
    def test_the_usual_times_add_up_to_the_lesson(self):
        self.assertAlmostEqual(sum(s.usual for s in COURSE.values() if s.lesson == 2), 480, delta=3)

    def test_ten_minutes_count_and_more_is_a_break(self):
        r = round_of(log((0, "a 1.1 start"), (600, "a 1.1 hint"), (1201, "a 1.1 done")))
        self.assertEqual((use(r, 1, 1).seconds, use(r, 1, 1).breaks), (600, 1))

    def test_a_clock_set_back_costs_nothing(self):
        r = round_of(log((100, "a 1.1 start"), (50, "a 1.1 hint"), (80, "a 1.1 done")))
        self.assertEqual(use(r, 1, 1).seconds, 30)

    def test_time_between_two_lessons_belongs_to_neither(self):
        r = round_of(log((0, "a 1.6 start"), (10, "a 1.6 done"), (200, "a 2.1 start"), (210, "a 2.1 next")))
        self.assertEqual((use(r, 1, 6).seconds, use(r, 2, 1).seconds), (10, 10))

    def test_next_without_a_message_that_went_nowhere_was_refused(self):
        r = round_of(log((0, "a 2.2 start"), (10, "a 2.2 next"), (20, "a 2.2 next"), (30, "a 2.3 done")))
        self.assertEqual((use(r, 2, 2).refused, use(r, 2, 2).done), (1, True))

    def test_what_makes_someone_stuck(self):
        def reasons(*presses):
            return use(round_of(log((0, "a 2.2 start"), *presses)), 2, 2).reasons
        self.assertEqual(reasons((3 * 76, "a 2.2 done")), [])
        self.assertEqual(reasons((3 * 76 + 1, "a 2.2 done")), ["over three times the usual time"])
        self.assertEqual(reasons((1, "a 2.2 check"), (2, "a 2.2 check"), (3, "a 2.2 done")), [])
        self.assertEqual(reasons((1, "a 2.2 check"), (2, "a 2.2 check"), (3, "a 2.2 check"), (4, "a 2.2 done")), ["Next refused 3 times"])
        self.assertEqual(reasons((1, "a 2.2 show"), (2, "a 2.2 next")), ["Show me"])
        self.assertEqual(reasons((1, "a 2.2 why")), ["gave up here"])

    def test_a_finished_lesson_is_not_given_up(self):
        r = round_of(log((0, "a 2.6 start"), (10, "a 2.6 done"), (20, "a 2.6 back"), (30, "a 2.5 why")))
        self.assertFalse(any(u.gave_up or u.stopped for u in r.uses))

    def test_a_step_of_another_version(self):
        r = round_of(log((0, "a 99.7 start"), (10, "a 99.7 hint")))
        self.assertEqual((r.results[0].title, r.results[0].gave_up), ("(not in these lessons)", 1))
        self.assertIn("1 step is not in these lessons", report.text_report(r))
        self.assertIn("99.7", report.html_report(r))

    def test_a_message_the_log_cut_off(self):
        step = learnlog.Step(1, "x", "X", 1, "y", "Y", "", [], "", 60, ["Not quite. " + "The rectangle should start on the dot. " * 3])
        said = step.says[0][:60].rstrip()
        self.assertEqual(learnlog.whole_message(said, step), step.says[0])
        self.assertEqual(learnlog.whole_message("x" * 60, step), "x" * 60 + "…")
        self.assertEqual(learnlog.whole_message("Still needed: 1 line.", None), "Still needed: 1 line.")


class Guessing(unittest.TestCase):
    def kinds(self, *presses):
        return [kind for kind, _ in use(round_of(log((0, "a 2.2 start"), *presses)), 2, 2).guesses()]

    def test_the_patterns(self):
        same = "a 2.2 check|Still needed: a sketch."
        self.assertEqual(self.kinds((1, same), (2, same), (3, same)), ["message"])
        self.assertEqual(self.kinds((60, "a 2.2 hint")), ["instruction"])
        self.assertEqual(self.kinds((59, "a 2.2 hint")), [])
        self.assertEqual(self.kinds((30, "a 2.2 show")), ["hard"])
        self.assertEqual(self.kinds((31, "a 2.2 show")), [])
        self.assertEqual(self.kinds((5, "a 2.2 why"), (6, "a 2.2 show")), [])
        self.assertEqual(self.kinds((9, "a 2.2 check|Not quite: this sketch is on another plane. Click the Undo ar")), ["place"])
        self.assertEqual(self.kinds((9, "a 2.2 check|Not quite: there are 2 lines too many. Click the Undo arrow")), ["place"])
        self.assertEqual(self.kinds((9, "a 2.2 check|That was one Undo too many. Click Redo, right beside Undo, o")), ["undo"])

    def test_no_show_at_once_when_the_log_starts_there(self):
        self.assertFalse(use(round_of(log((0, "a 2.2 show"), (5, "a 2.2 next"))), 2, 2).show_at_once)

    def test_the_messages_we_look_for_are_in_the_panel(self):
        panel = (ROOT / "plugin/learn-src/src/lib.rs").read_text(encoding="utf-8") + (ROOT / "plugin/learn-src/src/log.rs").read_text(encoding="utf-8")
        for start in (*learnlog.WRONG_PLACE, learnlog.UNDID_TOO_MUCH):
            if "material" not in start:  # The panel puts these two together.
                self.assertIn(start.strip(), panel)
        self.assertIn("take(60)", panel)
        self.assertIn("MOST: usize = 12_000", panel)


class Reports(unittest.TestCase):
    maxDiff = None

    def test_the_text_worked_out_by_hand(self):
        text = report.text_report(learnlog.read_round(FIRST, COURSE))
        self.assertEqual(text, (HERE / "expected-report.txt").read_text(encoding="utf-8"))

    def test_people_first_then_minutes_and_five_at_most(self):
        many = [log((0, f"a 2.{n} start"), (5, f"a 2.{n} show"), (400 + n, f"a 2.{n} next")) for n in range(1, 7)]
        r = round_of(*many, log((0, "a 2.6 start"), (5, "a 2.6 show"), (6, "a 2.6 next")))
        ranked = r.ranked()
        self.assertEqual((ranked[0].step, len(ranked[0].stuck)), (6, 2))
        self.assertEqual([x.lost for x in ranked[1:]], sorted((x.lost for x in ranked[1:]), reverse=True))
        text = report.text_report(r)
        self.assertIn("\n5. ", text)
        self.assertNotIn("\n6. ", text)
        self.assertIn("Also stuck: ", text)

    def test_no_name_gets_in(self):
        r = learnlog.read_round(FIRST, COURSE)
        for page in (report.text_report(r), report.html_report(r, r)):
            self.assertNotIn("must not show", page)
            self.assertNotIn("same-message", page, "a file may be called after someone")

    def test_the_page_needs_no_other_file(self):
        page = report.html_report(learnlog.read_round(FIRST, COURSE))
        self.assertNotRegex(page, r"https?://|<script|<link|url\(|@import")
        for source in re.findall(r'(?:src|srcset)="([^"]*)"', page):
            self.assertTrue(source.startswith("data:image/png;base64,"))
            self.assertEqual(base64.b64decode(source.split(",", 1)[1])[:4], b"\x89PNG")
        self.assertEqual(page.count("<section"), page.count("</section>"))
        self.assertEqual(page.count("<div"), page.count("</div>"))

    def test_what_the_panel_said_is_only_text(self):
        page = report.html_report(round_of(log((0, "a 2.2 start"), (1, "a 2.2 check|<b>&"), (2, "a 2.2 show"))))
        self.assertIn("&lt;b&gt;&amp;", page)
        self.assertNotIn("<b>", page)

    def test_an_empty_round(self):
        r = round_of("")
        self.assertIn("Nobody was stuck.", report.text_report(r))
        self.assertIn("Nobody was stuck.", report.html_report(r))

    def test_two_rounds_side_by_side(self):
        before, after = (learnlog.read_round(files, COURSE) for files in (FIRST, AFTER))
        text = report.text_report(after, before)
        self.assertIn("\n".join([
            "Lesson 2, step 3: Draw a line",
            "   before: stuck 4 of 5, median 4:30, refused 6, Hint 4, Show me 1, gave up 1",
            "   after:  stuck 1 of 2, median 1:15, refused 1, Hint 0, Show me 1, gave up 0",
            "   fewer stuck",
            "",
            "Lesson 2, step 2: Start a sketch",
            "   before: stuck 2 of 5, median 1:00, refused 3, Hint 1, Show me 1, gave up 0",
            "   after:  stuck 0 of 2, median 0:55, refused 0, Hint 0, Show me 0, gave up 0",
            "   fewer stuck",
            "",
            "Lesson 3, step 2: Start at the dot",
            "   before: stuck 1 of 1, median 0:30, refused 0, Hint 0, Show me 1, gave up 0",
            "   after:  not tried",
            "   only in one round",
            "",
            "Tried in both rounds, with nobody stuck: 4 steps.",
        ]), text)
        self.assertIn("Before and after", report.html_report(after, before))

    def test_a_step_that_got_another_number(self):
        def course(*ids):
            lesson = {"id": "x", "number": 1, "title": "X", "estimated_minutes": 2, "steps": [{"id": i, "title": i, "task": "Do it."} for i in ids]}
            with tempfile.TemporaryDirectory() as folder:
                (Path(folder) / "01-x.json").write_text(json.dumps(lesson), encoding="utf-8")
                return learnlog.load_course(folder)
        before = round_of(log((0, "a 1.1 start"), (5, "a 1.1 show"), (6, "a 1.1 next")), course=course("old", "end"))
        after = round_of(log((0, "a 1.2 start"), (5, "a 1.2 done")), course=course("new", "old", "end"))
        text = report.text_report(after, before)
        self.assertIn("Lesson 1, step 2: old (was lesson 1, step 1)", text)


if __name__ == "__main__":
    unittest.main()
