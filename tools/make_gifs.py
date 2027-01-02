#!/usr/bin/env python3
"""The wiki pictures: one short GIF per phase, shot from dist/BART.html.
images/BARTR0.gif is phase 1, R1 phase 2, R2 phase 2b, R3 phase 3, R4 phase 4 and R5 phase 5
(phase 6, the wiki itself, has none); images/title.png shows the whole app.

    npm run build && npm run gifs            all of them
    python3 tools/make_gifs.py 3 5           only R3 and R5
    python3 tools/make_gifs.py title         only the title picture
    --light / --classic                      light colours, without "Modern look"

Needs: pip install playwright pillow && playwright install chromium
The clock of the page is driven by the script, so every run gives the same movements.
"""
import datetime
import io
import math
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / "dist" / "BART.html").as_uri()
OUT = ROOT / "images"
SIZE = (640, 480)
VIEW = (960, 720)
COLOURS = 192
# small but telling things (flag, ball, text, accent) would get lost in the palette
FIXED = ["#ffffff", "#e8e8e8", "#c8c8c8", "#d02020", "#8a1818", "#2030e0", "#4080ff", "#5b86ff", "#00a040", "#006400", "#c8641e", "#ffd020", "#000000"]
LIGHT = "--light" in sys.argv
CLASSIC = "--classic" in sys.argv


def project(x, y, z):
    """Screen position of a point as the overview camera of the start shows it."""
    def sub(a, b): return [a[i] - b[i] for i in range(3)]
    def dot(a, b): return sum(a[i] * b[i] for i in range(3))
    def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    def unit(a): return [v / math.sqrt(dot(a, a)) for v in a]
    eye, target = (270, -190, 190), (0, 0, 40)
    forward = unit(sub(target, eye))
    right = unit(cross(forward, (0, 0, 1)))
    up = cross(right, forward)
    d = sub((x, y, z), eye)
    scale = VIEW[1] / 2 / math.tan(math.radians(45) / 2) / dot(d, forward)
    return VIEW[0] / 2 + dot(d, right) * scale, VIEW[1] / 2 - dot(d, up) * scale


class Scene:
    def __init__(self, page):
        self.page = page
        self.frames = []
        self.durations = []

    def wait(self, ms):
        self.page.clock.run_for(ms)

    def shot(self, shown=100):
        self.frames.append(Image.open(io.BytesIO(self.page.screenshot())).convert("RGB").resize(SIZE, Image.LANCZOS))
        self.durations.append(shown)

    def film(self, ms, step=100, shown=100):
        """Films ms of app time, one picture every step ms, each shown for shown ms."""
        for _ in range(max(1, round(ms / step))):
            self.wait(step)
            self.shot(shown)

    def hold(self, key, ms, step=120, shown=90):
        self.page.keyboard.down(key)
        self.film(ms, step, shown)
        self.page.keyboard.up(key)
        self.film(step, step, shown)

    def idle(self, limit=40, step=200, shown=80):
        """Films until the arm is done."""
        for _ in range(limit):
            self.film(step, step, shown)
            if self.page.text_content("#arm") == "ready":
                return

    def search(self, limit=110, step=500):
        """Films a running search as a time lapse."""
        for _ in range(limit):
            self.wait(step)
            self.shot(70)
            if self.page.text_content("#searchState") == "off":
                break

    def choose(self, select, **option):
        self.page.select_option(select, **option)
        self.wait(300)

    def press(self, button):
        self.page.evaluate("s => document.querySelector(s).click()", button)  # the toolbar is outside the picture
        self.wait(100)

    def terminal(self, x, y, ms=900):
        """Clicks a key of the terminal, x and y are its own coordinates."""
        box = self.page.locator("#terminal").bounding_box()
        self.page.mouse.click(box["x"] + (x + 88) / 176 * box["width"], box["y"] + (40 - y) / 80 * box["height"])
        self.film(ms, 150, 120)

    def type(self, line):
        for i, letter in enumerate(line):
            self.page.keyboard.type(letter)
            if i % 2 == 1:
                self.wait(100)
                self.shot(140)
        self.wait(100)
        self.shot(700)

    def drag_ball(self, start, end, steps=14):
        self.page.mouse.move(*project(*start, 5))
        self.page.mouse.down()
        for i in range(1, steps + 1):
            self.page.mouse.move(*project(*[start[k] + (end[k] - start[k]) * i / steps for k in (0, 1)], 5))
            self.wait(80)
            self.shot(80)
        self.page.mouse.up()

    def orbit(self, pixels, steps=12):
        """Turns the camera by dragging the sky."""
        self.wait(200)  # the controls are on again after the next picture
        self.page.mouse.move(200, 60)
        self.page.mouse.down()
        for i in range(1, steps + 1):
            self.page.mouse.move(200 + pixels * i / steps, 60)
            self.wait(60)
            self.shot(70)
        self.page.mouse.up()
        self.film(500)

    def save(self, path):
        sample = self.frames[::5]
        sheet = Image.new("RGB", (SIZE[0], SIZE[1] * len(sample)))
        for i, frame in enumerate(sample):
            sheet.paste(frame, (0, i * SIZE[1]))
        fixed = b"".join(bytes.fromhex(c[1:]) for c in FIXED)
        base = sheet.quantize(colors=COLOURS - len(FIXED), method=Image.Quantize.MEDIANCUT)
        colours = bytes(base.getpalette()[: 3 * (COLOURS - len(FIXED))]) + fixed
        palette = Image.new("P", (1, 1))
        palette.putpalette(colours + colours[:3] * (256 - len(colours) // 3))
        frames = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in self.frames]
        durations = self.durations[:-1] + [2000]
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True)


