"""The look all pictures and the film share: colors, font, and icon."""
import json
import subprocess
from pathlib import Path
from PIL import Image, ImageFont

HERE = Path(__file__).resolve().parent
PLAN = json.loads((HERE / "scenes.json").read_text())
BACKGROUND, TITLE, LINE = (PLAN["colors"][k] for k in ("background", "title", "line"))


def font(size, weight="bold"):
    path = subprocess.run(["fc-match", "-f", "%{file}", f"{PLAN['font']}:{weight}"], check=True, capture_output=True, text=True).stdout
    if PLAN["font"].replace(" ", "") not in path.replace(" ", ""):
        raise SystemExit(f"install the font {PLAN['font']}")
    return ImageFont.truetype(path, size)


def icon(size):
    return Image.open(HERE / "icon.png").resize((size, size), Image.LANCZOS)
