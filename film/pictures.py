"""Makes the Workshop pictures and the GitHub preview image from what stills.py took.
python3 film/pictures.py <folder with the recording>
They go to docs. Needs Pillow, and the font Open Sans."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
from look import BACKGROUND, HERE, LINE, TITLE, font, icon

DOCS = HERE.parent / "docs"


def head(im, x, y, name, line):
    draw = ImageDraw.Draw(im)
    draw.text((x, y), "SolidCraft Learn", font=font(name), fill=TITLE)
    draw.text((x + name // 26, y + round(name * 1.3)), "Your first 3D parts, step by step", font=font(line, "regular"), fill=LINE)


def main(stills):
    """The window is 800 x 600 points at three times the pixels."""
    gears = Image.open(stills / "gears-4.png").convert("RGB")
    cover = Image.new("RGB", (1600, 1200), BACKGROUND)
    cover.paste(gears.resize((1600, 900), Image.LANCZOS, box=(0, 483, 2080, 483 + 1170)), (0, 300))
    mark = icon(200)
    cover.paste(mark, (60, 50), mark)
    head(cover, 300, 38, 104, 62)
    cover.save(DOCS / "workshop/cover.png", optimize=True)
    for name, to in (("part", "first-part"), ("gears-4", "gear-pair"), ("find", "find-a-lesson")):
        Image.open(stills / f"{name}.png").convert("RGB").resize((1600, 1200), Image.LANCZOS).save(DOCS / f"workshop/{to}.png", optimize=True)
    # What GitHub shows when somebody shares the page. All of it stays 40 away from the edge.
    card = Image.new("RGB", (1280, 640), BACKGROUND)
    mark = icon(118)
    card.paste(mark, (40, 28), mark)
    head(card, 184, 14, 66, 38)
    window = gears.resize((1200, 440), Image.LANCZOS, box=(0, 588, 2130, 588 + 781))
    shape = Image.new("L", window.size)
    ImageDraw.Draw(shape).rounded_rectangle((0, 0, 1199, 439), 18, fill=255)
    card.paste(window, (40, 160), shape)
    card.save(DOCS / "github-preview.png", optimize=True)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