def free(s):  # phase 1: drive, turn on the foot, move the joints
    s.film(600)
    s.hold("ArrowUp", 1500)
    s.hold("ArrowLeft", 2400)
    s.hold("ArrowUp", 900)
    for joint, key, ms in (("2", "ArrowLeft", 900), ("3", "ArrowRight", 900), ("1", "ArrowLeft", 1500)):
        s.page.keyboard.press("j")
        s.page.keyboard.press(joint)
        s.hold(key, ms)
    s.page.keyboard.press("r")
    s.hold("ArrowDown", 1200)
    s.film(600)


def ball(s):  # phase 2: take the ball, carry it, put it down
    s.drag_ball((55, 40), (65, -15))
    s.film(500)
    s.press("#take")
    s.idle()
    s.hold("ArrowRight", 2400)
    s.hold("ArrowUp", 1200)
    s.press("#put")
    s.idle()
    s.film(800)


def avoid(s):  # phase 2b: the arm goes around the robot
    s.press("#avoid")
    s.drag_ball((55, 40), (-55, 30))
    s.orbit(230)  # look at the side where the ball is now
    s.press("#take")
    s.idle(step=150, shown=100)
    s.film(400)
    s.press("#put")
    s.idle(step=150, shown=100)
    s.film(800)


def labyrinths(s):  # phase 3: the labyrinths of the original, walls stop B.A.R.T
    for name in ("laby1", "laby+3", "laby+10", "laby9"):
        s.choose("#laby", value=name)
        s.film(900, 150, 220)
    s.choose("#speed", value="2")
    s.hold("ArrowUp", 4200, 200, 80)
    s.hold("ArrowRight", 2400, 200, 80)
    s.hold("ArrowUp", 4200, 200, 80)
    s.film(800)


def searches(s):  # phase 4: two figures of chapter 7
    s.choose("#speed", value="4")
    s.choose("#example", label="Fig. 7.10 Pledge passes the block")
    s.search()
    s.film(800)
    s.choose("#example", label="Fig. 7.15 Bug reaches the target")
    s.search()
    s.film(800)


