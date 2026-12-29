#!/usr/bin/env bash
# Sets up SolidCraft and Learn for someone else on this Linux computer, in your own account but apart
# from your own SolidCraft: one app-menu entry, "SolidCraft Learn", with its own settings, plugins and
# designs folder. They click it and press Start. No password needed; nothing outside these places is touched:
#   ~/.local/share/solidcraft-learn/                          the program, its settings and caches
#   ~/.local/share/applications/solidcraft-learn.desktop      the app-menu entry
#   <Documents>/SolidCraft Learn/                             their designs
#
#   learner-setup.sh install [learn.zip]     (without a zip: the latest Learn release)
#   learner-setup.sh update [learn.zip]      newer SolidCraft and Learn; settings, designs and progress stay
#   learner-setup.sh update --layout         the same, and the first-start layout again (see below)
#   learner-setup.sh new-learner             hands the computer to someone new; everyone else's progress stays
#   learner-setup.sh check                   says what is there: versions, who is learning, free space
#   learner-setup.sh remove [--designs]      removes it all; designs stay unless you add --designs
#
# With --pictures as the first word, all of these set up "SolidCraft Learn (pictures)" instead, in a folder of its
# own beside the one above: our own build of SolidCraft, whose lessons can show pictures.
#   learner-setup.sh switch [learn.zip]      puts that build into the plain setup; designs and progress stay
#
# Set it up for someone, step by step (about five minutes; most of it is the 215 MB download):
#   1. Open a terminal and paste these two lines:
#        curl -fsSLO https://raw.githubusercontent.com/raykholo/solidcraft-learn/main/tools/learner-setup.sh
#        bash learner-setup.sh install
#      You see "Downloading SolidCraft", "Installing Learn", six lines that start with "ok", a few about what is there, and "Done."
#      If it stops instead, the last line says why, and nothing is left behind.
#   2. Open the app menu and type "learn". You see SolidCraft Learn: an orange cube with a green check mark. Click it.
#      Not there yet? Log out and in once.
#   3. SolidCraft opens over the whole screen on an empty design: three orange squares in the middle, and
#      on the left the Browser, folded, and a wide box called "Plugin - SolidCraft ..." with the tab Lesson.
#      Nothing pops up.
#      With pictures the box shows a gray pot and a blue Start button; without, it says "No rows yet." Both are right.
#   4. Press Start. With pictures the box now asks whether they use a mouse or a touchpad. Give them the chair here.
#   5. Give them a mouse with a wheel if you can: lesson 1 has them turn, move and zoom the view. A touchpad works too.
# Later: they open SolidCraft Learn again and press Start; it goes on where they stopped. Their designs are
# meant to go in the folder "SolidCraft Learn" in Documents. Your own SolidCraft shows none of this.
# Tried on a virtual screen only: the menu entry (step 2) and the save window still need a look on a real one,
# so do steps 1 to 4 yourself, and save once, before they come.
# A newer Learn: close their window, then paste these two lines. Press Start afterward; it goes on where they were.
#        curl -fsSLO https://raw.githubusercontent.com/raykholo/solidcraft-learn/main/tools/learner-setup.sh
#        bash learner-setup.sh update
# An update that stops partway leaves the version from before; run it again.
# The first start gets a wide lessons column, the Browser folded, no donate or Discord buttons, and on a very
# high-resolution screen larger text. A setup that was started before keeps its own layout; "update --layout"
# puts this one back, and keeps a copy of the old settings (app.ron) in the folder "backups" of the setup.
# Someone else after them: close the window, then  bash learner-setup.sh new-learner
# It copies everything to "backups" first, moves unsaved designs there (saved designs aren't touched), and adds
# a learner called "New learner". The Learners tab switches back.
# When they're done: close the window, then  bash learner-setup.sh remove   (the backups go too)
set -euo pipefail

