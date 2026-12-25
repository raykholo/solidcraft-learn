"""Reads the log Learn can keep (Learners tab, Keep a log) and finds the steps where people got stuck.
The format is written by plugin/learn-src/src/log.rs, one line per press:
    <seconds since 1970> <learner> <lesson>.<step> <event>[|<what the panel said>]
Nothing here writes a file. People get numbers; a name that stands in learn.json is never read."""
from __future__ import annotations

import json
import re
import statistics
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

PAUSE = 600       # Seconds. A longer gap is a break and counts as no time at all.
SLOW = 3          # Stuck: over this many times the usual time ...
REFUSED = 3       # ... or Next (Check) refused this often ... or Show me, or gave up.
LONG_WAIT = 60    # Seconds without a press, and then Hint: the instruction may be unclear.
AT_ONCE = 30      # Show me within this many seconds, before anything else: the step may look too hard.
SAME = 3          # The same message this often: it may not be understood.
CUT = 60          # The log keeps this many letters of a message.
FULL = 12_000     # The log keeps this many bytes; then its oldest lines go.

WORK = {"next", "done", "check", "back", "show", "hint", "why", "again"}  # again: Start over, in newer versions.
# These lines carry the new learner, but the step the last one was on.
SWITCH = {"learner", "add", "remove"}
EVENTS = WORK | SWITCH | {"start", "pick", "watch", "try", "mode", "mouse", "touchpad", "export", "import"}

LINE = re.compile(r"([0-9]{10}) ([0-9a-z]{1,8}) (?:([0-9]{1,4})\.([0-9]{1,4})|-) ([a-z]+)(?:\|(.*))?")

# The log writes every message that begins "Not quite: there is" this way, since a name out of the design could follow:
# a shape that isn't needed, one too many, and too little or too much material all read the same.
MERGED = "Not quite: something this step doesn't need"
# How the panel's messages begin when something was put in the wrong place, or is one shape too many. They end by
# sending people to Undo or Show me, but the log cuts them off before that.
WRONG_PLACE_NOW = (
    "You picked the sheet ",
    "You drew ",
    "Something from your own try",
    MERGED,
    "Not quite: this sketch is on ",
    "Not quite: this plane ",
    "Not quite: the size is right, but the place isn't",
    "Not quite: the shape isn't attached",
    "Not quite: the shape stands apart",
    "Not quite: a hole is ",  # Missing, or how far off.
    "Not quite: a hole begins ",
    "Not quite: one end ",
    "Not quite: this step should ",
    "Not quite: that is a closed shape",
)
# Then one the panel puts together, and how they began up to 0.2.9: a log may be older than this report.
WRONG_PLACE = WRONG_PLACE_NOW + ("Not quite: one center is ",) + (
    "Not quite: the part now ends in the wrong place",
    "Not quite: a corner or a point isn't in its place",
    "Not quite: a part isn't as big",
)
SIDE_OFF = re.compile(r"Not quite: the (left side|right side|front|back|bottom|top) is [0-9.]+ mm too ")
TOO_MANY = re.compile(r"Not quite: there are [0-9]+ .*too many")
UNDID_TOO_MUCH = "That was one Undo too many"


# ---- the lessons ------------------------------------------------------------------------------

@dataclass
class Step:
    """One step as the lessons of this repository have it."""
    lesson: int
    lesson_id: str
    lesson_title: str
    number: int
    id: str
    title: str
    goal: str
    do: list
    touchpad: str
    usual: int  # Seconds: this step's part of the lesson's minutes.
    says: list = field(default_factory=list)  # Whole messages the lesson brings along for this step.


def _says(check, out):
    if isinstance(check, dict):
        for key, value in check.items():
            if isinstance(value, str) and (key == "say" or key.endswith("_say")):
                out.append("Not quite. " + value)
            else:
                _says(value, out)
    elif isinstance(check, list):
        for value in check:
            _says(value, out)
    return out


def _lines(step):
    """What to do, line by line; empty for a step that is only read."""
    do = [d if isinstance(d, str) else d.get("text", "") for d in step.get("do") or []]
    return do or ([step["task"]] if step.get("task") else [])


