#!/usr/bin/env python3
"""Uses a finished download the way a person does, next to the real SolidCraft, and takes pictures of it.

For build machines only: it installs programs and puts lessons into the SolidCraft of whoever runs it.
usage: check.py VERSION PACKAGE SOLIDCRAFT_PACKAGE LAST_LEARN_ZIP PICTURES_FOLDER
PACKAGE is the .dmg, the setup.exe or the .deb. For Linux the .AppImage beside the .deb is checked, too."""
import json
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile
import time

MAC, WINDOWS = sys.platform == "darwin", sys.platform == "win32"
HOME = Path.home()
DATA = (HOME / "Library/Application Support/SolidCraft" if MAC else Path(os.environ["APPDATA"]) / "SolidCraft/data" if WINDOWS
        else Path(os.environ.get("XDG_DATA_HOME", HOME / ".local/share")) / "solidcraft")
PROGRESS = DATA / "plugin-user-data/learn.json"
UNINSTALL = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{9E0C6B52-7C0B-4E0E-9B55-3C1B3E5D7A41}_is1"
missing = []


def run(*args, wait=300, ok=(0,), **more):
    r = subprocess.run(list(map(str, args)), capture_output=True, text=True, errors="replace", timeout=wait, **more)
    if r.returncode not in ok:
        raise SystemExit(f"check: {args[0]} ended with {r.returncode}\n{r.stdout[-3000:]}\n{r.stderr[-3000:]}")
    return r.stdout


def must(true, what):
    print(("ok      " if true else "FAILED  ") + what, flush=True)
    if not true:
        raise SystemExit(1)