data=${XDG_DATA_HOME:-$HOME/.local/share}
if [ "${1:-}" = --pictures ]; then shift; id=solidcraft-learn-pictures title="SolidCraft Learn (pictures)" edition=pictures
else id=solidcraft-learn title="SolidCraft Learn" edition=plain; fi
home=$data/$id
entry=$data/applications/$id.desktop
mark=$home/.made-by-learner-setup
# A setup that was switched stays on our build.
say() { printf '%s\n' "$*"; }
die() { printf 'learner-setup: %s\n' "$*" >&2; exit 1; }
running() {
  command -v pgrep >/dev/null || die "needs pgrep"
  local d
  # Both names of the folder: start.sh runs the app by its real path.
  for d in "$home" "$(readlink -f "$home")"; do
    d=$(printf '%s' "$d" | sed 's/[][\.*^$+?(){}|]/\\&/g')
    ! pgrep -u "$(id -u)" -f "^$d/app/bin/solidcraft( |\$)" >/dev/null || return 0
  done
  return 1
}
# roll_back <home>: an update keeps what it replaces in <home>/undo until it is through. Puts that back.
# start.sh carries a copy, so this has to stay plain sh.
roll_back() {
  [ ! -d "$1/undo/app" ] || { rm -rf -- "$1/app" && mv "$1/undo/app" "$1/app"; }
  [ ! -d "$1/undo/plugins" ] || { rm -rf -- "$1/data/solidcraft/plugins" && mv "$1/undo/plugins" "$1/data/solidcraft/plugins"; }
  [ ! -f "$1/undo/edition" ] || mv "$1/undo/edition" "$1/.edition"
  rm -rf -- "$1/undo"
}
updating() { kill -0 "$(cat "$home/undo/pid" 2>/dev/null)" 2>/dev/null; }
# An update that was killed: put the version from before back before reading what is here.
case ${1:-} in
  update|switch|new-learner)
    if [ -f "$mark" ] && [ -d "$home/undo" ] && ! updating && ! running; then
      say "The last update stopped partway; putting the version from before back."
      roll_back "$home"
    fi ;;
esac
[ ! -f "$home/.edition" ] || edition=$(cat "$home/.edition")
[ "${1:-}" != switch ] || edition=pictures
if [ "$edition" = pictures ]; then
  # Our build and the Learn made for it, named here: neither is the latest release of its page.
  VERSION=0.69.0-learn.9
  sum=73c2169375203e596550aa64ab7a5a8227be73d358f51d45f88673b6740091be  # of its .tar.gz: that page has no SHA256SUMS.txt
  app_from=https://github.com/raykholo/solidcraft/releases/download/v$VERSION
  learn_from=https://github.com/raykholo/solidcraft-learn/releases/download/v${LEARN_VERSION:-0.2.10}/learn.zip
else
  VERSION=${SOLIDCRAFT_VERSION:-0.69.2}
  app_from=https://github.com/tangency-labs/solidcraft/releases/download/v$VERSION
  learn_from=https://github.com/raykholo/solidcraft-learn/releases/latest/download/learn.zip
fi
docs=$(xdg-user-dir DOCUMENTS 2>/dev/null || true)
if [ -z "$docs" ] || [ "${docs%/}" = "$HOME" ]; then docs=$HOME/Documents; fi
designs="$docs/$title"
name=solidcraft-$VERSION-linux-x86_64
# For the tests: everything comes from this folder instead of GitHub.
case ${LEARNER_SETUP_SOURCE:-} in file://*) app_from=$LEARNER_SETUP_SOURCE learn_from=$LEARNER_SETUP_SOURCE/learn.zip ;; esac

# needs [only learn]: what an install or an update can't do without
needs() {
  [ "$(uname -m)" = x86_64 ] || die "this computer is $(uname -m); only x86_64 is supported"
  local t free
  for t in curl tar sha256sum python3 pgrep; do command -v "$t" >/dev/null || die "needs $t"; done
  mkdir -p "$data"
  free=$(df -Pk "$data" | awk 'NR==2{print int($4/1024)}')
  if [ -n "${1:-}" ]; then
    [ "$free" -ge 200 ] || die "needs 200 MB free for this; there is $free MB"
  else
    [ "$free" -ge 2000 ] || die "needs 2 GB free for this (the setup keeps about 0.6 GB); there is $free MB"
  fi
}