def load_course(folder):
    """{(lesson number, step number): Step}. The lessons give their minutes as a whole. We share them out: one part
    for reading a step, and one for each thing it asks to do."""
    course = {}
    for file in sorted(Path(folder).glob("*.json")):
        lesson = json.loads(file.read_text(encoding="utf-8"))
        parts = [1 + len(_lines(s)) for s in lesson["steps"]]
        second = lesson["estimated_minutes"] * 60 / sum(parts)
        for number, (step, part) in enumerate(zip(lesson["steps"], parts), 1):
            course[(lesson["number"], number)] = Step(
                lesson=lesson["number"], lesson_id=lesson["id"], lesson_title=lesson["title"], number=number,
                id=step["id"], title=step["title"], goal=step.get("goal") or step.get("short") or "", do=_lines(step),
                touchpad=" ".join(_lines(step.get("touchpad") or {})), usual=round(part * second), says=_says(step.get("check"), []))
    return course


# ---- the files --------------------------------------------------------------------------------

@dataclass
class Press:
    at: int
    who: str
    lesson: int | None
    step: int | None
    event: str
    said: str = ""
    moved: bool = False    # It took them on to the next step.
    refused: bool = False  # Next or Check, and the step was not right yet.

    @property
    def place(self):
        return (self.lesson, self.step) if self.lesson is not None else None

    @property
    def line(self):
        return (self.at, self.who, self.lesson, self.step, self.event, self.said)


@dataclass
class File:
    number: int
    presses: list
    odd: int            # Lines we can't read.
    full: bool          # The log was full, so its first lines may be gone.
    born: frozenset     # (learner, when added): tells two copies from one computer from two computers.
    cut: bool = False   # The end of the log is missing.


def parse(text):
    """The presses in a log's lines, and how many lines made no sense (cut off, or not ours)."""
    presses, odd = [], 0
    for line in text.split("\n"):
        line = line.strip("\r\0 ")
        if not line:
            continue
        found = LINE.fullmatch(line)
        if not found or found[5] not in EVENTS:
            odd += 1
            continue
        at, who, lesson, step, event, said = found.groups()
        here = lesson is not None and event not in SWITCH
        presses.append(Press(int(at), who, int(lesson) if here else None, int(step) if here else None, event, (said or "").strip()))
    return presses, odd


def _born(learners):
    if isinstance(learners, str):
        try:
            learners = json.loads(learners)
        except ValueError:
            return frozenset()
    people = learners.get("list") if isinstance(learners, dict) else None
    return frozenset((str(p.get("id")), p.get("created")) for p in people or [] if isinstance(p, dict) and isinstance(p.get("created"), int))


def _rest_of(raw):
    """The same as log_in, out of a learn.json that is cut off or damaged."""
    born = frozenset()
    learners = re.search(r'"learners"\s*:\s*', raw)
    if learners:
        try:
            born = _born(json.JSONDecoder().raw_decode(raw, learners.end())[0])
        except ValueError:
            pass
    found = re.search(r'"log"\s*:\s*"((?:[^"\\]|\\.)*)', raw, re.S)
    if not found:
        return "", born, True
    # With its closing quote the log is all there, whatever is missing after it.
    cut = raw[found.end():found.end() + 1] != '"'
    inner = found[1] if not cut else re.sub(r"\\u[0-9a-fA-F]{0,3}$", "", found[1])
    try:
        lines = json.loads('"' + inner + '"', strict=False)
    except ValueError:
        return "", born, True
    # The plugin ends each line. A message on a line without an end may go on.
    if cut and "|" in lines.rsplit("\n", 1)[-1]:
        lines += "…"
    return lines, born, cut


def log_in(raw):
    """The log's lines, who was added when, and whether the log's end is missing: out of a whole learn.json, out of one
    that is cut off, or out of a file with only the lines."""
    if not raw.lstrip().startswith("{"):
        return raw, frozenset(), False
    try:
        whole = json.loads(raw)
    except ValueError:
        return _rest_of(raw)
    log = whole.get("log")
    return (log if isinstance(log, str) else ""), _born(whole.get("learners")), False


