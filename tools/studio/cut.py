"""Makes the film, its short loop, the Workshop pictures, and the GitHub preview image from what the Studio job took.
python3 tools/studio/cut.py <folder with studio-film and studio-stills> <folder for the film>
The pictures go to docs. Needs ffmpeg, ImageMagick with librsvg, Pillow, and the font Open Sans. Look at all of it before you commit."""
import io
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
NAVY, SAND = "#17324d", "#ffd586"
NAME, LINE = "SolidCraft Learn", "Your first 3D parts, step by step"
TAKEN, W, H = (2560, 1440), 1920, 1080
CLOSE = (0, 420, 1800)  # left, top, and width of the part of the window to show, in its pixels
# take, from, to, caption, and where the picture moves to after so many seconds
FILM = [
    ("open", 0, 6.9, "Lessons inside SolidCraft: pick one"),
    ("sketch", 0, 2.4, "Read one small step", 0, (0, 200, 1500)),
    ("sketch", 2.4, 6.56, "Do it yourself, with your mouse"),
    ("draw", 0, 6.8, "Draw the base of your first part", -1, (0, 0, 2000)),
    ("wrong", 0, 7.4, "Oops: 42 instead of 40"),
    ("wrong", 7.4, 11.26, "Learn says what is off", .2, CLOSE),
    ("right", 0, 5.96, "Put it right, and go on"),
    ("part", 0, 8.3, "Your first real part"),
]
LOOP = [("wrong", 8.2, 11, "Learn says what is off", -1, CLOSE), ("right", 0, 4.2, "Put it right", -1, CLOSE), ("part", 1, 4, "Your first real part")]


def font(size, weight="bold"):
    path = subprocess.run(["fc-match", "-f", "%{file}", f"Open Sans:{weight}"], check=True, capture_output=True, text=True).stdout
    if "OpenSans" not in path:
        raise SystemExit("install the font Open Sans")
    return ImageFont.truetype(path, size)


def icon(size):
    svg = ROOT / "setup/art/icon.svg"
    png = subprocess.run(["magick", "-background", "none", "-density", "400", svg, "-resize", f"{size}x{size}", "png:-"], check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(png)).convert("RGBA")


def caption(text):
    im = Image.new("RGBA", (W, H))
    draw, f = ImageDraw.Draw(im), font(50)
    wide = draw.textlength(text, font=f)
    x, y = (W - wide) / 2, 905
    draw.rounded_rectangle((x - 40, y - 14, x + wide + 40, y + 82), 24, fill=(23, 50, 77, 245))
    draw.text((x, y), text, font=f, fill="white")
    return im