# get_app <empty folder>: SolidCraft $VERSION, checked, as <folder>/$name
get_app() {
  say "Downloading SolidCraft $VERSION (about 215 MB)..."
  curl -fsSL --retry 3 -o "$1/$name.tar.gz" "$app_from/$name.tar.gz"
  if [ "$edition" = pictures ]; then printf '%s  %s\n' "$sum" "$name.tar.gz" > "$1/SHA256SUMS.txt"
  else curl -fsSL --retry 3 -o "$1/SHA256SUMS.txt" "$app_from/SHA256SUMS.txt"; fi
  (cd "$1" && grep " $name.tar.gz\$" SHA256SUMS.txt | sha256sum -c --quiet -) || die "the SolidCraft download is damaged"
  tar -xzf "$1/$name.tar.gz" -C "$1"
  rm -f "$1/$name/lib/solidcraft/SolidCraft.sym.gz"  # only for reading crash reports
  printf '%s\n' "$VERSION" > "$1/$name/.version"
}

get_learn() { curl -fsSL --retry 3 -o "$1" "$learn_from"; }

# put_learn <app folder> <learn.zip>: installs the package, over an older one if there is one
put_learn() {
  python3 -I - "$home" "$1" "$2" <<'PY'
import json, os, subprocess, sys
home, app, zip_ = sys.argv[1], sys.argv[2], os.path.abspath(sys.argv[3])
env = {**os.environ, "XDG_DATA_HOME": f"{home}/data", "XDG_CACHE_HOME": f"{home}/cache"}
script = [{"command": "plugin.install", "params": {"path": zip_, "replace": True, "approve": {"command_groups": [], "folders": []}}}, {"command": "plugin.list", "params": {}}]
r = subprocess.run([f"{app}/bin/solidcraft-cli", "run", "-", "--quiet", "--results", "--plugins-dir", f"{home}/data/solidcraft/plugins", "--keep-plugin-approvals"],
                   input=json.dumps(script), capture_output=True, text=True, env=env)
if r.returncode:
    sys.exit(f"installing Learn failed: {r.stderr.strip() or r.stdout[:600]}")
PY
}

# A screen sharp enough for larger text: every connected one is at least 3200 pixels wide.
# Anything that can't be read counts as no.
high_res() {
  local d w found=1
  for d in "${LEARNER_SETUP_DRM:-/sys/class/drm}"/card*-*; do
    [ "$(cat "$d/status" 2>/dev/null)" = connected ] || continue
    w=$(head -n 1 "$d/modes" 2>/dev/null) || return 1
    w=${w%%x*}
    case $w in ''|*[!0-9]*) return 1 ;; esac
    [ "$w" -ge 3200 ] || return 1
    found=0
  done
  return $found
}

