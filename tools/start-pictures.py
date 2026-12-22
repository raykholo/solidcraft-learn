"""Crops the install gate's screenshots into the start page's pictures, with the thing to click outlined.
python3 tools/start-pictures.py <GATE_OUT folder>   (needs Pillow; run after tools/install-gate.mjs)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

gate, out = Path(sys.argv[1]), Path(__file__).parent.parent / "docs" / "start"
RED = (255, 77, 77)


def picture(name, shot, crop, marks):
    im = Image.open(next(gate.glob(f"*-{shot}.png"))).convert("RGB")
    d = ImageDraw.Draw(im)
    for box in marks:
        d.rounded_rectangle(box, 8, outline=RED, width=4)
    im.crop(crop).save(out / f"{name}.png", optimize=True)


picture("new-design", "home", (0, 0, 1000, 400), [(282, 181, 537, 277)])
picture("plugins", "plugins", (355, 0, 1600, 830), [(1222, 3, 1252, 31), (366, 655, 544, 689), (697, 200, 843, 232)])
picture("address", "address", (590, 385, 1010, 615), [(666, 465, 984, 501), (854, 559, 989, 595)])
picture("install", "review", (590, 180, 1010, 862), [(910, 795, 992, 833)])
picture("start", "installed", (0, 350, 300, 820), [(16, 545, 78, 581)])