def last_card():
    im, mark = Image.new("RGB", (W, H), NAVY), icon(260)
    im.paste(mark, ((W - mark.width) // 2, 220), mark)
    draw = ImageDraw.Draw(im)
    for text, f, y, color in ((NAME, font(110), 510, "white"), ("Free, for Mac, Windows, and Linux", font(58, "regular"), 670, SAND)):
        draw.text(((W - draw.textlength(text, font=f)) / 2, y), text, font=f, fill=color)
    return im


def video(pixels, size, out, *codec):
    return subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", pixels, "-s", "{}x{}".format(*size), "-r", "30", "-i", "-", *codec, out],
                            stdin=subprocess.PIPE)


def scene(job):
    """One scene, moved closer, and with its caption."""
    taken, out, (take, start, end, text, *close) = job
    over, size = caption(text), TAKEN[0] * TAKEN[1] * 3
    source = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", taken / f"studio-film/{take}.mkv", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    film = video("rgb24", (W, H), out, "-c:v", "libx264", "-preset", "veryfast", "-crf", "8", "-pix_fmt", "yuv444p")
    frame, last, done = 0, None, None
    while len(raw := source.stdout.read(size)) == size:
        t, frame = frame / 30 - start, frame + 1
        if not -1e-6 <= t < end - start - 1e-6:
            continue
        box = (0, 0, *TAKEN)
        if close:
            at, (x, y, wide) = close
            u = min(1, max(0, (t - at) / .7))
            u = u * u * (3 - 2 * u)
            now = TAKEN[0] + (wide - TAKEN[0]) * u
            box = (x * u, y * u, x * u + now, y * u + now * 9 / 16)
        if (raw, box) != last:
            im = Image.frombytes("RGB", TAKEN, raw).resize((W, H), Image.LANCZOS, box=box)
            im.paste(over, (0, 0), over)
            done, last = im.tobytes(), (raw, box)
        film.stdin.write(done)
    film.stdin.close()
    film.wait()
    return out


def join(taken, scenes, out, card, *codec):
    parts = out.parent / f"{out.stem}-parts"
    parts.mkdir(exist_ok=True)
    with ProcessPoolExecutor(3) as pool:
        files = list(pool.map(scene, [(taken, parts / f"{k}.mkv", s) for k, s in enumerate(scenes)]))
    inputs = [a for f in files for a in ("-i", f)]
    if card:
        last_card().save(parts / "card.png")
        inputs += ["-loop", "1", "-t", "2.5", "-r", "30", "-i", parts / "card.png"]
    n = len(files) + card
    chain = ";".join(f"[{k}:v]format=yuv420p,setsar=1[o{k}]" for k in range(n)) + ";" + "".join(f"[o{k}]" for k in range(n)) + f"concat=n={n}:v=1[all]"
    how, *codec = codec
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", f"{chain};[all]{how}[v]", "-map", "[v]", *codec, "-map_metadata", "-1", out], check=True)


def head(draw, x, y, name, line):
    draw.text((x, y), NAME, font=font(name), fill="white")
    draw.text((x + name // 26, y + round(name * 1.3)), LINE, font=font(line, "regular"), fill=SAND)


def pictures(stills):
    """The window is 800 x 600 points at three times the pixels."""
    workshop = ROOT / "docs/workshop"
    gears = Image.open(stills / "gears-4.png").convert("RGB")
    cover = Image.new("RGB", (1600, 1200), NAVY)
    cover.paste(gears.resize((1600, 900), Image.LANCZOS, box=(0, 483, 2080, 483 + 1170)), (0, 300))
    mark = icon(200)
    cover.paste(mark, (60, 50), mark)
    head(ImageDraw.Draw(cover), 300, 38, 104, 62)
    cover.save(workshop / "cover.png", optimize=True)
    for name, to in (("part", "first-part"), ("gears-4", "gear-pair"), ("find", "find-a-lesson")):
        Image.open(stills / f"{name}.png").convert("RGB").resize((1600, 1200), Image.LANCZOS).save(workshop / f"{to}.png", optimize=True)
    # What GitHub shows when somebody shares the page. All of it stays 40 away from the edge.
    card = Image.new("RGB", (1280, 640), NAVY)
    mark = icon(118)
    card.paste(mark, (40, 28), mark)
    head(ImageDraw.Draw(card), 184, 14, 66, 38)
    window = gears.resize((1200, 440), Image.LANCZOS, box=(0, 588, 2130, 588 + 781))
    shape = Image.new("L", window.size)
    ImageDraw.Draw(shape).rounded_rectangle((0, 0, 1199, 439), 18, fill=255)
    card.paste(window, (40, 160), shape)
    card.save(ROOT / "docs/github-preview.png", optimize=True)


if __name__ == "__main__":
    taken, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    pictures(taken / "studio-stills")
    join(taken, LOOP, out / "loop.webp", 0, "fps=15,scale=1200:-2:flags=lanczos", "-c:v", "libwebp_anim", "-quality", "92", "-compression_level", "6", "-loop", "0")
    join(taken, FILM, out / "solidcraft-learn.mp4", 1, "null", "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an")
    (ROOT / "docs/workshop/loop.webp").write_bytes((out / "loop.webp").read_bytes())