# settings <app.ron> <new file>: writes <new file> with the first-start settings. An app.ron that is there keeps
# everything else, except the saved panel layout: SolidCraft only reads the column's width without one.
settings() {
  local big=no
  ! high_res || big=yes
  python3 -I - "$1" "$2" "$designs" "$big" <<'PY'
import json, os, re, sys
old, new, designs, big = sys.argv[1:]
# A wide lessons column with the Browser folded, and no links that lead away from the lesson.
look = {"browser_width": 400, "browser_collapsed": True, "show_donate_button": False, "show_discord_button": False}
if big == "yes":
    look["ui_scale"] = 1.25
if not os.path.exists(old):
    # The start of a settings file; SolidCraft fills in the rest. Their own designs folder, an empty design at the
    # start instead of the Home page (which has no room for the lessons), no notices or update offers in the
    # middle of a lesson, and a window that fills the screen.
    prefs = {"designs_folder": designs, "exports_folder": designs, "show_home_on_startup": False, "check_updates": False, "usage_statistics": False, **look}
    window = "(normal_geometry:(outer_position_pixels:None,scale_factor:1.0,inner_size_points:(x:1600.0,y:1000.0)),fullscreen:false,maximized:true)"
    with open(new, "w") as f:
        json.dump({"window": window, "solidcraft.prefs": json.dumps({"preferences": prefs}), "usage_statistics": json.dumps({"notice_ok": True})}, f, indent=4)
    sys.exit()
# app.ron is a map of strings in RON. Only the one string is rewritten; the rest stays byte for byte.
text = open(old, encoding="utf-8").read()
found = re.search(r'"solidcraft\.prefs"\s*:\s*(?:r(#*)"(.*?)"\1|"((?:\\.|[^"\\])*)")', text, re.S)
try:
    if found is None:
        raise ValueError
    if found[3] is None:
        inner = found[2]
    else:
        plain = {"n": "\n", "r": "\r", "t": "\t", "0": "\0", "\\": "\\", '"': '"', "'": "'"}
        def char(m):
            code = m[1] or m[2]
            return chr(int(code, 16)) if code else plain[m[3]]
        inner = re.sub(r"\\(?:u\{([0-9a-fA-F]+)\}|x([0-9a-fA-F]{2})|(.))", char, found[3], flags=re.S)
    saved = json.loads(inner)
    saved.setdefault("preferences", {}).update(look)
except (ValueError, KeyError, AttributeError, TypeError):
    sys.exit("learner-setup: couldn't read the settings in app.ron; the layout is as it was")
saved.pop("panel_layout", None)
quoted = json.dumps(saved, ensure_ascii=False).replace("\\", "\\\\").replace('"', '\\"')
with open(new, "w", encoding="utf-8") as f:
    f.write(text[:found.start()] + '"solidcraft.prefs": "' + quoted + '"' + text[found.end():])
PY
}

# A new, dated folder under backups/ (not made yet).
backup_name() {
  local b n=2
  b=$home/backups/$(date +%Y%m%d-%H%M%S)
  local base=$b
  while [ -e "$b" ]; do b=$base-$n; n=$((n + 1)); done
  printf '%s' "$b"
}

set_layout() {
  local ron=$home/data/solidcraft/app.ron b
  b=$(backup_name)
  mkdir -p "$b"
  [ ! -f "$ron" ] || cp -p -- "$ron" "$b/app.ron"
  rm -f -- "$ron.new"
  settings "$ron" "$ron.new" || die "updated, but the layout is unchanged"
  mv "$ron.new" "$ron"
  say "The layout is the first-start one again. The old settings are in $b"
}

write_start() {
  {
    cat <<'SH'
#!/bin/sh
# SolidCraft with its own settings, plugins and caches, next to any other SolidCraft on this account.
here=$(dirname "$(readlink -f "$0")")
# An update that was cut off (power loss, say) left what it was replacing in undo/.
SH
    declare -f roll_back
    cat <<'SH'
[ ! -d "$here/undo" ] || kill -0 "$(cat "$here/undo/pid" 2>/dev/null)" 2>/dev/null || roll_back "$here"
export XDG_DATA_HOME="$here/data" XDG_CACHE_HOME="$here/cache" SOLIDCRAFT_NO_TELEMETRY=1
exec "$here/app/bin/solidcraft" --new-instance "$@"
SH
  } > "$home/start.sh.new"
  chmod +x "$home/start.sh.new"
  mv "$home/start.sh.new" "$home/start.sh"
}

