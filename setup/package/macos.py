#!/usr/bin/env python3
"""Builds the Mac download: a signed app for both processors in a disk image with its own window.

Started from our own installer of Dutchman Export (Apache-2.0). Runs on a Mac only.
usage: macos.py VERSION ARM_PROGRAM INTEL_PROGRAM ARTWORK OUTPUT.dmg WORK_FOLDER"""
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
NAME = "SolidCraft Learn"
APP = NAME + ".app"
WINDOW = (640, 460)
PLACES = {APP: (170, 176), "Applications": (470, 176)}


def run(*args):
    subprocess.run(list(map(str, args)), check=True, timeout=300)


def bundle(version, arm, intel, art, app, work):
    contents, resources = app / "Contents", app / "Contents/Resources"
    (contents / "MacOS").mkdir(parents=True)
    resources.mkdir()
    program = contents / "MacOS/solidcraft-learn"
    run("lipo", "-create", arm, intel, "-output", program)
    run("lipo", program, "-verify_arch", "arm64", "x86_64")
    program.chmod(0o755)
    # Apple's own tool: in a file made by hand, macOS garbles the smallest size.
    icons = work / "icon.iconset"
    icons.mkdir()
    for size in (16, 32, 128, 256, 512):
        shutil.copyfile(art / f"icon-{size}.png", icons / f"icon_{size}x{size}.png")
        shutil.copyfile(art / f"icon-{size * 2}.png", icons / f"icon_{size}x{size}@2x.png")
    run("iconutil", "-c", "icns", icons, "-o", resources / "icon.icns")
    for source, name in ((ROOT / "LICENSE", "LICENSE.txt"), (ROOT / "content/LICENSE.md", "LICENSE-lessons.md"),
                         (ROOT / "setup/app/third-party.txt", "third-party.txt")):
        shutil.copyfile(source, resources / name)
    for language in ("en", "de"):
        (resources / f"{language}.lproj").mkdir()
    (contents / "Info.plist").write_bytes(plistlib.dumps({
        "CFBundleName": NAME, "CFBundleDisplayName": NAME, "CFBundleIdentifier": "io.github.raykholo.solidcraft-learn",
        "CFBundleExecutable": program.name, "CFBundleIconFile": "icon.icns", "CFBundlePackageType": "APPL",
        "CFBundleInfoDictionaryVersion": "6.0", "CFBundleShortVersionString": version, "CFBundleVersion": version,
        "CFBundleDevelopmentRegion": "en", "CFBundleLocalizations": ["en", "de"], "LSMinimumSystemVersion": "11.0",
        "LSApplicationCategoryType": "public.app-category.education", "NSHighResolutionCapable": True,
        "NSHumanReadableCopyright": "MIT license",
    }))
    run("codesign", "--force", "--sign", "-", "--timestamp=none", app)
    run("codesign", "--verify", "--deep", "--strict", app)


def image(version, art, app, output, work):
    for mark, dpi in (("", 72), ("@2x", 144)):
        run("sips", "-s", "format", "tiff", "-s", "dpiWidth", dpi, "-s", "dpiHeight", dpi, art / f"disk{mark}.png", "--out", work / f"disk{mark}.tiff")
    background = work / "background.tiff"
    run("tiffutil", "-cathidpicheck", work / "disk.tiff", work / "disk@2x.tiff", "-out", background)
    import dmgbuild
    output.parent.mkdir(parents=True, exist_ok=True)
    # Whatever goes wrong here stops the build. There is no plain window to fall back to.
    dmgbuild.build_dmg(str(output), f"{NAME} {version}", settings={
        "format": "UDZO", "filesystem": "HFS+", "files": [str(app)], "symlinks": {"Applications": "/Applications"},
        "icon": str(app / "Contents/Resources/icon.icns"), "background": str(background),
        "window_rect": ((120, 120), WINDOW), "icon_locations": PLACES, "icon_size": 112, "text_size": 13,
        "default_view": "icon-view", "arrange_by": None, "scroll_position": (0, 0), "show_icon_preview": False,
        "show_toolbar": False, "show_sidebar": False, "show_status_bar": False, "show_tab_view": False, "show_pathbar": False,
        "include_icon_view_settings": True, "include_list_view_settings": False,
    })
    run("hdiutil", "verify", output)


if __name__ == "__main__":
    if len(sys.argv) != 7:
        raise SystemExit(__doc__)
    version, paths = sys.argv[1], [Path(a).resolve() for a in sys.argv[2:]]
    arm, intel, art, output, work = paths
    work.mkdir(parents=True)
    app = work / APP
    bundle(version, arm, intel, art, app, work)
    image(version, art, app, output, work)
    print(output)
