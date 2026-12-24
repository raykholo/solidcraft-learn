"""Makes a report from the logs people kept in Learn (Learners tab, Keep a log): the steps to fix first, and why.
python3 tools/log-report.py [learn.json ...] [--html report.html] [--before old.json ...]
Without a file: the setup of tools/learner-setup.sh, else SolidCraft's own. The logs are only read, and nothing leaves
this computer. --before takes the logs of an earlier round and puts the same steps side by side. When the lessons
changed since, --before-lessons names a folder with the lessons as they were: then a step is found under its new number.
docs/beginner-test.md says how to run a round."""
import argparse
import base64
import os
import sys
from html import escape
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools" / "lib"))
import learnlog  # noqa: E402

LESSONS = ROOT / "content" / "lessons"
PICTURES = ROOT / "plugin" / "learn" / "pictures" / "steps"
SETUPS = ["solidcraft-learn-pictures/data/solidcraft", "solidcraft-learn/data/solidcraft", "solidcraft"]
MOST = 5   # Steps to fix first.
TILE = 15  # Seconds one # stands for in the text report.

STUCK = f"Stuck means: over {learnlog.SLOW} times the usual time, Next (or Check) refused {learnlog.REFUSED} times, Show me pressed, or gave up there."
LOST = "Minutes lost are those over the usual time. The usual time is the step's part of the minutes the lesson says it takes."
FEW = "With a few people in each round, a difference of one person may be chance."
NO_GUESS = "No pattern we know. Look at the notes of whoever sat beside them."
GUESSES = {
    "message": "{who} saw “{message}” {same} times or more. Perhaps they did not understand the message.",
    "instruction": "{who} waited a minute or more and then pressed Hint. Perhaps the instruction is not clear.",
    "hard": "{who} pressed Show me at once. Perhaps the step looks too hard.",
    "place": "{who} got a message about a wrong place or a wrong shape. Perhaps it is not clear where to click, or what to draw.",
    "undo": "{who} went back too far with Undo. Perhaps the message does not say when to stop.",
    "again": "{who} pressed Start over. Perhaps it is not clear how to repair a try.",
}


# ---- words both reports use ---------------------------------------------------------------------

def clock(seconds):
    return f"{seconds // 60}:{seconds % 60:02}"


def counted(n, one, many):
    return f"{n} {one if n == 1 else many}"


def persons(n):
    return counted(n, "person", "people")


def name(result):
    return f"Lesson {result.lesson}, step {result.step}: {result.title}"


def who(person):
    files = " and ".join(str(n) for n in person.files)
    return f"Person {person.number} (learner {person.learner}, {'file' if len(person.files) == 1 else 'files'} {files})"


def summary(round_):
    tried, stuck = len(round_.results), len(round_.ranked())
    return f"{persons(len(round_.people))}, {counted(len(round_.files), 'file', 'files')}. {counted(tried, 'step', 'steps')} tried; someone was stuck at {stuck}."


def remarks(round_):
    out = []
    for file in round_.files:
        if not file.presses:
            out.append(f"File {file.number} has no log in it. The log is off until someone presses Keep a log in the Learners tab.")
        if file.odd:
            out.append(f"File {file.number}: {counted(file.odd, 'line', 'lines')} we can't read, left out.")
        if file.full:
            out.append(f"File {file.number}: the log was full, so its oldest lines may be gone.")
        if file.cut:
            out.append(f"File {file.number} is cut off, so we don't know how it went on.")
    if any(message == learnlog.MERGED for use in round_.uses for message, _ in use.messages):
        out.append(f"“{learnlog.MERGED}” can also mean a shape too many, or too little or too much material: the log writes them all the same way.")
    unknown = [r for r in round_.results if r.info is None]
    if unknown:
        out.append(f"{counted(len(unknown), 'step is', 'steps are')} not in these lessons: the log is from another version of Learn.")
    return out