def window(s):  # phase 5: terminal, console, editor
    s.press("#terminalButton")
    s.film(600)
    s.terminal(3, 33)  # LOAD
    s.terminal(-2, 14, 600)  # 5
    s.terminal(-10, -12)  # ENTER
    s.terminal(-69, -33)  # BACK
    s.terminal(-30, 33)  # AUTO
    s.terminal(-30, 4)  # ROBOT
    s.terminal(-6, 8, 2500)  # PLEDGE
    s.terminal(-17, -33, 600)  # STOP
    s.press("#terminalButton")
    s.press("#consoleButton")
    s.page.focus("#command")
    for start, rest in (("lo", "laby"), ("sta", ""), ("app", "on")):
        s.type(start)
        s.page.keyboard.press("Tab")
        if rest:
            s.type(rest)
            s.page.keyboard.press("Tab")
        s.wait(200)
        s.shot(500)
        s.page.keyboard.press("Enter")
        s.film(600, 150, 200)
    s.press("#consoleButton")
    s.press("#editorButton")
    s.film(600)
    s.press("#pieceNew")
    s.press('[data-tool="wall"]')
    plan = s.page.locator("#plan").bounding_box()
    cx, cy = plan["x"] + plan["width"] / 2, plan["y"] + plan["height"] / 2
    unit = plan["height"] / 12
    for x1, y1, x2, y2 in ((-3, -3, 3, -3), (3, -3, 3, 3), (-3, -3, -3, 3), (-3, 3, -1, 3)):
        s.page.mouse.move(cx + x1 * unit, cy + y1 * unit)
        s.page.mouse.down()
        for i in range(1, 5):
            s.page.mouse.move(cx + (x1 + (x2 - x1) * i / 4) * unit, cy + (y1 + (y2 - y1) * i / 4) * unit)
            s.wait(60)
            s.shot(80)
        s.page.mouse.up()
    s.press('[data-tool="cone"]')
    s.page.mouse.click(cx + 2 * unit, cy - 1.5 * unit)
    s.film(600)
    s.press("#pieceUse")
    s.film(1500, 150, 250)


SCENES = [free, ball, avoid, labyrinths, searches, window]


def open_app(browser, view=VIEW):
    context = browser.new_context(viewport={"width": view[0], "height": view[1]}, color_scheme="light" if LIGHT else "dark")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    start = datetime.datetime(2027, 1, 2, 12, 0)
    page.clock.install(time=start)
    page.goto(APP)
    page.clock.pause_at(start + datetime.timedelta(seconds=5))
    if not CLASSIC:
        page.check("#modern")
    page.clock.run_for(500)
    return context, page, errors


def title_picture(browser):
    """images/title.png: a search in a labyrinth, steered from the terminal window."""
    context, page, errors = open_app(browser, (1280, 800))
    scene = Scene(page)
    scene.choose("#speed", value="2")
    scene.choose("#example", label="Fig. 7.10 Pledge passes the block")
    page.click("#terminalButton")
    scene.wait(400)
    scene.terminal(-30, 33)  # AUTO
    scene.terminal(-30, 4)  # ROBOT
    scene.wait(8000)
    page.screenshot(path=OUT / "title.png")
    if errors:
        raise RuntimeError(f"title: {errors}")
    context.close()


def main():
    names = [a for a in sys.argv[1:] if not a.startswith("--")]
    wanted = [int(a) for a in names if a.isdigit()] or ([] if names else list(range(len(SCENES))))
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if "--software" in sys.argv else [])
        for number in wanted:
            context, page, errors = open_app(browser)
            # the toolbar would take much of the picture
            page.add_style_tag(content="header { position:absolute !important; left:-9999px !important; right:auto !important; width:1280px; }")
            page.evaluate("window.dispatchEvent(new Event('resize'))")
            page.clock.run_for(300)
            scene = Scene(page)
            SCENES[number](scene)
            if errors:
                raise RuntimeError(f"R{number}: {errors}")
            path = OUT / f"BARTR{number}.gif"
            scene.save(path)
            print(f"{path.name}: {len(scene.frames)} frames, {path.stat().st_size / 1e6:.2f} MB", flush=True)
            context.close()
        if not names or "title" in names:
            title_picture(browser)
        browser.close()


if __name__ == "__main__":
    main()