# The app-menu entry, with a picture of its own: two entries that look alike get mixed up.
write_entry() {
  cat > "$home/icon.svg" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
<rect x="12" y="12" width="232" height="232" rx="52" fill="#17324d"/>
<path d="M116 44 188 84 116 124 44 84Z" fill="#ffd58a"/>
<path d="M44 84 116 124 116 206 44 166Z" fill="#f2a541"/>
<path d="M188 84 116 124 116 206 188 166Z" fill="#c9772b"/>
<circle cx="184" cy="180" r="44" fill="#2fa36b" stroke="#17324d" stroke-width="10"/>
<path d="M164 181 179 196 205 166" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
SVG
  # The window tells the desktop it is SolidCraft. This gives it our picture in the taskbar, but only while no
  # other SolidCraft on this account has an entry that the window would be taken away from.
  local class="" d
  for d in "$data" /usr/local/share /usr/share; do
    [ ! -e "$d/applications/io.tangencylabs.solidcraft.desktop" ] || class=none
  done
  [ -n "$class" ] || class="StartupWMClass=io.tangencylabs.solidcraft"
  mkdir -p "$(dirname "$entry")"
  {
    cat <<DESKTOP
[Desktop Entry]
Type=Application
Name=$title
Comment=Learn to design your first 3D part
Exec="$home/start.sh"
Icon=$home/icon.svg
Categories=Graphics;Education;
Terminal=false
DESKTOP
    [ "$class" = none ] || printf '%s\n' "$class"
  } > "$entry"
}

update_all() {
  [ -f "$mark" ] || die "not set up here; run 'install' first"
  ! running || die "$title is open. Close it first."
  [ ! -d "$home/undo" ] || die "another update is running"
  local zip=${1:-} tmp=$home/download app=$home/app
  [ -z "$zip" ] || [ -f "$zip" ] || die "no such file: $zip"
  # The same SolidCraft: only Learn is new, a few MB.
  if [ "$(cat "$app/.version" 2>/dev/null)" = "$VERSION" ]; then needs "only learn"; else needs; fi
  trap 'roll_back "$home"; rm -rf -- "$home/download"; say "Update failed; the version from before is still there."' EXIT
  rm -rf -- "$tmp"; mkdir "$tmp"
  if [ "$(cat "$app/.version" 2>/dev/null)" != "$VERSION" ]; then get_app "$tmp"; app=$tmp/$name; fi
  if [ -z "$zip" ]; then zip=$tmp/learn.zip; get_learn "$zip"; fi
  write_start
  # Keep what is about to change; undo/ appears in one move, complete.
  mkdir "$tmp/undo"
  printf '%s\n' "$$" > "$tmp/undo/pid"
  cp -a -- "$home/data/solidcraft/plugins" "$tmp/undo/plugins"
  [ ! -f "$home/.edition" ] || cp -- "$home/.edition" "$tmp/undo/edition"
  mv "$tmp/undo" "$home/undo"
  say "Installing Learn..."
  put_learn "$app" "$zip"
  if [ "$app" != "$home/app" ]; then
    mv "$home/app" "$home/undo/app"
    mv "$app" "$home/app"
  fi
  printf '%s\n' "$edition" > "$home/.edition"
  mv "$home/undo" "$tmp/done"  # from here on the new version counts
  trap - EXIT
  rm -rf -- "$tmp"
  write_entry
  [ -z "$layout" ] || set_layout
  check_all
  say "Done. Open $title and press Start: it goes on where you were."
}

