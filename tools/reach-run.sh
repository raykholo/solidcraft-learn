#!/usr/bin/env bash
# Runs tools/reach.mjs against a released SolidCraft of its own: a virtual screen, an empty profile, a control port,
# all in one systemd unit with a memory limit. The unit is stopped at the end, also after an error or Ctrl+C.
#   tools/reach-run.sh <path to bin/solidcraft> [arguments of tools/reach.mjs]
#   REACH_DISPLAY=210 REACH_PORT=7990   the screen and the port; one run at a time
# Needs Xvfb, node and systemd. The exit code is that of tools/reach.mjs, or 2 if SolidCraft didn't start.
set -euo pipefail

[ $# -ge 1 ] && [ -x "$1" ] || { echo "usage: tools/reach-run.sh <path to bin/solidcraft> [arguments of tools/reach.mjs]" >&2; exit 2; }
app=$(realpath "$1"); shift
here=$(cd "$(dirname "$0")" && pwd)
display=${REACH_DISPLAY:-210} port=${REACH_PORT:-7990}
unit=learn-reach-$port

# Never someone else's screen, port or run.
[ ! -e "/tmp/.X11-unix/X$display" ] && [ ! -e "/tmp/.X$display-lock" ] || { echo "display :$display is in use" >&2; exit 2; }
if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then echo "port $port is in use" >&2; exit 2; fi
if systemctl --user is-active --quiet "$unit"; then echo "$unit is running already" >&2; exit 2; fi

profile=$(mktemp -d "${TMPDIR:-/tmp}/learn-reach-XXXXXX")
started=
finish() {
  [ -z "$started" ] || systemctl --user stop "$unit" 2>/dev/null || true
  rm -rf "$profile"
}
trap finish EXIT
trap 'exit 130' INT TERM
mkdir -p "$profile"/{data,config,cache,state,control}

cat > "$profile/start.sh" <<'START'
#!/usr/bin/env bash
# $1 display, $2 port, $3 the program
Xvfb ":$1" -screen 0 1920x1080x24 -nolisten tcp &
for _ in $(seq 100); do [ -S "/tmp/.X11-unix/X$1" ] && break; sleep 0.1; done
exec "$3" --control "$2" --new-instance
START

started=1
systemd-run --user --quiet --collect --unit="$unit" -p MemoryMax=6G -p KillMode=control-group \
  -p "StandardOutput=file:$profile/app.log" -p "StandardError=file:$profile/app.log" \
  -E "PATH=$PATH" -E "HOME=$profile" -E "DISPLAY=:$display" -E WAYLAND_DISPLAY= -E WINIT_X11_SCALE_FACTOR=1 \
  -E "XDG_DATA_HOME=$profile/data" -E "XDG_CONFIG_HOME=$profile/config" -E "XDG_CACHE_HOME=$profile/cache" \
  -E "XDG_STATE_HOME=$profile/state" -E "SOLIDCRAFT_CONTROL_DIR=$profile/control" \
  bash "$profile/start.sh" "$display" "$port" "$app"

for _ in $(seq 120); do
  [ -s "$profile/control/$port.token" ] && break
  systemctl --user is-active --quiet "$unit" || break
  sleep 1
done
if [ ! -s "$profile/control/$port.token" ]; then
  echo "SolidCraft didn't open its control port:" >&2
  tail -n 20 "$profile/app.log" >&2 || true
  exit 2
fi
# The first frames, before anything is asked of the window.
sleep 3

code=0
SOLIDCRAFT_CONTROL_DIR="$profile/control" node "$here/reach.mjs" --port "$port" "$@" || code=$?
exit "$code"