def reasons(result):
    return [f"Person {u.person.number}: {', '.join(u.reasons)}" for u in result.stuck]


def messages(result):
    return [f"Person {u.person.number}: " + ", then ".join(f"“{m}”" + (f" ×{n}" if n > 1 else "") for m, n in u.messages) for u in result.uses if u.messages]


def guesses(result):
    return [GUESSES[kind].format(who=persons(n), message=message, same=learnlog.SAME) for kind, message, n in result.guesses()] or [NO_GUESS]


def on_touchpad(result):
    """What the step says to someone with a touchpad, if one of those stuck here had one."""
    return result.info.touchpad if result.info and any(u.person.touchpad for u in result.stuck) else ""


def pictures(result):
    """(dark, light): the step's picture files, None where there is none."""
    if not result.info:
        return None, None
    files = (PICTURES / result.info.lesson_id / (result.info.id + end) for end in (".png", ".light.png"))
    return tuple(f if f.is_file() else None for f in files)


def lessons_of(round_, person):
    """[(lesson, its steps)] in the order of the lessons, steps where nothing was pressed left out."""
    found = {}
    for use in round_.of(person):
        if use.presses:
            found.setdefault(use.lesson, []).append(use)
    return list(found.items())


def mark(use):
    return "!" if use.stuck else "" if use.tried else "w"


def ending(round_, person):
    """Where they left lessons unfinished, and what else the strip can't show."""
    out = []
    for use in round_.of(person):
        if use.gave_up:
            out.append(f"Gave up at lesson {use.lesson}, step {use.step}.")
        elif use.stopped:
            out.append(f"Got to lesson {use.lesson}, step {use.step}, and pressed nothing more there.")
    away = sum(u.breaks for u in round_.of(person))
    if away:
        out.append(f"{counted(away, 'break', 'breaks')} of over {learnlog.PAUSE // 60} minutes, not counted.")
    if person.watched:
        out.append(f"In Watch from lesson {person.watched[0]}, step {person.watched[1]}. Steps done for them there don't count as tried.")
    return out


# Heading, and the number in a Result: the same columns in both reports.
COLUMNS = [
    ("People", lambda r: len(r.uses)),
    ("Stuck", lambda r: len(r.stuck)),
    ("Median", lambda r: clock(r.median)),
    ("Usual", lambda r: clock(r.info.usual) if r.info else "-"),
    ("Refused", lambda r: r.refused),
    ("Hint", lambda r: r.count("hint")),
    ("Why?", lambda r: r.count("why")),
    ("Show me", lambda r: r.count("show")),
    ("Back", lambda r: r.count("back")),
    ("Gave up", lambda r: r.gave_up),
]


def one_round(result):
    if result is None:
        return "not tried"
    return f"stuck {len(result.stuck)} of {len(result.uses)}, median {clock(result.median)}, refused {result.refused}, Hint {result.count('hint')}, Show me {result.count('show')}, gave up {result.gave_up}"


def pair_name(old, new):
    if old and new and (old.lesson, old.step) != (new.lesson, new.step):
        return f"{name(new)} (was lesson {old.lesson}, step {old.step})"
    return name(new or old)


# ---- text -------------------------------------------------------------------------------------

