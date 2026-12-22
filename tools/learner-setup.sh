#!/usr/bin/env bash
# Sets up SolidCraft and Learn for someone else on this Linux computer, in your own account but apart
# from your own SolidCraft: one app-menu entry, "SolidCraft Learn", with its own settings, plugins and
# designs folder. They click it and press Start. No password needed; nothing outside these places is touched:
#   ~/.local/share/solidcraft-learn/                          the program, its settings and caches
#   ~/.local/share/applications/solidcraft-learn.desktop      the app-menu entry
#   <Documents>/SolidCraft Learn/                             their designs
#
#   learner-setup.sh install [learn.zip]     (without a zip: the latest Learn release)
#   learner-setup.sh check                   says what is there and whether it is complete
#   learner-setup.sh remove [--designs]      removes it all; designs stay unless you add --designs
set -euo pipefail

VERSION=${SOLIDCRAFT_VERSION:-0.68.0}
data=${XDG_DATA_HOME:-$HOME/.local/share}
home=$data/solidcraft-learn
entry=$data/applications/solidcraft-learn.desktop
docs=$(xdg-user-dir DOCUMENTS 2>/dev/null || true)
if [ -z "$docs" ] || [ "${docs%/}" = "$HOME" ]; then docs=$HOME/Documents; fi
designs="$docs/SolidCraft Learn"
mark=$home/.made-by-learner-setup
name=solidcraft-$VERSION-linux-x86_64

say() { printf '%s\n' "$*"; }
die() { printf 'learner-setup: %s\n' "$*" >&2; exit 1; }
running() { pgrep -u "$(id -u)" -f "^$home/app/bin/solidcraft( |\$)" >/dev/null; }

install_all() {
  [ "$(uname -m)" = x86_64 ] || die "this computer is $(uname -m); only x86_64 is supported"
  [ ! -e "$home" ] || die "$home is already there. Run 'remove' first."
  [ ! -e "$entry" ] || die "$entry is already there."
  for t in curl tar sha256sum python3; do command -v "$t" >/dev/null || die "needs $t"; done
  local zip=${1:-} free
  [ -z "$zip" ] || [ -f "$zip" ] || die "no such file: $zip"
  mkdir -p "$data"
  free=$(df -Pk "$data" | awk 'NR==2{print int($4/1024)}')
  [ "$free" -ge 2000 ] || die "needs 2 GB free for the setup (it keeps about 0.6 GB); there is $free MB"

  mkdir "$home"; : > "$mark"
  trap 'say "Setup failed; taking it away again."; rm -rf -- "$home"' EXIT
  local tmp=$home/download from=https://github.com/tangency-labs/solidcraft/releases/download/v$VERSION
  mkdir "$tmp"
  say "Downloading SolidCraft $VERSION (about 215 MB)..."
  curl -fsSL --retry 3 -o "$tmp/$name.tar.gz" "$from/$name.tar.gz"
  curl -fsSL --retry 3 -o "$tmp/SHA256SUMS.txt" "$from/SHA256SUMS.txt"
  (cd "$tmp" && grep " $name.tar.gz\$" SHA256SUMS.txt | sha256sum -c --quiet -) || die "the SolidCraft download is damaged"
  tar -xzf "$tmp/$name.tar.gz" -C "$tmp"
  mv "$tmp/$name" "$home/app"
  rm -f "$home/app/lib/solidcraft/SolidCraft.sym.gz"  # only for reading crash reports
  if [ -z "$zip" ]; then
    zip=$tmp/learn.zip
    curl -fsSL --retry 3 -o "$zip" https://github.com/raykholo/solidcraft-learn/releases/latest/download/learn.zip
  fi

  mkdir -p "$home/data/solidcraft/plugins" "$home/cache" "$designs"
  say "Installing Learn..."
  python3 -I - "$home" "$zip" "$designs" <<'PY'
import json, os, subprocess, sys
home, zip_, designs = sys.argv[1], os.path.abspath(sys.argv[2]), sys.argv[3]
env = {**os.environ, "XDG_DATA_HOME": f"{home}/data", "XDG_CACHE_HOME": f"{home}/cache"}
script = [{"command": "plugin.install", "params": {"path": zip_, "approve": {"command_groups": [], "folders": []}}}, {"command": "plugin.list", "params": {}}]
r = subprocess.run([f"{home}/app/bin/solidcraft-cli", "run", "-", "--quiet", "--results", "--plugins-dir", f"{home}/data/solidcraft/plugins", "--keep-plugin-approvals"],
                   input=json.dumps(script), capture_output=True, text=True, env=env)
if r.returncode:
    sys.exit(f"installing Learn failed: {r.stderr.strip() or r.stdout[:600]}")
# The start of a settings file; SolidCraft fills in the rest. Their own designs folder, no notices or
# update offers in the middle of a lesson, and a window that fills the screen.
prefs = {"preferences": {"designs_folder": designs, "exports_folder": designs, "check_updates": False, "usage_statistics": False}}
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
Name=SolidCraft Learn
Comment=Learn to design your first 3D part
Exec="$home/start.sh"
Icon=$home/app/share/icons/hicolor/256x256/apps/io.tangencylabs.solidcraft.png
Categories=Graphics;Education;
Terminal=false
DESKTOP
  trap - EXIT
  check_all
  say "Done. Open the app menu, click SolidCraft Learn, and press Start."
}

check_all() {
  [ -f "$mark" ] || die "not set up here"
  local v bad=0 f
  for f in "$home/app/bin/solidcraft" "$home/start.sh" "$home/data/solidcraft/plugins/learn/plugin.json" "$home/data/solidcraft/app.ron" "$entry" "$designs"; do
    if [ -e "$f" ]; then say "ok       $f"; else say "MISSING  $f"; bad=1; fi
  done
  v=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$home/data/solidcraft/plugins/learn/plugin.json" 2>/dev/null || echo "?")
  say "SolidCraft $VERSION, Learn $v, $(du -sh "$home" | cut -f1)"
  return $bad
}

remove_all() {
  if [ -e "$home" ]; then
    [ -f "$mark" ] || die "$home wasn't made by this script; leaving it alone"
    ! running || die "SolidCraft Learn is open. Close it first."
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
  check) check_all ;;
  remove) remove_all "${2:-}" ;;
  *) sed -n '2,14s/^# \{0,1\}//p' "$0"; exit 2 ;;
esac
