#!/usr/bin/env python3
"""Draws the icons and the installer pictures from setup/art into a folder. Needs librsvg (rsvg-convert, or an
ImageMagick built with it), ImageMagick and the font Open Sans."""
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys

ART = Path(__file__).resolve().parents[1] / "art"
ICONS = (16, 20, 24, 32, 40, 48, 64, 128, 256, 512, 1024)
WIZARD = (100, 125, 150, 175, 200, 250, 300)


def out(*args):
    return subprocess.run(list(map(str, args)), check=True, capture_output=True, text=True, timeout=120).stdout


def draw(magick, source, width, height, target):
    if rsvg := shutil.which("rsvg-convert"):
        out(rsvg, "-w", width, "-h", height, "-o", target, ART / source)
        return
    if "RSVG" not in out(magick, "-list", "format"):
        raise SystemExit("artwork: install librsvg (rsvg-convert)")
    natural = int(re.search(r'width="(\d+)"', (ART / source).read_text()).group(1))
    out(magick, "-background", "none", "-density", 96 * width / natural, ART / source, "-resize", f"{width}x{height}!", f"PNG32:{target}")


def ico(folder):
    pictures = [(size, (folder / f"icon-{size}.png").read_bytes()) for size in ICONS if size <= 256]
    head, place = struct.pack("<HHH", 0, 1, len(pictures)), 6 + 16 * len(pictures)
    for size, data in pictures:
        head += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), place)
        place += len(data)
    (folder / "icon.ico").write_bytes(head + b"".join(data for _, data in pictures))


def main(folder):
    folder.mkdir(parents=True, exist_ok=True)
    magick = shutil.which("magick") or shutil.which("convert")
    if not magick:
        raise SystemExit("artwork: install ImageMagick")
    # With another font the words run out of their places, and nothing would say so.
    if "Open Sans" not in out("fc-match", "Open Sans:bold"):
        raise SystemExit("artwork: install the font Open Sans")
    for size in ICONS:
        draw(magick, "icon.svg", size, size, folder / f"icon-{size}.png")
    for scale, mark in ((1, ""), (2, "@2x")):
        draw(magick, "disk.svg", 640 * scale, 460 * scale, folder / f"disk{mark}.png")
    for name, width, height in (("wizard", 164, 314), ("wizard-small", 58, 58)):
        for percent in WIZARD:
            png = folder / f"{name}-{percent}.png"
            draw(magick, name + ".svg", round(width * percent / 100), round(height * percent / 100), png)
            # Inno Setup reads plain BMP version 3 only.
            out(magick, png, "-background", "#17324d", "-alpha", "remove", "-alpha", "off", f"BMP3:{folder / f'{name}-{percent}.bmp'}")
            png.unlink()
    # An old librsvg leaves out what it doesn't know, without a word: the plate of the icon has to be there.
    plate = out(magick, folder / "icon-1024.png", "-depth", 8, "-format", "%[hex:p{512,90}]", "info:").strip().upper()
    if not plate.startswith("17324D"):
        raise SystemExit(f"artwork: the icon has no plate (found {plate})")
    ico(folder)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: artwork.py FOLDER")
    main(Path(sys.argv[1]))
