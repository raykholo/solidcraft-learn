"""Cuts the recording into the film, its scenes with and without text, and the loop. What it does is in scenes.json.
python3 film/cut.py <folder with the recording> <folder for the film>
Needs ffmpeg, Pillow, and the font Open Sans."""
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw
from look import BACKGROUND, LINE, PLAN, TITLE, font, icon

TAKEN = (PLAN["window"]["width"], PLAN["window"]["height"])
W, H, FPS = (PLAN["video"][k] for k in ("width", "height", "fps"))
MP4 = ("-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-map_metadata", "-1", "-an")


def caption(text):
    im = Image.new("RGBA", (W, H))
    draw, f = ImageDraw.Draw(im), font(50)
    wide = draw.textlength(text, font=f)
    x, y = (W - wide) / 2, 905
    draw.rounded_rectangle((x - 40, y - 14, x + wide + 40, y + 82), 24, fill=BACKGROUND + "f5")
    draw.text((x, y), text, font=f, fill=TITLE)
    return im


def end_card():
    im, mark = Image.new("RGB", (W, H), BACKGROUND), icon(260)
    im.paste(mark, ((W - mark.width) // 2, 220), mark)
    draw = ImageDraw.Draw(im)
    for text, f, y, color in ((PLAN["end"]["title"], font(110), 510, TITLE), (PLAN["end"]["line"], font(58, "regular"), 670, LINE)):
        draw.text(((W - draw.textlength(text, font=f)) / 2, y), text, font=f, fill=color)
    return im


def writer(out):
    return subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                             "-c:v", "libx264", "-preset", "veryfast", "-crf", "8", "-pix_fmt", "yuv444p", out], stdin=subprocess.PIPE)


def scene(job):
    """One scene twice, moved closer: without text and with it. Both are nearly lossless; the cut squeezes them."""
    taken, plain, titled, s = job
    over, size, closer = caption(s["text"]), TAKEN[0] * TAKEN[1] * 3, s.get("closer")
    source = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", taken / f"{s['take']}.mkv", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    films, frame, last, done = (writer(plain), writer(titled)), 0, None, None
    while len(raw := source.stdout.read(size)) == size:
        t, frame = frame / FPS - s["from"], frame + 1
        if not -1e-6 <= t < s["to"] - s["from"] - 1e-6:
            continue
        box = (0, 0, *TAKEN)
        if closer:
            u = min(1, max(0, (t - closer["at"]) / .7))
            u = u * u * (3 - 2 * u)
            x, y, wide = closer["left"] * u, closer["top"] * u, TAKEN[0] + (closer["width"] - TAKEN[0]) * u
            box = (x, y, x + wide, y + wide * TAKEN[1] / TAKEN[0])
        if (raw, box) != last:
            im = Image.frombytes("RGB", TAKEN, raw).resize((W, H), Image.LANCZOS, box=box)
            both = [im.tobytes()]
            im.paste(over, (0, 0), over)
            done, last = (*both, im.tobytes()), (raw, box)
        for film, picture in zip(films, done):
            film.stdin.write(picture)
    for film in films:
        film.stdin.close()
        if film.wait():
            raise SystemExit(f"{s['name']} could not be written")
    return plain, titled


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, args)], check=True)


def scenes(taken, plans, folder):
    folder.mkdir(parents=True, exist_ok=True)
    jobs = [(taken, folder / f"{k}-plain.mkv", folder / f"{k}-text.mkv", s) for k, s in enumerate(plans, 1)]
    with ProcessPoolExecutor(3) as pool:
        return list(pool.map(scene, jobs))


def join(files, out, how, *codec, card=None):
    inputs = [a for f in files for a in ("-i", f)]
    if card:
        inputs += ["-loop", "1", "-t", PLAN["end"]["seconds"], "-r", FPS, "-i", card]
    n = len(files) + bool(card)
    chain = ";".join(f"[{k}:v]format=yuv420p,setsar=1[o{k}]" for k in range(n)) + ";" + "".join(f"[o{k}]" for k in range(n)) + f"concat=n={n}:v=1[all]"
    ffmpeg(*inputs, "-filter_complex", f"{chain};[all]{how}[v]", "-map", "[v]", *codec, out)


def main(taken, out):
    parts = out / "parts"
    film = scenes(taken, PLAN["film"], parts / "film")
    for k, ((plain, titled), s) in enumerate(zip(film, PLAN["film"]), 1):
        ffmpeg("-i", plain, *MP4, out / f"scene-{k}-{s['name']}.mp4")
        ffmpeg("-i", titled, *MP4, out / f"scene-{k}-{s['name']}-with-text.mp4")
    end_card().save(parts / "end.png")
    join([titled for _, titled in film], out / "solidcraft-learn.mp4", "null", *MP4, card=parts / "end.png")
    loop = scenes(taken, PLAN["loop"], parts / "loop")
    join([titled for _, titled in loop], out / "loop.webp", "fps=15,scale=1200:-2:flags=lanczos", "-c:v", "libwebp_anim", "-quality", "92", "-compression_level", "6",
         "-loop", "0", "-map_metadata", "-1")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