def read_file(path, number=1):
    lines, born, cut = log_in(Path(path).read_bytes().decode("utf-8-sig", errors="replace"))
    presses, odd = parse(lines)
    # A line is at most about 100 bytes, so a log this close to the limit has been cut at its start.
    return File(number, presses, odd, len(lines.encode("utf-8", errors="replace")) > FULL - 100, born, cut)


def same_computer(a, b):
    """Whether two files are copies of one log, taken at two times. Learner a is someone else on each computer."""
    if {who for who, _ in a.born} & {who for who, _ in b.born}:
        return bool(a.born & b.born)
    if [p.line for p in a.presses] == [p.line for p in b.presses]:
        return True
    first, last = max(a.presses[0].at, b.presses[0].at), min(a.presses[-1].at, b.presses[-1].at)
    in_a, in_b = ([p.line for p in f.presses if first < p.at < last] for f in (a, b))
    return len(in_a) >= 2 and in_a == in_b


def computers(files):
    """The files in groups, one per computer; a file without a press is left out."""
    groups = []
    for file in (f for f in files if f.presses):
        # A file can join two groups: a copy from between two others that share nothing with each other.
        same = [group for group in groups if any(same_computer(file, other) for other in group)]
        groups = [group for group in groups if group not in same] + [[f for group in same for f in group] + [file]]
    return sorted(groups, key=lambda group: min(f.number for f in group))


def merged(group):
    """One computer's presses, those in several copies once. The same press twice in one second is two presses."""
    if len(group) == 1:
        return group[0].presses
    group = sorted(group, key=lambda f: f.presses[0].at)
    out = list(group[0].presses)
    have = Counter(p.line for p in out)
    for file in group[1:]:
        seen = Counter()
        for press in file.presses:
            seen[press.line] += 1
            if seen[press.line] > have[press.line]:
                have[press.line] += 1
                out.append(press)
    return sorted(out, key=lambda p: p.at)


# ---- what each person did at each step ----------------------------------------------------------

@dataclass(eq=False)
class Person:
    learner: str
    files: list
    number: int = 0
    touchpad: bool = False
    watched: tuple | None = None  # (lesson, step) of their first press in Watch, where each step is done for them.


@dataclass(eq=False)
class Use:
    """One person at one step, all their visits together."""
    person: Person
    lesson: int
    step: int
    info: Step | None
    seconds: int = 0
    breaks: int = 0
    refused: int = 0
    presses: list = field(default_factory=list)
    messages: list = field(default_factory=list)  # [message, how often in a row], in the order they came
    waited_for_hint: bool = False
    show_at_once: bool = False
    tried: bool = False     # They did something here themselves; in Watch the step is done for them.
    done: bool = False
    gave_up: bool = False   # The last thing they pressed in this lesson was here, and it did not take them on.
    stopped: bool = False   # They got here and pressed nothing more in this lesson.

    def count(self, event):
        return self.presses.count(event)

    @property
    def reasons(self):
        """Why we call them stuck here; empty when they weren't."""
        if not self.tried:
            return []
        out = []
        if self.info and self.seconds > SLOW * self.info.usual:
            out.append("over three times the usual time")
        if self.refused >= REFUSED:
            out.append(f"Next refused {self.refused} times")
        if self.count("show"):
            out.append("Show me")
        if self.gave_up:
            out.append("gave up here")
        return out

    @property
    def stuck(self):
        return bool(self.reasons)

    @property
    def lost(self):
        """Seconds over the usual time."""
        return max(0, self.seconds - (self.info.usual if self.info else 0))

    def hear(self, message):
        if self.messages and self.messages[-1][0] == message:
            self.messages[-1][1] += 1
        else:
            self.messages.append([message, 1])

    def guesses(self):
        """[(kind, message or None)]: what the pattern of presses may mean."""
        out, often = [], Counter()
        for message, times in self.messages:
            often[message] += times
        out += [("message", message) for message, times in often.items() if times >= SAME]
        if self.waited_for_hint:
            out.append(("instruction", None))
        if self.show_at_once:
            out.append(("hard", None))
        if any(wrong_place(message) for message in often):
            out.append(("place", None))
        if any(message.startswith(UNDID_TOO_MUCH) for message in often):
            out.append(("undo", None))
        if self.count("again"):
            out.append(("again", None))
        return out