def text_report(round_, before=None):
    out = ["Learn: where people got stuck", summary(round_), STUCK, LOST, *remarks(round_)]
    if before:
        pairs, others = learnlog.compare(before, round_)
        out += ["", "BEFORE AND AFTER", "", f"Before: {summary(before)}", *remarks(before), f"After: {summary(round_)}", FEW]
        for old, new in pairs:
            out += ["", pair_name(old, new), f"   before: {one_round(old)}", f"   after:  {one_round(new)}", f"   {learnlog.verdict(old, new)}"]
        out += ["", f"Tried in both rounds, with nobody stuck: {counted(others, 'step', 'steps')}."]

    ranked = round_.ranked()
    out += ["", "FIX THESE FIRST"]
    if not ranked:
        out += ["", "Nobody was stuck."]
    for place, result in enumerate(ranked[:MOST], 1):
        out += ["", f"{place}. {name(result)}", f"   Stuck: {len(result.stuck)} of {persons(len(result.uses))}, {clock(result.lost)} lost"]
        out += [f"      {line}" for line in reasons(result)]
        if result.info:
            out.append(f"   The step says: {result.info.goal}".rstrip())
            out += [f"      - {line}" for line in result.info.do]
        if on_touchpad(result):
            out.append(f"      On a touchpad: {on_touchpad(result)}")
        picture = next((p for p in pictures(result) if p), None)
        if picture:
            out.append(f"   Picture: {picture.relative_to(ROOT).as_posix()}")
        if messages(result):
            out.append("   They saw:")
            out += [f"      {line}" for line in messages(result)]
        out.append("   Our guess:")
        out += [f"      {line}" for line in guesses(result)]
    if len(ranked) > MOST:
        out += ["", "Also stuck: " + "; ".join(f"{r.lesson}.{r.step} {r.title} ({persons(len(r.stuck))}, {clock(r.lost)} lost)" for r in ranked[MOST:])]

    out += ["", f"TIME ON EACH STEP (one # is {TILE} seconds, ! is a step where they were stuck, w one done for them in Watch)"]
    for person in round_.people:
        out += ["", who(person)]
        for lesson, uses in lessons_of(round_, person):
            strip = "  ".join(f"{u.step}{mark(u)} {'#' * ((u.seconds + TILE - 1) // TILE) or '.'}" for u in uses)
            out.append(f"   Lesson {lesson}, {clock(sum(u.seconds for u in uses))}:  {strip}")
        out += [f"   {line}" for line in ending(round_, person)]

    out += ["", "ALL STEPS", "", "  ".join([f"{'Step':6}", *(f"{head:>7}" for head, _ in COLUMNS), "Title"])]
    for r in round_.results:
        out.append("  ".join([f"{f'{r.lesson}.{r.step}':6}", *(f"{value(r):>7}" for _, value in COLUMNS), r.title]))
    return "\n".join(out) + "\n"


# ---- one HTML page ----------------------------------------------------------------------------