# learners <plan|show> <learn.json> [new file]: who is learning, as the plugin stores it
learners() {
  python3 -I - "$@" <<'PY'
import json, os, sys, time
mode, path = sys.argv[1], sys.argv[2]
try:
    data = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    raw = data.get("learners")
    text = isinstance(raw, str)
    learners = (json.loads(raw) if text else raw) or {"v": 1, "current": "a", "list": []}
    people = learners["list"]

    def progress(i):
        p = data.get(f"p.{i}")
        p = json.loads(p) if isinstance(p, str) else p
        return bool(p and (p.get("at") or p.get("done") or p.get("lessons")))

    if mode == "show":
        now = next((x["name"] for x in people if x["id"] == learners.get("current")), None)
        print(f"Learning now: {now} ({len(people)} on this computer)" if now else "Learning now: nobody has started yet")
        sys.exit()
    if not people and progress("a"):
        people.append({"id": "a", "name": "Me", "created": int(time.time())})
    spare = next((x for x in people if (x["name"] == "New learner" or x["name"].startswith("New learner ")) and not progress(x["id"])), None)
    if spare is None:
        if len(people) >= 20:
            sys.exit("learner-setup: there can be at most 20 learners. Remove one on the Learners tab first.")
        names = {x["name"] for x in people}
        name, n = "New learner", 2
        while name in names:
            name, n = f"New learner {n}", n + 1
        # The next id as the plugin counts them (a, b, ... z, 10), past any left-over progress.
        digits = "0123456789abcdefghijklmnopqrstuvwxyz"
        ids = [x["id"] for x in people] + [k[2:] for k in data if k.startswith("p.")]
        top = max([int(i, 36) for i in ids if i.isalnum()] + [9]) + (1 if ids else 0)
        new = ""
        while top:
            top, d = divmod(top, 36)
            new = digits[d] + new
        spare = {"id": new, "name": name, "created": int(time.time())}
        people.append(spare)
    else:
        data.pop(f"p.{spare['id']}", None)
    learners["current"] = spare["id"]
    data["learners"] = json.dumps(learners, ensure_ascii=False, separators=(",", ":")) if text or raw is None else learners
    # The lesson under way, and the saved pages of it, were the last learner's.
    for key in ("state", "now", "here", "here.left", "back", "back.left", "panel"):
        data.pop(key, None)
    with open(sys.argv[3], "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    others = [x["name"] for x in people if x["id"] != spare["id"]]
    print(f"{spare['name']} is learning now. Press Start to begin at the first lesson.")
    if others:
        print(f"Kept, with their progress: {', '.join(others)}. The Learners tab switches back.")
except (OSError, ValueError, KeyError, TypeError, AttributeError):
    sys.exit(f"learner-setup: couldn't read {path}; nothing changed")
PY
}

# Designs SolidCraft saved on its own and would ask about at the next start.
unsaved() {
  local f n=0
  for f in "$home"/data/solidcraft/recovery/*.json; do
    case ${f##*/} in [0-9]*-[0-9]*-[0-9]*.json) [ ! -f "$f" ] || n=$((n + 1)) ;; esac
  done
  printf '%s' "$n"
}

# Until learn.json is replaced, a new learner that fails puts the unsaved designs back.
undo_new_learner() {
  local f
  for f in recovery crashes; do
    [ ! -d "$backup/$f" ] || [ -e "$home/data/solidcraft/$f" ] || mv "$backup/$f" "$home/data/solidcraft/$f"
  done
  rm -f -- "$home/data/solidcraft/plugin-user-data/learn.json.new"
  say "Adding a learner failed; nothing changed."
}

new_learner() {
  [ -f "$mark" ] || die "not set up here; run 'install' first"
  ! running || die "$title is open. Close it first."
  [ ! -d "$home/undo" ] || die "an update is running"
  command -v python3 >/dev/null || die "needs python3"
  local solidcraft=$home/data/solidcraft said n f
  local store=$solidcraft/plugin-user-data/learn.json
  backup=$(backup_name)
  # A copy that stops partway never looks like a backup.
  rm -rf -- "$home/backups/partial"
  mkdir -p "$home/backups/partial"
  cp -a -- "$home/data" "$home/backups/partial/data"
  mv "$home/backups/partial" "$backup"
  n=$(unsaved)
  rm -f -- "$store.new"
  trap undo_new_learner EXIT
  if [ -f "$store" ]; then said=$(learners plan "$store" "$store.new")
  else said="Nobody has started a lesson here yet: whoever presses Start is the new learner."; fi
  for f in recovery crashes; do
    [ ! -d "$solidcraft/$f" ] || mv "$solidcraft/$f" "$backup/$f"
  done
  [ ! -f "$store" ] || mv "$store.new" "$store"
  trap - EXIT
  say "$said"
  [ "$n" = 0 ] || say "Unsaved designs moved to the backup: $n. Saved designs weren't touched."
  say "A copy of everything from before is in $backup"
}

