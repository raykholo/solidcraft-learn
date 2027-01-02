"""SolidCraft with Learn on a display nobody sees, used with a real mouse, for pictures and films.

A film is taken frame by frame: the mouse moves a little, SolidCraft draws, the window is grabbed. So it is smooth on a slow
computer, too. The pointer and the click ring are drawn where the mouse is. Coordinates are in points.
Needs Xvfb, ffmpeg, node, and Pillow."""
import contextlib
import ctypes as C
import json
import math
import os
import secrets
import shutil
import subprocess
import time
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageGrab

ROOT = Path(__file__).resolve().parents[2]
FPS = 30
PORT = 7967


def arrow(scale):
    k, z = 4, 1.2 * scale
    im = Image.new("RGBA", (int(20 * z * k), int(28 * z * k)))
    points = [(2, 2), (2, 21), (6.6, 17), (9.8, 24.4), (13, 23), (9.9, 15.8), (16, 15.4)]
    points = [(a * z * k, b * z * k) for a, b in points]
    draw = ImageDraw.Draw(im)
    draw.polygon(points, fill="black")
    draw.line(points + points[:2], fill="white", width=int(1.5 * z * k), joint="curve")
    return im.resize((im.width // k, im.height // k), Image.LANCZOS)


class Studio:
    def __init__(self, app, zip_, out, width, height, scale, number=90):
        self.app, self.zip, self.out, self.scale = Path(app), zip_, Path(out), scale
        self.size, self.display, self.home = (width, height), f":{number}", Path(f"/tmp/demo-{number}")
        self.learn = self.home / "data/solidcraft/plugin-user-data/learn.json"
        self.out.mkdir(parents=True, exist_ok=True)
        shutil.rmtree(self.home, ignore_errors=True)
        for name in ("run", "control", "data/solidcraft", "config", "cache", "state", "home"):
            (self.home / name).mkdir(parents=True, mode=0o700)
        self.env = {**os.environ, "DISPLAY": self.display, "WINIT_X11_SCALE_FACTOR": str(scale), "WINIT_UNIX_BACKEND": "x11", "HOME": str(self.home / "home"),
                    "SOLIDCRAFT_NO_TELEMETRY": "1", "SOLIDCRAFT_CONTROL_DIR": str(self.home / "control"), "SOLIDCRAFT_CONTROL_TOKEN": secrets.token_hex(32),
                    "XDG_RUNTIME_DIR": str(self.home / "run"), **{f"XDG_{k.upper()}_HOME": str(self.home / k) for k in ("data", "config", "cache", "state")}}
        for name in ("WAYLAND_DISPLAY", "WAYLAND_SOCKET"):
            self.env.pop(name, None)
        # A light window that fills the screen, without the Discord, donation, and update buttons.
        prefs = {"show_home_on_startup": False, "check_updates": False, "usage_statistics": False, "show_donate_button": False, "show_discord_button": False}
        window = f"(normal_geometry:(outer_position_pixels:None,scale_factor:1.0,inner_size_points:(x:{width / scale:.1f},y:{height / scale:.1f})),fullscreen:false,maximized:true)"
        (self.home / "data/solidcraft/app.ron").write_text(json.dumps({"window": window, "solidcraft.prefs": json.dumps({"preferences": prefs}),
                                                                      "usage_statistics": json.dumps({"notice_ok": True})}))
        self.xvfb = subprocess.Popen(["Xvfb", self.display, "-screen", "0", f"{width}x{height}x24", "-nolisten", "tcp"], stderr=subprocess.DEVNULL)
        self.wait(lambda: Path(f"/tmp/.X11-unix/X{number}").exists(), "the display")
        self.x, self.t = C.CDLL("libX11.so.6"), C.CDLL("libXtst.so.6")
        self.x.XOpenDisplay.restype = C.c_void_p
        self.d = C.c_void_p(self.x.XOpenDisplay(self.display.encode()))
        cli, zip_ = self.app / "bin/solidcraft-cli", str(Path(zip_).resolve())
        install = lambda p: json.loads(subprocess.run([cli, "exec", "plugin.install", json.dumps({"path": zip_, **p})], env=self.env, check=True,
                                                      capture_output=True, text=True, timeout=180).stdout)
        install({"approval": install({"dry_run": True})["approval"], "approve": {}})
        self.pos, self.ring, self.film, self.arrow, self.pointer = (width / scale / 2, height / scale / 2), 0, None, arrow(scale), True
        self.open()

    def wait(self, ready, what, most=90):
        end = time.time() + most
        while not ready():
            if time.time() > end:
                with contextlib.suppress(Exception):
                    self.picture("stuck")
                raise SystemExit(f"waited {most} s for {what}")
            time.sleep(.1)

    def open(self):
        log = open(self.out / "solidcraft.log", "a")
        self.sc = subprocess.Popen(["dbus-run-session", "--", self.app / "bin/solidcraft", "--control", str(PORT), "--new-instance"], env=self.env, stdout=log, stderr=log,
                                   start_new_session=True)
        self.wait(lambda: not self.failed(self.control("handles:tab:home")), "SolidCraft")
        self.control('call:ui.prefs|{"theme":"light"}')
        self.settle(20, 2)

    def reopen(self):
        """The same person the next day: progress stays, and the design from before is gone."""
        os.killpg(self.sc.pid, 15)
        self.sc.wait(30)
        for name in ("recovery", "crashes"):
            shutil.rmtree(self.home / "data/solidcraft" / name, ignore_errors=True)
        time.sleep(1)
        self.open()

    def close(self):
        with contextlib.suppress(Exception):
            self.picture("last")
        with contextlib.suppress(ProcessLookupError):
            os.killpg(self.sc.pid, 15)
        self.xvfb.terminate()

    @staticmethod
    def failed(answers):
        return not answers or any(isinstance(a, dict) and "error" in a for a in answers)

    def control(self, *asks):
        r = subprocess.run(["node", str(ROOT / "tools/studio/control.mjs"), str(PORT), *asks], env=self.env, capture_output=True, text=True, timeout=120)
        return [json.loads(line) for line in r.stdout.splitlines()]

    def run(self, command, **params):
        answer = self.control(f"exec:{command}|{json.dumps(params)}")
        if self.failed(answer):
            raise SystemExit(f"{command}: {answer}")
        return answer[0]

    # The mouse
    def _move(self, a, b):
        self.t.XTestFakeMotionEvent(self.d, -1, int(a * self.scale), int(b * self.scale), 0)
        self.x.XFlush(self.d)
        self.pos = (a, b)

    def _button(self, n, on):
        self.t.XTestFakeButtonEvent(self.d, n, on, 0)
        self.x.XFlush(self.d)

    def go(self, a, b, seconds=None):
        (x0, y0), far = self.pos, math.dist(self.pos, (a, b))
        n = max(2, round((seconds or min(.85, .28 + far / 900)) * FPS)) if self.film else 2
        for i in range(1, n + 1):
            u = i / n
            u = u * u * (3 - 2 * u)
            self._move(x0 + (a - x0) * u, y0 + (b - y0) * u - math.sin(math.pi * u) * far * .04 * (i < n))
            self.frame()

    def click(self, a, b, double=False):
        self.go(a, b)
        self.hold(.1)
        for _ in range(1 + double):
            self._button(1, 1)
            time.sleep(.06)
            self._button(1, 0)
            time.sleep(.06)
        self.ring = 9
        for _ in range(5):
            self.frame()

    def drag(self, a, b, button=1, seconds=2.0, even=False):
        x0, y0 = self.pos
        self._button(button, 1)
        n = round(seconds * FPS)
        for i in range(1, n + 1):
            u = i / n
            u = u if even else u * u * (3 - 2 * u)
            before = self.grab() if self.film else None
            self._move(x0 + (a - x0) * u, y0 + (b - y0) * u)
            if before:  # a turning view takes longer to draw than a pointer that moves
                end = time.time() + .7
                while time.time() < end and not ImageChops.difference(self.grab(), before).getbbox():
                    time.sleep(.02)
            self.frame()
        self._button(button, 0)

    def type(self, text):
        for letter in text:
            self.control(f"text:{letter}")
            time.sleep(.1)
            self.hold(.13)

    def key(self, name):
        self.control(f"key:{name}")
        time.sleep(.1)
        self.hold(.13)

    # The film
    def grab(self):
        return ImageGrab.grab(xdisplay=self.display).convert("RGB")

    @contextlib.contextmanager
    def take(self, name):
        self.film = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "{}x{}".format(*self.size), "-r", str(FPS), "-i", "-",
                                      "-c:v", "libx264", "-preset", "veryfast", "-crf", "8", "-pix_fmt", "yuv444p", str(self.out / f"{name}.mkv")], stdin=subprocess.PIPE)
        self.frames = 0
        yield
        self.film.stdin.close()
        self.film.wait()
        print(f"{name}: {self.frames / FPS:.1f} s", flush=True)
        self.film = None

    def put(self, im):
        im, (px, py) = im.copy(), (v * self.scale for v in self.pos)
        if self.ring > 0:
            r = ((1 - self.ring / 9) * 15 + 5) * self.scale
            over = Image.new("RGBA", im.size)
            ImageDraw.Draw(over).ellipse((px - r, py - r, px + r, py + r), outline=(242, 120, 30, int(255 * self.ring / 9)), width=int(2.6 * self.scale))
            im.paste(over, (0, 0), over)
            self.ring -= 1
        if self.pointer:
            im.paste(self.arrow, (int(px - 2.4 * self.scale), int(py - 2.4 * self.scale)), self.arrow)
        self.film.stdin.write(im.tobytes())
        self.frames += 1

    def frame(self):
        time.sleep(.05)
        if self.film:
            self.put(self.grab())

    def hold(self, seconds):
        """The window as it is, for that long in the film."""
        time.sleep(.05)
        if self.film:
            im = self.grab()
            for _ in range(round(seconds * FPS)):
                self.put(im)

    def settle(self, most=10, still=.6):
        """Waits, unfilmed, until the window stops changing."""
        end, last, since = time.time() + most, self.grab(), time.time()
        while time.time() < end and time.time() - since < still:
            time.sleep(.1)
            im = self.grab()
            if ImageChops.difference(im, last).getbbox():
                last, since = im, time.time()

    def picture(self, name):
        self.grab().save(self.out / f"{name}.png")

    # The lesson box. Its buttons keep their places; `top` is how much higher it stands without the Browser.
    top = 0

    def now(self):
        try:
            return json.loads(self.learn.read_text())["now"]
        except (OSError, KeyError, ValueError):
            return {}

    def press(self, x, y, most=90):
        """Clicks a button of the lesson box and waits for its answer."""
        before = self.learn.stat().st_mtime_ns if self.learn.exists() else 0
        self.click(x, y - self.top)
        self.wait(lambda: self.learn.exists() and self.learn.stat().st_mtime_ns != before, "the lesson", most)
        self.settle(15, .8)

    def next(self):
        self.press(67, 284)

    def show_me(self):
        self.press(114, 316)

    def until(self, step):
        """Lets SolidCraft do the steps before this one."""
        while self.now()["step"] < step:
            at = self.now()["step"]
            # A step about the view has no Show me: Next takes it as done.
            if "Did that?" not in str(self.now()):
                self.show_me()
                self.wait(lambda: "We did" in str(self.now().get("stood")), f"step {at} to be done")
                self.settle(10, .8)
            self.next()
            self.wait(lambda: self.now()["step"] != at, f"the step after {at}")
            self.settle(10, .8)

    def choose(self, words, before=lambda: None):
        """Picks a lesson in the Lessons tab."""
        self.click(131, 252 - self.top)
        self.settle(15, 1)
        self.click(170, 339 - self.top)
        self.type(words)
        self.settle(15, 1.5)
        before()
        self.click(131, 404 - self.top)
        self.settle(15, 1.5)