# Dark only on a screen: on paper the page is always light, and a stuck step has a mark and a frame besides its color.
STYLE = """
:root { color-scheme: light; --page: #ffffff; --ink: #191919; --soft: #666666; --line: #e7e7e7; --axis: #c2c2c2; --step: #257de0; --stuck: #f47230; --box: #f9f9f9; }
@media screen and (prefers-color-scheme: dark) {
  :root { color-scheme: dark; --page: #191919; --ink: #efefef; --soft: #9c9c9c; --line: #303030; --axis: #474747; --step: #338ced; --stuck: #e76624; --box: #222222; }
}
* { box-sizing: border-box; }
body { margin: 0 auto; max-width: 62rem; padding: 1.5rem 1rem 3rem; background: var(--page); color: var(--ink); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; overflow-wrap: anywhere; }
h1 { font-size: 1.6rem; line-height: 1.25; margin: 0 0 .5rem; }
h2 { font-size: 1.25rem; margin: 2.5rem 0 .75rem; }
h3 { font-size: 1.05rem; margin: 0 0 .25rem; }
p { margin: .25rem 0; }
ul { margin: .25rem 0; padding-left: 1.25rem; }
.soft { color: var(--soft); }
.fix { border: 1px solid var(--line); background: var(--box); border-radius: 8px; padding: 1rem; margin: 0 0 1rem; display: flex; flex-wrap: wrap; gap: 1rem 1.5rem; }
.fix > div { flex: 1 1 20rem; min-width: 0; }
.fix > .picture { flex: 0 1 18rem; }
.fix img { display: block; max-width: 100%; height: auto; border: 1px solid var(--line); border-radius: 4px; }
.fix h4 { font-size: .9rem; margin: .75rem 0 0; }
.person { margin: 0 0 1.5rem; }
.row { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr) 3.5rem; gap: .5rem; align-items: center; margin: .35rem 0; font-variant-numeric: tabular-nums; }
.row > :last-child { text-align: right; }
.strip { display: flex; gap: 2px; height: 22px; }
.strip span { flex: none; min-width: 3px; background: var(--step); color: #ffffff; font-size: .75rem; line-height: 22px; text-align: center; white-space: nowrap; }
.strip .stuck { background: var(--stuck); color: #0b0b0b; font-weight: 700; }
.strip .watched { background: var(--axis); color: var(--ink); }
.strip span:last-child { border-radius: 0 4px 4px 0; }
.axis { position: relative; height: 1.4rem; border-top: 1px solid var(--axis); color: var(--soft); font-size: .75rem; }
.axis span { position: absolute; top: 0; padding-left: 3px; border-left: 1px solid var(--axis); }
.key i { display: inline-block; width: .8rem; height: .8rem; margin: 0 .3rem 0 0; vertical-align: -1px; background: var(--step); }
.key i.stuck { background: var(--stuck); }
.key i.watched { background: var(--axis); }
.wide { overflow-x: auto; }
table { border-collapse: collapse; font-size: .9rem; font-variant-numeric: tabular-nums; overflow-wrap: normal; }
th, td { padding: .3rem .4rem; border-bottom: 1px solid var(--line); text-align: right; vertical-align: top; }
th { color: var(--soft); font-weight: 600; }
th.left, td.left { text-align: left; }
td:first-child { min-width: 8rem; }
@media print {
  body { max-width: none; padding: 0; font-size: 10.5pt; }
  h2, h3 { break-after: avoid; }
  .fix, .person, tr { break-inside: avoid; }
  .wide { overflow: visible; }
  table { font-size: 8.5pt; }
  .strip span, .key i { print-color-adjust: exact; -webkit-print-color-adjust: exact; outline: 1px solid #666666; outline-offset: -1px; }
  .strip .stuck, .key i.stuck { outline: 2px solid #000000; outline-offset: -2px; }
}
"""


def bullets(lines):
    return "<ul>" + "".join(f"<li>{escape(line)}</li>" for line in lines) + "</ul>" if lines else ""


def paragraphs(lines, kind=""):
    return "".join(f"<p{kind}>{escape(line)}</p>" for line in lines)


def data(file):
    return "data:image/png;base64," + base64.b64encode(file.read_bytes()).decode("ascii")


def picture_html(result):
    dark, light = pictures(result)
    if not dark and not light:
        return ""
    source = f'<source media="screen and (prefers-color-scheme: dark)" srcset="{data(dark)}">' if dark and light else ""
    return f'<div class="picture"><picture>{source}<img src="{data(light or dark)}" alt="The picture people see at this step"></picture></div>'


def fix_html(place, result):
    says = ""
    if result.info:
        says = f"<h4>The step says</h4>{paragraphs([result.info.goal] if result.info.goal else [])}{bullets(result.info.do)}"
    if on_touchpad(result):
        says += f"<p>On a touchpad: {escape(on_touchpad(result))}</p>"
    saw = f"<h4>What people saw, in this order</h4>{bullets(messages(result))}" if messages(result) else ""
    return (f'<section class="fix"><div><h3>{place}. {escape(name(result))}</h3>'
            f"<p><strong>{len(result.stuck)} of {persons(len(result.uses))} stuck, {clock(result.lost)} lost</strong></p>"
            f"{bullets(reasons(result))}{says}{saw}<h4>Our guess</h4>{bullets(guesses(result))}</div>{picture_html(result)}</section>")


