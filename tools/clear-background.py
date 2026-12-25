"""Makes the background of a part's picture see-through, so one file fits the dark and the light theme.
python3 tools/clear-background.py FILE...   (needs Pillow; tools/lesson-pictures.mjs runs it on what it renders)

The background is what looks like the picture's border at the same height: the render's plain gradient, or
the app's bluish grid behind a gray part."""
import sys
from collections import deque
from PIL import Image


def clear(name):
    im = Image.open(name).convert("RGBA")
    if im.getpixel((0, 0))[3] == 0:
        return False
    w, h = im.size
    px = im.load()
    light = sum(px[0, 0][:3]) > 380
    rows = [px[0, y][:3] for y in range(h)]

    def back(x, y):
        r, g, b, _ = px[x, y]
        if light:
            return max(abs(a - c) for a, c in zip((r, g, b), rows[y])) <= 7
        return (b - r) * 6 >= b

    # Everything the border reaches, and holes seen through the part.
    seen = [[False] * w for _ in range(h)]
    out = set()
    border = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    starts = border + ([(x, y) for y in range(h) for x in range(w)] if light else [])
    for s in starts:
        if seen[s[1]][s[0]] or not back(*s):
            continue
        seen[s[1]][s[0]] = True
        q, area = deque([s]), []
        while q:
            x, y = q.popleft()
            area.append((x, y))
            for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= a < w and 0 <= b < h and not seen[b][a] and back(a, b):
                    seen[b][a] = True
                    q.append((a, b))
        if len(area) >= 12:
            out.update(area)
    for x, y in out:
        px[x, y] = (0, 0, 0, 0)
    # The rim was mixed with the background: take that share out again, and let it show what is behind.
    for x, y in {(a, b) for x, y in out for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if 0 <= a < w and 0 <= b < h} - out:
        r, g, b, _ = px[x, y]
        if light:
            share = min(1.0, max(0.0, (sum(rows[y]) - (r + g + b)) / (sum(rows[y]) - 150)))
            # A middle gray: a sketch is nothing but rim, and has to show on both.
            px[x, y] = (112, 120, 132, round(255 * min(1.0, share * 1.6)))
        else:
            px[x, y] = (r, g, b, 200)
    im.save(name, optimize=True)
    return True


for f in sys.argv[1:]:
    print(("cleared " if clear(f) else "was clear ") + f)