def wrong_place(message):
    if message.startswith(UNDID_TOO_MUCH):
        return False
    return message.startswith(WRONG_PLACE) or bool(TOO_MANY.match(message) or SIDE_OFF.match(message)) or "Undo arrow" in message


def whole_message(said, info):
    """The log cuts a message short. The lesson has its own ones whole; others get three dots."""
    if len(said) < CUT - 1 or said.endswith("…"):
        return said
    known = {m for m in (info.says if info else []) if m.startswith(said)}
    if len(known) == 1:
        return known.pop()
    return said if said.endswith((".", "?", "!")) else said + "…"


def _outcome(press, later, course):
    """Fills in whether the press took them on. `later` is the same person's next press, if there is one."""
    if press.event == "done":
        press.moved = True
    elif press.event == "check":
        press.refused = True
    elif press.event == "next":
        # Without a message Next went on, unless their next press is on the same step. After the last step the lesson is
        # over but its number stays; then only the buttons that are gone by then tell.
        last = (press.lesson, press.step + 1) not in course
        stayed = later is not None and later.place == press.place and (later.event in WORK - {"back"} if last else later.event not in ("start", "pick"))
        press.refused = bool(press.said) or stayed
        press.moved = not press.refused


def follow(presses, files, course, people, uses, cut=False):
    """Goes along one computer's presses; adds to `people` and to `uses`, {(Person, lesson, step): Use}.
    With `cut` the end is missing, so the last press says nothing about where they stopped."""
    now = {}                # Learner -> Person.
    last = where = None     # The press before, and the step it left them on.
    ends, finished = {}, set()
    # How the view is moved, and Watch, stay when someone new is added; going back to someone brings back their own way.
    touchpad = watching = False
    ways = {}               # Person -> whether they were in Watch.
    for i, press in enumerate(presses):
        # An id is given out again once its owner is removed.
        if press.who not in now or (press.event == "add" and last is not None and last.who != press.who):
            now[press.who] = Person(press.who, files)
            people.append(now[press.who])
        person = now[press.who]
        later = presses[i + 1] if i + 1 < len(presses) and presses[i + 1].who == press.who else None
        _outcome(press, later, course)
        if press.event in ("mouse", "touchpad"):
            touchpad = press.event == "touchpad"
        if press.event in ("watch", "try"):
            watching = press.event == "watch"
        elif press.event == "mode":
            watching = not watching
        elif press.event == "learner":
            watching = ways.get(person, watching)
        person.touchpad, ways[person] = touchpad, watching
        if press.place is None:
            last, where = press, None
            continue
        info = course.get(press.place)
        use = uses.setdefault((person, *press.place), Use(person, press.lesson, press.step, info))
        # Time counts only when we know they were on this step all along: not across two lessons, two people,
        # or a while with the log off.
        stayed = last is not None and last.who == press.who and where == press.place
        gap = max(0, press.at - last.at) if stayed else 0
        away = gap > PAUSE
        if away:
            use.breaks += 1
            gap = 0
        use.seconds += gap
        if press.event in WORK:
            if press.event == "hint" and stayed and gap >= LONG_WAIT and not use.refused and not use.count("hint") and not use.count("show"):
                use.waited_for_hint = True
            if press.event == "show" and stayed and not away and not use.presses and use.seconds <= AT_ONCE:
                use.show_at_once = True
            use.presses.append(press.event)
            use.tried = use.tried or not watching
            if watching and person.watched is None:
                person.watched = press.place
        use.refused += press.refused
        use.done = use.done or press.moved
        if press.said:
            message = whole_message(press.said, info)
            # Hint and Why? leave the last message where it was; only a new one counts.
            if press.event in ("next", "check", "show") or not use.messages or use.messages[-1][0] != message:
                use.hear(message)
        where = press.place
        if press.moved:
            where = (press.lesson, press.step + 1)
            if press.place in course and where not in course:
                finished.add((person, press.lesson))
        elif press.event == "back":
            where = (press.lesson, max(1, press.step - 1))
        ends[(person, press.lesson)] = (press, where)
        last = press
    for (person, lesson), (press, left_on) in ends.items():
        if (person, lesson) in finished or (cut and press is presses[-1]):
            continue
        if press.event in WORK and not press.moved and press.event != "back":
            uses[(person, *press.place)].gave_up = True
        elif left_on in course:
            uses.setdefault((person, *left_on), Use(person, *left_on, course[left_on])).stopped = True


