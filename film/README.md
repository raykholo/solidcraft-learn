# The film, and how to make it again

The film shows lesson 8 of SolidCraft Learn in 48 seconds. Somebody picks the lesson, draws the base of a part, types 42 instead of 40, and Learn says what is
off. At the end the finished part turns.

A script uses SolidCraft with a real mouse pointer on a screen nobody sees, and takes one picture after every small movement. So the film is smooth on a slow
computer, too, and comes out the same each time. Nobody has to click anything.

## What is here

| File | What it is |
|---|---|
| `scenes.json` | The scenes, the text on screen, colors, font, window size, and the SolidCraft version |
| `record.py` | What happens in SolidCraft: every click and every key |
| `cut.py` | Zooms, text, and the end card. Makes the film, each scene, and the loop |
| `stills.py`, `pictures.py` | The pictures on the Workshop page, and the preview image on GitHub |
| `studio.py`, `control.mjs`, `look.py`, `icon.png` | What the scripts above share |
| `first-part.sc` | The finished part, to open in SolidCraft. The film itself starts with an empty design and opens no file |

The film was made with SolidCraft 0.80.0 and SolidCraft Learn 0.1.16, in the light theme. SolidCraft's window is 2560 x 1440 pixels at a scale of 2.25, and the film is
1920 x 1080 at 30 pictures a second. The font is Open Sans, bold for the text and regular for the second line of the end card. The colors are `#17324d` (blue),
`#ffffff` (white), and `#ffd586` (sand).

## Make the film

You need a computer with Ubuntu 24.04 and about 3 GB of free space. All the commands run in a terminal, one block after the other.

1. Install the tools.

   ```sh
   sudo apt-get update
   sudo apt-get install -y git curl nodejs xvfb ffmpeg dbus-x11 python3-pil fonts-open-sans mesa-vulkan-drivers libgl1-mesa-dri libxkbcommon-x11-0 libxcursor1 libxi6 libxrandr2 libxtst6
   ```

2. Get this repository.

   ```sh
   git clone https://github.com/raykholo/solidcraft-learn
   cd solidcraft-learn
   ```

3. Get SolidCraft and the lessons. They stay in this folder; nothing is installed.

   ```sh
   curl -fLO https://github.com/tangency-labs/solidcraft/releases/download/v0.80.0/solidcraft-0.80.0-linux-x86_64.tar.gz
   tar xzf solidcraft-0.80.0-linux-x86_64.tar.gz
   curl -fLO https://github.com/raykholo/solidcraft-learn/releases/download/v0.1.16/learn.zip
   ```

4. Record. This takes about 5 minutes, and you see nothing of it. The folder `recording` then has six takes, a picture after each of them, and the finished
   part.

   ```sh
   python3 film/record.py solidcraft-0.80.0-linux-x86_64 learn.zip recording
   ```

5. Cut. The folder `made` then has the film, every scene with and without text, and the loop.

   ```sh
   python3 film/cut.py recording made
   ```

6. Watch `made/solidcraft-learn.mp4` from start to end before you show it to anybody.

## Change something

- **A text:** change `text` in `scenes.json`, then do step 5 again. You don't have to record again.
- **The order or length of a scene:** each scene names its take, and the seconds `from` and `to` in it. Change them, then do step 5 again.
- **The zoom:** `closer` is the part of the window to show: `left`, `top`, and `width` in the window's pixels. It starts moving `at` that many seconds into
  the scene. With `-1` the scene starts zoomed in.
- **The end card, colors, or font:** also in `scenes.json`, then step 5.
- **What happens in a scene:** change `record.py`, then do steps 4 and 5. Positions are in points, and the window is 1138 x 640 points. To see where
  something is, look at the pictures in `recording`: one point is 2.25 pixels.
- **A newer SolidCraft:** change the number in step 3. If a button has moved, `recording/stuck.png` shows where the script stopped.
- **Cut it in another program:** the scenes without text are `made/scene-1-pick-a-lesson.mp4` and so on, or take the files in `recording`, which are larger and
  sharper.

## Make the pictures

These are the pictures on the Workshop page and the GitHub preview image. They take about 5 minutes, and replace the ones in `docs`.

```sh
python3 film/stills.py solidcraft-0.80.0-linux-x86_64 learn.zip recording
python3 film/pictures.py recording
cp made/loop.webp docs/workshop/loop.webp
```

## Licenses

- **The film, its scenes, the loop, and the pictures:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), like the lessons. Please name "SolidCraft Learn" and link to
  https://github.com/raykholo/solidcraft-learn.
- **The part `first-part.sc`, and the designs you make in the lessons:** CC BY 4.0. They are our own; nothing in them comes from somebody else.
- **The scripts in this folder:** MIT, like the rest of the code.

Not ours:

- **SolidCraft**, its window, its icons, and its name belong to Tangency Labs. The film shows them, and our license doesn't cover them.
- **Open Sans**, the font of the text, is by Steve Matteson, under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The film shows it; the font
  file isn't here.