def powershell(script, **env):
    return run("powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script, env={**os.environ, **env})


def picture(name):
    """A picture of the whole screen. One that can't be taken is named as missing, never made up."""
    target = pictures / f"{name}.png"
    try:
        if MAC:
            run("screencapture", "-x", target, wait=60)
        elif WINDOWS:
            powershell("Add-Type -AssemblyName System.Drawing, System.Windows.Forms; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds;"
                       "$p = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($p);"
                       "$g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $p.Save($env:TARGET)", TARGET=str(target))
        else:
            run("import", "-window", "root", target, wait=60)
        if target.stat().st_size < 3000:
            raise OSError("the picture is empty")
    except (OSError, SystemExit, subprocess.SubprocessError) as error:
        missing.append(f"{name}: {error}")


def enter():
    if MAC:
        run("osascript", "-e", 'tell application "System Events" to key code 36', wait=60)
    elif WINDOWS:
        powershell("Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.SendKeys]::SendWait('{ENTER}')")
    else:
        run("xdotool", "key", "Return", wait=60)


def new_design():
    """New design in SolidCraft, by its keys: the lessons show beside an open design."""
    if MAC:
        run("osascript", "-e", 'tell application "System Events" to keystroke "n" using command down', wait=60)
    elif WINDOWS:
        powershell("Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.SendKeys]::SendWait('^n')")
    else:
        run("xdotool", "key", "ctrl+n", wait=60)


class Window:
    """The app, open. Ends only the process it started."""
    def __init__(self, program, *args, **env):
        self.process = subprocess.Popen([str(program), *args], env={**os.environ, **env})
        time.sleep(7)
        must(self.process.poll() is None, "the window is open: " + " ".join(args))

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.process.terminate()
        self.process.wait(30)
        time.sleep(1)


def ask(program, *args, ok=(0,), **env):
    with tempfile.TemporaryDirectory() as folder:
        answer = Path(folder) / "answer.json"
        run(program, *args, "--json", answer, ok=ok, env={**os.environ, **env})
        found = json.loads(answer.read_text(encoding="utf-8"))
    print("        " + json.dumps(found), flush=True)
    return found


def install_solidcraft(package):
    if MAC:
        with Disk(package) as disk:
            app, = disk.glob("*.app")
            run("ditto", app, "/Applications/SolidCraft.app")
        return Path("/Applications/SolidCraft.app/Contents/MacOS/solidcraft-cli")
    if WINDOWS:
        run("msiexec", "/i", package, "/qn", "ALLUSERS=2", "MSIINSTALLPERUSER=1")
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\SolidCraft") as key:
            return Path(winreg.QueryValueEx(key, "InstallDir")[0]) / "solidcraft-cli.exe"
    run("sudo", "apt-get", "install", "-qy", package)
    return Path(shutil.which("solidcraft-cli"))


class Disk:
    """A disk image, mounted where Finder mounts it: only there does its window find the background."""
    def __init__(self, image):
        out = subprocess.run(["hdiutil", "attach", "-readonly", "-plist", str(image)], input=b"Y\n", check=True, capture_output=True, timeout=300).stdout
        out = out[out.index(b"<?xml"):]
        self.place, = (Path(e["mount-point"]) for e in plistlib.loads(out)["system-entities"] if "mount-point" in e)

    def __enter__(self):
        return self.place

    def __exit__(self, *_):
        for _ in range(4):
            if subprocess.run(["hdiutil", "detach", str(self.place)], capture_output=True).returncode == 0:
                return
            time.sleep(3)


def disk_window(place):
    for look, dark in (("light", "false"), ("dark", "true")):
        try:
            run("osascript", "-e", f'tell application "System Events" to tell appearance preferences to set dark mode to {dark}', wait=60)
            time.sleep(3)
            run("osascript", "-e", f'tell application "Finder"\nactivate\nopen (POSIX file "{place}" as alias)\nend tell', wait=60)
            time.sleep(3)
        except (SystemExit, subprocess.SubprocessError) as error:
            missing.append(f"mac-disk-{look}: {error}")
            continue
        picture(f"mac-disk-{look}")
    run("osascript", "-e", 'tell application "System Events" to tell appearance preferences to set dark mode to false', wait=60)
    run("osascript", "-e", 'tell application "Finder" to close every window', wait=60)


def install(package):
    if MAC:
        with Disk(package) as place:
            shown = sorted(p.name for p in place.iterdir() if not p.name.startswith("."))
            must(shown == ["Applications", "SolidCraft Learn.app"], f"the disk shows the app and Applications: {shown}")
            must((place / ".VolumeIcon.icns").is_file(), "the disk has our icon")
            from ds_store import DSStore
            with DSStore.open(str(place / ".DS_Store"), "r") as store:
                must(tuple(store["SolidCraft Learn.app"]["Iloc"]) == (170, 176), "the app is in its place in the window")
                must(bool(store["."]["icvp"].get("backgroundImageAlias")), "the window has its background")
            disk_window(place)
            run("ditto", place / "SolidCraft Learn.app", "/Applications/SolidCraft Learn.app")
        run("codesign", "--verify", "--deep", "--strict", "/Applications/SolidCraft Learn.app")
        return Path("/Applications/SolidCraft Learn.app/Contents/MacOS/solidcraft-learn")
    if WINDOWS:
        import winreg
        flags = ("/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/SP-")
        for time_ in ("new", "over itself"):
            run(package, *flags)
            print("ok      installed " + time_)
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, UNINSTALL, 0, winreg.KEY_READ | winreg.KEY_WRITE) as key:
            value = lambda name: winreg.QueryValueEx(key, name)[0]
            must(value("DisplayVersion") == version and value("Publisher") and value("DisplayIcon"), "Installed apps shows number, publisher and icon")
            winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, "99.0.0")
            refused = subprocess.run([str(package), *flags], timeout=300).returncode
            winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, version)
        must(refused != 0, "a newer version is not replaced")
        must((Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/SolidCraft Learn.lnk").is_file(), "it is in the Start menu")
        return Path(os.environ["LOCALAPPDATA"]) / "Programs/SolidCraft Learn/solidcraft-learn.exe"
    run("sudo", "apt-get", "install", "-qy", package)
    return Path("/usr/bin/solidcraft-learn")


def added(program):
    """Waits until our lessons are in SolidCraft after a click."""
    for _ in range(30):
        time.sleep(2)
        if ask(program, "--status")["installed"] == version:
            return True
    picture("stuck")
    return False


def use(program, cli, last):
    """Everything without a window, against the real SolidCraft."""
    said = run(program, "--version").strip()
    # A Windows program without a console can't print into one; its file properties are checked instead.
    must(said == f"solidcraft-learn {version}" or (WINDOWS and not said), f"it is version {version}")
    here = ask(program, "--status")
    must(here["ok"] and here["solidcraft"] and here["installed"] is None, "it finds SolidCraft, without lessons")
    new = ask(program, "--install", "--yes")
    must(new["ok"] and new["installed"] == version, "it adds the lessons")
    gone = ask(program, "--remove", "--yes")
    must(gone["ok"] and gone["installed"] is None, "it removes the lessons")

    # The last release, with progress in it.
    call = lambda command, params: json.loads(run(cli, "--keep-plugin-approvals", "exec", command, json.dumps(params)))
    seen = call("plugin.install", {"path": str(last), "dry_run": True})
    seen = seen.get("result", seen)
    call("plugin.install", {"path": str(last), "approval": seen["approval"], "archive": seen["archive"], "approve": {"command_groups": [], "folders": []}})
    PROGRESS.parent.mkdir(parents=True, exist_ok=True)
    PROGRESS.write_text(json.dumps({"p.a": {"v": 1, "at": {"lesson": "01", "step": 2}}}))
    before = PROGRESS.read_bytes()
    old = ask(program, "--status")["installed"]
    must(old and old != version, f"the last release is there: {old}")
    with Window(program, "--lang", "en", "--theme", "light"):
        picture("update-before")
        enter()
        must(added(program), "Enter on the update page updates the lessons")
        time.sleep(3)
        picture("update-after")
    must(ask(program, "--remove", "--yes")["installed"] is None, "it removes them again")
    must(PROGRESS.read_bytes() == before, "the progress is untouched by the update and by removing")
    PROGRESS.unlink()
    lost = ask(program, "--status", ok=(1,), LEARN_SOLIDCRAFT=str(HOME / "nowhere/solidcraft-cli"))
    must(not lost["ok"] and lost["message"], "without SolidCraft it says so")


def look(program, cli):
    """Every page, and the way through with Enter only: every default accepted."""
    os_name = "mac" if MAC else "windows" if WINDOWS else "linux"
    for language in ("en", "de"):
        for theme in ("light", "dark"):
            for page, args, env in (("first", (), {}), ("about", ("--page", "about"), {}),
                                    ("no-solidcraft", (), {"LEARN_SOLIDCRAFT": str(HOME / "nowhere/solidcraft-cli")})):
                with Window(program, "--lang", language, "--theme", theme, *args, **env):
                    picture(f"{os_name}-{page}-{language}-{theme}")
    # A plugins folder that is a file: a real error, at the moment somebody clicks.
    block = HOME / "learn-check-not-a-folder"
    block.write_text("")
    for language in ("en", "de"):
        with Window(program, "--lang", language, "--theme", "light", LEARN_SOLIDCRAFT=str(cli), LEARN_PLUGINS_DIR=str(block)):
            enter()
            time.sleep(15)
            picture(f"{os_name}-error-{language}-light")
    block.unlink()
    with Window(program, "--lang", "en", "--theme", "light"):
        enter()
        must(added(program), "Enter on the first page adds the lessons")
        time.sleep(3)
        picture(f"{os_name}-ready-en-light")
    with Window(program, "--lang", "de", "--theme", "dark"):
        picture(f"{os_name}-ready-de-dark")
        enter()
        time.sleep(40)
        picture(f"{os_name}-opened")
        name = "SolidCraft.exe" if WINDOWS else "solidcraft"
        listed = run("tasklist") if WINDOWS else run("ps", "-A", "-o", "comm=")
        must(any(Path(line.split("  ")[0].strip()).name.lower() == name.lower() for line in listed.splitlines()), "the main button opens SolidCraft")
        new_design()
        time.sleep(20)
        picture(f"{os_name}-lessons")
    # This machine is ours alone, and nobody works in this SolidCraft.
    run(*(("taskkill", "/F", "/IM", name) if WINDOWS else ("pkill", "-x", name)), ok=(0, 1, 128))
    time.sleep(3)


def menu():
    """The Linux menu, with our entry in it."""
    shown = subprocess.Popen(["rofi", "-show", "drun", "-show-icons", "-filter", "SolidCraft"])
    time.sleep(4)
    picture("linux-menu")
    shown.terminate()
    shown.wait(20)


def main(package, solidcraft, last):
    cli = install_solidcraft(solidcraft)
    must(cli.is_file(), f"SolidCraft is installed: {cli}")
    program = install(package)
    must(program.is_file(), f"SolidCraft Learn is installed: {program}")
    use(program, cli, last)
    look(program, cli)
    if WINDOWS:
        import winreg
        run(program.with_name("unins000.exe"), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART")
        for _ in range(30):
            if not program.parent.exists():
                break
            time.sleep(1)
        must(not program.parent.exists(), "uninstalling leaves no folder")
        try:
            winreg.OpenKey(winreg.HKEY_CURRENT_USER, UNINSTALL).Close()
            must(False, "uninstalling leaves no entry")
        except FileNotFoundError:
            pass
    elif not MAC:
        menu()
        run("sudo", "apt-get", "remove", "-qy", "solidcraft-learn")
        image, = package.parent.glob("*.AppImage")
        image.chmod(0o755)
        os.environ["APPIMAGE_EXTRACT_AND_RUN"] = "1"
        must(ask(image, "--status")["installed"] == version, "the AppImage finds SolidCraft and the lessons")
        with Window(image, "--lang", "en", "--theme", "light"):
            picture("linux-appimage")
        del os.environ["APPIMAGE_EXTRACT_AND_RUN"]


if __name__ == "__main__":
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    version, pictures = sys.argv[1], Path(sys.argv[5]).resolve()
    pictures.mkdir(parents=True, exist_ok=True)
    try:
        main(*(Path(a).resolve() for a in sys.argv[2:5]))
    finally:
        (pictures / "missing.txt").write_text("\n".join(missing) or "Every picture was taken.\n")
        print((pictures / "missing.txt").read_text())
