"""Draws the pictures that show no part of SolidCraft: the mouse and touchpad movements, and the three sheets to
sketch on. Each in the dark theme and, as .light.png, in the light one.
python3 tools/gesture-pictures.py, then node tools/drawn-pictures.mjs   (needs Pillow 10.1 or newer)"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).parent / "pictures"
W, H, K = 436, 210, 4  # drawn K times as big
RED = (255, 77, 77)
THEMES = {"": {"back": (30, 34, 43), "line": (205, 212, 224), "fill": (52, 59, 73)}, ".light": {"back": (246, 246, 248), "line": (70, 76, 90), "fill": (222, 225, 232)}}


class Pen:
    def __init__(self, theme):
        self.t = THEMES[theme]
        self.im = Image.new("RGB", (W * K, H * K), self.t["back"])
        self.d = ImageDraw.Draw(self.im, "RGBA")

    def at(self, *v):
        return [x * K for x in v]

    def round(self, x0, y0, x1, y1, r, fill=None, outline=None, width=4):
        self.d.rounded_rectangle(self.at(x0, y0, x1, y1), r * K, fill=fill, outline=outline, width=width * K)

    def dot(self, x, y, r, fill):
        self.d.ellipse(self.at(x - r, y - r, x + r, y + r), fill=fill)

    def arrow(self, x0, y0, x1, y1, both=False, width=6):
        a = math.atan2(y1 - y0, x1 - x0)
        self.d.line(self.at(x0, y0, x1, y1), fill=RED, width=width * K)
        for x, y, b in [(x1, y1, a)] + ([(x0, y0, a + math.pi)] if both else []):
            tip = (x + 9 * math.cos(b), y + 9 * math.sin(b))
            wings = [(x - 9 * math.cos(b) + s * 11 * math.sin(b), y - 9 * math.sin(b) - s * 11 * math.cos(b)) for s in (1, -1)]
            self.d.polygon([(px * K, py * K) for px, py in [tip, *wings]], fill=RED)

    def text(self, x, y, s, size=17, fill=None, anchor="mm"):
        self.d.text((x * K, y * K), s, fill=fill or self.t["line"], font=ImageFont.load_default(size * K), anchor=anchor)

    def save(self, name, theme):
        self.im.resize((W, H), Image.LANCZOS).quantize(64, dither=Image.Dither.NONE).save(OUT / f"{name}{theme}.png", optimize=True)


def mouse(p, x, button=None, wheel=False):
    """Seen from above, 84 wide and 130 tall, its middle at x."""
    line, fill = p.t["line"], p.t["fill"]
    p.round(x - 42, 40, x + 42, 170, 40, fill, line)
    if button == "right":
        p.d.pieslice(p.at(x - 38, 44, x + 38, 124), 270, 360, fill=RED)
        p.d.rectangle(p.at(x, 82, x + 38, 96), fill=RED)
    p.d.line(p.at(x - 42, 97, x + 42, 97), fill=line, width=3 * K)
    p.d.line(p.at(x, 42, x, 97), fill=line, width=3 * K)
    p.round(x - 9, 56, x + 9, 86, 9, RED if wheel else p.t["back"], line, 3)


def touchpad(p, x0, x1):
    p.round(x0, 34, x1, 176, 14, p.t["fill"], p.t["line"])


def fingers(p, *spots):
    for x, y in spots:
        p.dot(x, y, 15, (255, 77, 77, 90))
        p.dot(x, y, 9, RED)


def mouse_turn(p, way=None):
    mouse(p, 150, button="right")
    p.text(150, 192, "hold the right button")
    if way:
        upright(p, 240, way, 52, 158)
        p.text(268, 105, {"up": "and drag up", "down": "and drag down", "both": "and drag up or down"}[way], anchor="lm")
        return
    p.arrow(235, 105, 330, 105, both=True)
    p.text(282, 140, "and drag")


def upright(p, x, way, top, bottom):
    p.arrow(x, *((top, x, bottom) if way == "down" else (bottom, x, top)), both=way == "both")


def mouse_zoom(p):
    mouse(p, 150, wheel=True)
    p.arrow(218, 60, 218, 112, both=True)
    p.text(330, 86, "roll the wheel")


def mouse_slide(p):
    mouse(p, 150, wheel=True)
    p.text(150, 192, "press the wheel and hold it")
    p.arrow(235, 105, 330, 105, both=True)
    p.text(282, 140, "and drag")


def pad_turn(p, way=None):
    p.round(28, 84, 112, 126, 8, RED, p.t["line"])
    p.text(70, 105, "Shift", 19, "white")
    p.text(70, 146, "hold it")
    p.text(134, 105, "+", 26)
    touchpad(p, 156, 408)
    fingers(p, (232, 110), (266, 96))
    if way:
        upright(p, 322, way, 58, 132)
    else:
        p.arrow(292, 103, 372, 103)
    p.text(282, 154, "slide two fingers")


def pad_slide(p):
    touchpad(p, 92, 344)
    fingers(p, (158, 104), (192, 90))
    p.arrow(218, 97, 306, 97)
    p.text(218, 150, "slide two fingers, don't press")


def pad_zoom(p):
    touchpad(p, 92, 344)
    fingers(p, (196, 104), (240, 84))
    p.arrow(178, 112, 136, 131)
    p.arrow(258, 76, 300, 57)
    p.text(218, 156, "move two fingers apart")


def pad_out(p):
    touchpad(p, 92, 344)
    fingers(p, (138, 130), (298, 58))
    p.arrow(158, 121, 194, 105)
    p.arrow(278, 67, 242, 83)
    p.text(218, 156, "move two fingers together")


def sheets(p):
    """The three planes as SolidCraft's home view shows them, once for each, with that one filled in."""
    flat = [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)]
    front = [(-1, 0, -1), (1, 0, -1), (1, 0, 1), (-1, 0, 1)]
    side = [(0, -1, -1), (0, 1, -1), (0, 1, 1), (0, -1, 1)]
    for mid, (chosen, *words) in zip((76, 218, 360), [(flat, "lying flat"), (front, "standing up", "in front"), (side, "standing", "at the side")]):
        # X to the lower right, Y to the upper right, Z up.
        see = lambda x, y, z: ((mid + 42 * (x + y) * 0.72) * K, (84 - 42 * ((y - x) * 0.41 + z * 0.82)) * K)
        for one in (side, front, flat):
            if one is not chosen:
                p.d.line([see(*q) for q in [*one, one[0]]], fill=(*p.t["line"], 110), width=2 * K)
        shape = [see(*q) for q in chosen]
        p.d.polygon(shape, fill=(74, 144, 255, 205))
        p.d.line([*shape, shape[0]], fill=p.t["line"], width=3 * K)
        for n, word in enumerate(words):
            p.text(mid, 164 + 22 * n, word, 18)


def ask(p):
    mouse(p, 110)
    touchpad(p, 220, 396)
    fingers(p, (292, 108), (324, 94))


for theme in THEMES:
    for name, draw in {"mouse-turn": mouse_turn, "mouse-turn-up": lambda p: mouse_turn(p, "up"), "mouse-turn-down": lambda p: mouse_turn(p, "down"),
                       "mouse-turn-tall": lambda p: mouse_turn(p, "both"), "touchpad-turn-tall": lambda p: pad_turn(p, "both"),
                       "mouse-zoom": mouse_zoom, "mouse-slide": mouse_slide, "touchpad-turn": pad_turn, "touchpad-zoom": pad_zoom, "touchpad-slide": pad_slide, "touchpad-zoom-out": pad_out, "three-sheets": sheets, "mouse-or-touchpad": ask}.items():
        pen = Pen(theme)
        draw(pen)
        pen.save(name, theme)
