"""Prints the log someone kept in Learn (Learners tab, Keep a log) as a table: each press, and how long each step took.
python3 tools/log-table.py [learn.json]
Without a file: the setup of tools/learner-setup.sh, else SolidCraft's own. The file is only read."""
import json
import os
import sys
import time

PLACES = ["~/.local/share/solidcraft-learn/data/solidcraft", "~/.local/share/solidcraft"]
PAUSE = 600  # Longer than this between two presses, and they were away: it doesn't count as work.


def table(text):
    rows = []
    for line in text.splitlines():
        press, _, said = line.partition("|")
        at, who, place, event = (press.split(" ") + [""] * 4)[:4]
        lesson, _, step = place.partition(".")
        if at.isdigit():
            rows.append((at, who, "" if lesson == "-" else lesson, step, event, said))
    spent, asked, out, last = {}, {}, [], None
    for at, who, lesson, step, event, said in rows:
        at = int(at)
        gap = at - last if last is not None and at >= last else 0
        last = at
        key = (who, lesson, step)
        if lesson:
            spent[key] = spent.get(key, 0) + (gap if gap <= PAUSE else 0)
            asked.setdefault(key, []).append(event)
        wait = f"+{gap // 60}:{gap % 60:02}" if gap <= PAUSE else "(break)"
        out.append(f"{time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(at))}  {wait:>8}  {who:2}  {('lesson ' + lesson + ' step ' + step) if lesson else '':18}  {event:9}  {said}".rstrip())
    out += ["", "Time on each step, longest first:"]
    for (who, lesson, step), s in sorted(spent.items(), key=lambda kv: -kv[1]):
        help_ = [e for e in asked[(who, lesson, step)] if e in ("check", "hint", "show", "why", "back", "again")]
        out.append(f"{s // 60:4}:{s % 60:02}  {who:2}  lesson {lesson} step {step}" + (f"   ({', '.join(help_)})" if help_ else ""))
    return "\n".join(out)


def main():
    files = sys.argv[1:2] or [os.path.expanduser(p) + "/plugin-user-data/learn.json" for p in PLACES]
    name = next((f for f in files if os.path.exists(f)), None)
    if not name:
        sys.exit("No learn.json found: " + ", ".join(files))
    log = json.load(open(name, encoding="utf-8")).get("log")
    print(table(log) if log else f"No log in {name}. It is off until someone presses Keep a log in the Learners tab.")


if __name__ == "__main__":
    main()
