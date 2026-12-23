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
#   learner-setup.sh check                   says what is there and whether it is complete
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
#      You see "Downloading SolidCraft", "Installing Learn", six lines that start with "ok", and "Done."
#      If it stops instead, the last line says why, and nothing is left behind.
#   2. Open the app menu and type "learn". You see SolidCraft Learn with SolidCraft's icon. Click it.
#      Not there yet? Log out and in once.
#   3. SolidCraft opens over the whole screen on an empty design: three orange squares in the middle, and
#      on the left, under Browser, a box called "Plugin - SolidCraft ..." with the tab Lesson. Nothing pops up.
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
# When they're done: close the window, then  bash learner-setup.sh remove
set -euo pipefail

data=${XDG_DATA_HOME:-$HOME/.local/share}
if [ "${1:-}" = --pictures ]; then shift; id=solidcraft-learn-pictures title="SolidCraft Learn (pictures)" edition=pictures
else id=solidcraft-learn title="SolidCraft Learn" edition=plain; fi
home=$data/$id
entry=$data/applications/$id.desktop
# A setup that was switched stays on our build.
[ ! -f "$home/.edition" ] || edition=$(cat "$home/.edition")
[ "${1:-}" != switch ] || edition=pictures
if [ "$edition" = pictures ]; then
  # Our build and the Learn made for it, named here: neither is the latest release of its page.
  VERSION=0.69.0-learn.7
  sum=de7035c564957a2de9df999688bd5ecdf16503e2be3668d472e75e002bd30848  # of its .tar.gz: that page has no SHA256SUMS.txt
  app_from=https://github.com/raykholo/solidcraft/releases/download/v$VERSION
  learn_from=https://github.com/raykholo/solidcraft-learn/releases/download/v${LEARN_VERSION:-0.2.8}/learn.zip
else
  VERSION=${SOLIDCRAFT_VERSION:-0.69.2}
  app_from=https://github.com/tangency-labs/solidcraft/releases/download/v$VERSION
  learn_from=https://github.com/raykholo/solidcraft-learn/releases/latest/download/learn.zip
fi
docs=$(xdg-user-dir DOCUMENTS 2>/dev/null || true)
if [ -z "$docs" ] || [ "${docs%/}" = "$HOME" ]; then docs=$HOME/Documents; fi
designs="$docs/$title"
mark=$home/.made-by-learner-setup
name=solidcraft-$VERSION-linux-x86_64

say() { printf '%s\n' "$*"; }
die() { printf 'learner-setup: %s\n' "$*" >&2; exit 1; }
running() { pgrep -u "$(id -u)" -f "^$home/app/bin/solidcraft( |\$)" >/dev/null; }

# needs [only learn]: what an install or an update can't do without
needs() {
  [ "$(uname -m)" = x86_64 ] || die "this computer is $(uname -m); only x86_64 is supported"
  local t free
  for t in curl tar sha256sum python3; do command -v "$t" >/dev/null || die "needs $t"; done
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

update_all() {
  [ -f "$mark" ] || die "not set up here; run 'install' first"
  ! running || die "$title is open. Close it first."
  local zip=${1:-} tmp=$home/download app=$home/app
  [ -z "$zip" ] || [ -f "$zip" ] || die "no such file: $zip"
  # The same SolidCraft: only Learn is new, a few MB.
  if [ "$(cat "$app/.version" 2>/dev/null)" = "$VERSION" ]; then needs "only learn"; else needs; fi
  trap 'say "Update failed; the version from before is still there."; rm -rf -- "$home/download"' EXIT
  rm -rf -- "$tmp"; mkdir "$tmp"
  if [ "$(cat "$app/.version" 2>/dev/null)" != "$VERSION" ]; then get_app "$tmp"; app=$tmp/$name; fi
  if [ -z "$zip" ]; then zip=$tmp/learn.zip; get_learn "$zip"; fi
  say "Installing Learn..."
  put_learn "$app" "$zip"
  if [ "$app" != "$home/app" ]; then
    mv "$home/app" "$tmp/old"
    mv "$app" "$home/app" || { mv "$tmp/old" "$home/app"; die "couldn't put the new SolidCraft in place"; }
  fi
  printf '%s\n' "$edition" > "$home/.edition"
  trap - EXIT
  rm -rf -- "$tmp"
  check_all
  say "Done. Open $title and press Start: it goes on where you were."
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
  python3 -I - "$home" "$designs" <<'PY'
import json, sys
home, designs = sys.argv[1:]
# The start of a settings file; SolidCraft fills in the rest. Their own designs folder, an empty design at the
# start instead of the Home page (which has no room for the lessons), no notices or update offers in the
# middle of a lesson, and a window that fills the screen.
prefs = {"preferences": {"designs_folder": designs, "exports_folder": designs, "show_home_on_startup": False, "check_updates": False, "usage_statistics": False}}
window = "(normal_geometry:(outer_position_pixels:None,scale_factor:1.0,inner_size_points:(x:1600.0,y:1000.0)),fullscreen:false,maximized:true)"
with open(f"{home}/data/solidcraft/app.ron", "w") as f:
    json.dump({"window": window, "solidcraft.prefs": json.dumps(prefs), "usage_statistics": json.dumps({"notice_ok": True})}, f, indent=4)
PY
  rm -rf -- "$tmp"

  cat > "$home/start.sh" <<'SH'
#!/bin/sh
# SolidCraft with its own settings, plugins and caches, next to any other SolidCraft on this account.
here=$(dirname "$(readlink -f "$0")")
export XDG_DATA_HOME="$here/data" XDG_CACHE_HOME="$here/cache" SOLIDCRAFT_NO_TELEMETRY=1
exec "$here/app/bin/solidcraft" --new-instance "$@"
SH
  chmod +x "$home/start.sh"
  mkdir -p "$(dirname "$entry")"
  cat > "$entry" <<DESKTOP
[Desktop Entry]
Type=Application
Name=$title
Comment=Learn to design your first 3D part
Exec="$home/start.sh"
Icon=$home/app/share/icons/hicolor/256x256/apps/io.tangencylabs.solidcraft.png
Categories=Graphics;Education;
Terminal=false
DESKTOP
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

case ${1:-} in
  install) install_all "${2:-}" ;;
  update|switch) update_all "${2:-}" ;;
  check) check_all ;;
  remove) remove_all "${2:-}" ;;
  *) awk 'NR>1 && !/^#/{exit} NR>1{sub(/^# ?/,""); print}' "$0"; exit 2 ;;
esac