install_all() {
  [ ! -e "$home" ] || die "$home is already there. Run 'update' for a newer version, or 'remove' first."
  [ ! -e "$entry" ] || die "$entry is already there."
  local zip=${1:-}
  [ -z "$zip" ] || [ -f "$zip" ] || die "no such file: $zip"
  needs

  mkdir "$home"; : > "$mark"; printf '%s\n' "$edition" > "$home/.edition"
  trap 'say "Setup failed; taking it away again."; rm -rf -- "$home"' EXIT
  local tmp=$home/download
  mkdir "$tmp"
  get_app "$tmp"
  mv "$tmp/$name" "$home/app"
  if [ -z "$zip" ]; then zip=$tmp/learn.zip; get_learn "$zip"; fi

  mkdir -p "$home/data/solidcraft/plugins" "$home/cache" "$designs"
  say "Installing Learn..."
  put_learn "$home/app" "$zip"
  settings "$home/data/solidcraft/app.ron" "$home/data/solidcraft/app.ron"
  rm -rf -- "$tmp"

  write_start
  write_entry
  trap - EXIT
  check_all
  say "Done. Open the app menu, click $title, and press Start."
}

check_all() {
  [ -f "$mark" ] || die "not set up here"
  local v bad=0 f
  for f in "$home/app/bin/solidcraft" "$home/start.sh" "$home/data/solidcraft/plugins/learn/plugin.json" "$home/data/solidcraft/app.ron" "$entry" "$designs"; do
    if [ -e "$f" ]; then say "ok       $f"; else say "MISSING  $f"; bad=1; fi
  done
  v=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$home/data/solidcraft/plugins/learn/plugin.json" 2>/dev/null || echo "?")
  say "SolidCraft $(cat "$home/app/.version" 2>/dev/null || echo 0.69.1), Learn $v, $(du -sh "$home" | cut -f1)"
  learners show "$home/data/solidcraft/plugin-user-data/learn.json" || true
  say "Unsaved designs waiting in recovery: $(unsaved)"
  say "Free disk space: $(df -Pk "$home" | awk 'NR==2{print int($4/1024)}') MB"
  if running; then say "$title is open."; else say "$title is closed."; fi
  [ ! -d "$home/undo" ] || updating || say "An update stopped partway; run 'update' again."
  return $bad
}

remove_all() {
  if [ -e "$home" ]; then
    [ -f "$mark" ] || die "$home wasn't made by this script; leaving it alone"
    ! running || die "$title is open. Close it first."
    rm -rf -- "$home"
  fi
  if [ -f "$entry" ] && grep -qF "$home/start.sh" "$entry"; then
    rm -f -- "$entry"
  fi
  if [ -d "$designs" ]; then
    if [ "${1:-}" = --designs ]; then
      rm -rf -- "$designs"
    elif ! rmdir -- "$designs" 2>/dev/null; then
      say "Kept their designs: $designs"
    fi
  fi
  say "Removed."
}

command=${1:-} layout="" file=""
[ $# = 0 ] || shift
for arg; do
  case $command:$arg in
    update:--layout) layout=yes ;;
    remove:--designs) file=$arg ;;
    install:-*|update:-*|switch:-*) die "unknown option: $arg" ;;
    install:*|update:*|switch:*) [ -z "$file" ] || die "one file at a time"; file=$arg ;;
    *) die "unknown option: $arg" ;;
  esac
done
case $command in
  install) install_all "$file" ;;
  update|switch) update_all "$file" ;;
  new-learner) new_learner ;;
  check) check_all ;;
  remove) remove_all "$file" ;;
  *) awk 'NR>1 && !/^#/{exit} NR>1{sub(/^# ?/,""); print}' "$0"; exit 2 ;;
esac