def axis_html(longest):
    """Minutes under the strips, at most eight marks."""
    every = next((m for m in (1, 2, 5, 10, 15, 30, 60) if longest <= m * 60 * 8), 120)
    marks = range(0, longest // 60 + 1, every)
    # The last mark's words would run out of the strip.
    return "".join(f'<span style="left:{m * 6000 / longest:.2f}%">{m}{" min" if m == 0 else ""}</span>' for m in marks if m * 60 <= longest * 0.96)


def strips_html(round_):
    rows = {p: lessons_of(round_, p) for p in round_.people}
    longest = max((sum(u.seconds for u in uses) for lessons in rows.values() for _, uses in lessons), default=0)
    if not longest:
        return "<p>No time to show.</p>"
    out = ['<p class="key"><i></i>a step, with its number &nbsp; <i class="stuck"></i>! a step where they were stuck &nbsp; <i class="watched"></i>w a step done for them in Watch. All strips have the same scale. Point at a step to see its time.</p>']
    for person, lessons in rows.items():
        out.append(f'<div class="person"><h3>{escape(who(person))}</h3>')
        for lesson, uses in lessons:
            pieces = []
            for u in uses:
                share = u.seconds * 100 / longest
                label = f"{u.step}{mark(u)}"
                kind = {"!": " class=stuck", "w": " class=watched"}.get(mark(u), "")
                tip = f"Step {u.step}{': ' + u.info.title if u.info else ''}, {clock(u.seconds)}" + (f" ({', '.join(u.reasons)})" if u.stuck else "")
                # The gaps between the steps come out of their widths; a number stands only where it fits.
                pieces.append(f'<span{kind} style="width:calc({share:.2f}% - 2px)" title="{escape(tip)}">{label if share >= 4 else ""}</span>')
            out.append(f'<div class="row"><span>Lesson {lesson}</span><div class="strip">{"".join(pieces)}</div><span>{clock(sum(u.seconds for u in uses))}</span></div>')
        out.append(f'<div class="row"><span></span><div class="axis">{axis_html(longest)}</div><span></span></div>')
        stuck = [f"{u.lesson}.{u.step} ({clock(u.seconds)})" for _, uses in lessons for u in uses if u.stuck]
        out.append(paragraphs((["Stuck at " + ", ".join(stuck) + "."] if stuck else []) + ending(round_, person)) + "</div>")
    return "".join(out)


def table_html(round_):
    head = '<th class="left">Step</th>' + "".join(f"<th>{escape(h)}</th>" for h, _ in COLUMNS)
    rows = "".join(f'<tr><td class="left">{r.lesson}.{r.step} {escape(r.title)}</td>' + "".join(f"<td>{escape(str(value(r)))}</td>" for _, value in COLUMNS) + "</tr>" for r in round_.results)
    return f'<div class="wide"><table><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>'


def compare_html(before, after):
    pairs, others = learnlog.compare(before, after)
    parts = [
        ("Stuck", lambda r: f"{len(r.stuck)} of {len(r.uses)}"),
        ("Median", lambda r: clock(r.median)),
        ("Refused", lambda r: r.refused),
        ("Hint", lambda r: r.count("hint")),
        ("Show me", lambda r: r.count("show")),
        ("Gave up", lambda r: r.gave_up),
    ]
    head = "".join(f"<th>{label}<br>before</th><th>{label}<br>after</th>" for label, _ in parts)
    rows = ""
    for old, new in pairs:
        cells = "".join(f"<td>{value(old) if old else '-'}</td><td>{value(new) if new else '-'}</td>" for _, value in parts)
        rows += f'<tr><td class="left">{escape(pair_name(old, new))}</td>{cells}<td class="left">{learnlog.verdict(old, new)}</td></tr>'
    table = f'<div class="wide"><table><thead><tr><th class="left">Step</th>{head}<th class="left">Result</th></tr></thead><tbody>{rows}</tbody></table></div>' if pairs else ""
    return (f"<h2>Before and after</h2>{paragraphs([f'Before: {summary(before)}', *remarks(before), f'After: {summary(after)}', FEW])}{table}"
            f"<p>Tried in both rounds, with nobody stuck: {counted(others, 'step', 'steps')}.</p>")


def html_report(round_, before=None):
    ranked = round_.ranked()
    fixes = "".join(fix_html(place, r) for place, r in enumerate(ranked[:MOST], 1)) or "<p>Nobody was stuck.</p>"
    if len(ranked) > MOST:
        fixes += "<h3>Also stuck</h3>" + bullets(f"{name(r)} ({persons(len(r.stuck))}, {clock(r.lost)} lost)" for r in ranked[MOST:])
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Learn: where people got stuck</title>
<style>{STYLE}</style>
</head>
<body>
<h1>Learn: where people got stuck</h1>
<p><strong>{escape(summary(round_))}</strong></p>
{paragraphs([STUCK, LOST, *remarks(round_)], ' class="soft"')}
{compare_html(before, round_) if before else ''}
<h2>Fix these first</h2>
{fixes}
<h2>Time on each step</h2>
{strips_html(round_)}
<h2>All steps</h2>
{table_html(round_)}
</body>
</html>
"""


# ---- the command ------------------------------------------------------------------------------

def kept_here():
    """The first log kept on this computer: the setups of learner-setup.sh, then SolidCraft's own."""
    home = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    places = [Path(home) / setup / "plugin-user-data" / "learn.json" for setup in SETUPS]
    for place in places:
        if place.is_file() and learnlog.read_file(place).presses:
            return [place]
    sys.exit("No log found on this computer. It is off until someone presses Keep a log in the Learners tab. Looked for:\n" + "\n".join(f"  {p}" for p in places))


def main(argv=None):
    parser = argparse.ArgumentParser(description="Where people got stuck in the lessons, from the logs they kept in Learn.")
    parser.add_argument("files", nargs="*", metavar="learn.json", help="the logs; without one, the log on this computer")
    parser.add_argument("--before", nargs="+", metavar="FILE", help="the logs of an earlier round, to compare with")
    parser.add_argument("--html", metavar="FILE", help="write the report as one HTML page")
    parser.add_argument("--lessons", metavar="FOLDER", default=LESSONS, help="the lessons people had (default: this repository's)")
    parser.add_argument("--before-lessons", metavar="FOLDER", help="the lessons of the earlier round, if they were others")
    args = parser.parse_args(argv)
    files = args.files or kept_here()
    if args.html and any(Path(args.html).resolve() == Path(f).resolve() for f in [*files, *(args.before or [])]):
        parser.error("--html names one of the logs; choose another file for the report")
    # The report says "learner a, file 2": which file that is stands only here, since a file may be called after someone.
    if len(files) > 1 or not args.files:
        for number, file in enumerate(files, 1):
            print(f"file {number}: {file}", file=sys.stderr)
    for number, file in enumerate(args.before or [], 1):
        print(f"before, file {number}: {file}", file=sys.stderr)
    try:
        course = learnlog.load_course(args.lessons)
        round_ = learnlog.read_round(files, course)
        old_course = learnlog.load_course(args.before_lessons) if args.before_lessons else course
        before = learnlog.read_round(args.before, old_course) if args.before else None
    except OSError as error:
        sys.exit(f"Can't read {error.filename}: {error.strerror}")
    for folder, found in ((args.lessons, course), (args.before_lessons, old_course)):
        if not found:
            sys.exit(f"No lessons in {folder or args.lessons}.")
    if args.html:
        try:
            Path(args.html).write_text(html_report(round_, before), encoding="utf-8")
        except OSError as error:
            sys.exit(f"Can't write {args.html}: {error.strerror}")
        print(f"Wrote {args.html}")
    else:
        sys.stdout.reconfigure(encoding="utf-8")
        print(text_report(round_, before), end="")


if __name__ == "__main__":
    main()