# ---- a round ----------------------------------------------------------------------------------

@dataclass(eq=False)
class Result:
    """One step, everyone who tried it."""
    lesson: int
    step: int
    info: Step | None
    uses: list

    @property
    def key(self):
        """The same step in another round, where it may have another number."""
        return (self.info.lesson_id, self.info.id) if self.info else (self.lesson, self.step)

    @property
    def title(self):
        return self.info.title if self.info else "(not in these lessons)"

    @property
    def stuck(self):
        return [u for u in self.uses if u.stuck]

    @property
    def lost(self):
        return sum(u.lost for u in self.stuck)

    @property
    def median(self):
        return int(statistics.median(u.seconds for u in self.uses))

    @property
    def refused(self):
        return sum(u.refused for u in self.uses)

    @property
    def gave_up(self):
        return sum(u.gave_up for u in self.uses)

    def count(self, event):
        return sum(u.count(event) for u in self.uses)

    def guesses(self):
        """[(kind, message or None, how many people)], the most common first."""
        found = Counter(g for u in self.stuck for g in u.guesses())
        return [(kind, message, people) for (kind, message), people in found.most_common()]


class Round:
    """Everything a group of files holds."""

    def __init__(self, files, course):
        self.files, self.course = files, course
        people, uses = [], {}
        for group in computers(files):
            end = max(f.presses[-1].at for f in group)
            cut = all(f.cut for f in group if f.presses[-1].at == end)
            follow(merged(group), sorted(f.number for f in group), course, people, uses, cut)
        # Someone who only pressed Start, to set things up for others, isn't a learner.
        tried = {person for (person, _, _), use in uses.items() if use.presses}
        self.people = [p for p in people if p in tried]
        for number, person in enumerate(self.people, 1):
            person.number = number
        self.uses = sorted((u for u in uses.values() if u.person in tried), key=lambda u: (u.person.number, u.lesson, u.step))
        steps = {}
        for use in self.uses:
            if use.tried:
                steps.setdefault((use.lesson, use.step), []).append(use)
        self.results = [Result(lesson, step, course.get((lesson, step)), found) for (lesson, step), found in sorted(steps.items())]

    def ranked(self):
        """The steps where someone was stuck: first by how many people, then by the minutes they lost."""
        return sorted((r for r in self.results if r.stuck), key=lambda r: (-len(r.stuck), -r.lost, r.lesson, r.step))

    def of(self, person):
        return [u for u in self.uses if u.person is person]


def read_round(paths, course):
    return Round([read_file(path, number) for number, path in enumerate(paths, 1)], course)


def compare(before, after):
    """[(Result or None, Result or None)] for each step where someone was stuck in either round, the worst of the
    first round first; and how many other steps both rounds have."""
    old, new = ({r.key: r for r in one.results} for one in (before, after))
    keys = list(dict.fromkeys(r.key for r in before.ranked() + after.ranked()))
    others = sum(1 for key in old if key in new and key not in keys)
    return [(old.get(key), new.get(key)) for key in keys], others


def verdict(old, new):
    if old is None or new is None:
        return "only in one round"
    was, now = (len(r.stuck) / len(r.uses) for r in (old, new))
    if now != was:
        return "fewer stuck" if now < was else "more stuck"
    return "as many stuck"
