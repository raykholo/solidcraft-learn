#!/usr/bin/env python3
"""Makes the Workshop page's pictures (docs/workshop) from screenshots of SolidCraft's window.
python3 tools/workshop-pictures.py <folder with gears.png, part.png and find.png>
The window is 800 x 600 points at three times the pixels (2400 x 1800). Needs Pillow, ImageMagick with librsvg, and Open Sans."""
import io
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "workshop"
W, H, BAND = 1600, 1200, 300


def font(size, weight):
    name = subprocess.run(["fc-match", "-f", "%{file}", f"Open Sans:{weight}"], check=True, capture_output=True, text=True).stdout
    if "OpenSans" not in name.replace(" ", ""):
        raise SystemExit("install the font Open Sans")
    return ImageFont.truetype(name, size)


def cover(shot):
    """The lesson box beside the gears, large enough to read on a card, under the name."""
    im = Image.new("RGB", (W, H), "#17324d")
    high = H - BAND
    left, top = 9, 489
    part = shot.crop((left, top, left + 1813, top + round(1813 * high / W)))
    im.paste(part.resize((W, high), Image.LANCZOS), (0, BAND))
    icon = subprocess.run(["magick", "-background", "none", "-density", "300", str(ROOT / "setup/art/icon.svg"), "-resize", "200x200", "png:-"],
                          check=True, capture_output=True).stdout
    icon = Image.open(io.BytesIO(icon)).convert("RGBA")
    im.paste(icon, (60, 50), icon)
    d = ImageDraw.Draw(im)
    d.text((300, 38), "SolidCraft Learn", font=font(104, "bold"), fill="white")
    d.text((304, 172), "Your first 3D parts, step by step", font=font(62, "regular"), fill="#ffd586")
    im.save(OUT / "cover.png", optimize=True)


if __name__ == "__main__":
    shots = Path(sys.argv[1])
    OUT.mkdir(exist_ok=True)
    cover(Image.open(shots / "gears.png").convert("RGB"))
    for name, to in (("part", "first-part"), ("gears", "gear-pair"), ("find", "find-a-lesson")):
        Image.open(shots / f"{name}.png").convert("RGB").resize((W, H), Image.LANCZOS).save(OUT / f"{to}.png", optimize=True)
