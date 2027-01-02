# SolidCraft Learn

![The lesson box beside a pair of gears made in a lesson](docs/workshop/cover.png)

A free course that teaches you to design 3D parts inside [SolidCraft](https://github.com/tangency-labs/solidcraft), one small step at a time, for people who have
never done it before.

| Your computer | Download |
|---|---|
| Mac | **[Download for Mac](https://github.com/raykholo/solidcraft-learn/releases/download/v0.1.16/SolidCraft-Learn-0.1.16-macos.dmg)** |
| Windows | **[Download for Windows](https://github.com/raykholo/solidcraft-learn/releases/download/v0.1.16/SolidCraft-Learn-0.1.16-windows-setup.exe)** |
| Ubuntu, Debian, or Mint | **[Download for Linux (.deb)](https://github.com/raykholo/solidcraft-learn/releases/download/v0.1.16/solidcraft-learn_0.1.16_amd64.deb)** |
| Another Linux | **[Download for Linux (AppImage)](https://github.com/raykholo/solidcraft-learn/releases/download/v0.1.16/SolidCraft-Learn-0.1.16-linux-x86_64.AppImage)** |

Open the download and click **Add the lessons**, then **Open SolidCraft**. Click **New design** and press **Start / Next** in the lesson box. You need SolidCraft
0.68.0 or newer. The [start page](https://github.com/raykholo/solidcraft-learn/blob/main/docs/start.md) shows every click with pictures.

**Or add it from SolidCraft.** It is the same plugin, and your progress stays when you update. Open its page on the
[SolidCraft Workshop](https://workshop.solidcraft.io) and click **Open in SolidCraft**. Or open **File › Settings › Plugins…** in SolidCraft, choose
**Install from URL…**, and paste `raykholo/solidcraft-learn`.

The installer also comes with Homebrew on a Mac:

```sh
brew tap raykholo/solidcraft-learn https://github.com/raykholo/solidcraft-learn
brew install --cask solidcraft-learn
```

Or with [Scoop](https://scoop.sh) on Windows:

```powershell
scoop bucket add solidcraft-learn https://github.com/raykholo/solidcraft-learn
scoop install solidcraft-learn
```

After either one, open SolidCraft Learn and click **Add the lessons**.

## What it is like

![Learn says what is off in a drawing, and the part from lesson 8](docs/workshop/loop.webp)

A box beside your design tells you what to do next. You do it, or you let SolidCraft show you. Then the lesson checks your work, and says what is off when
something isn't right yet. You make your first real part in lesson 8. After that come whole projects, such as a phone stand, a hinge, and a gear pair. There are
88 lessons, in English. They send nothing, and they can't read or save files on your computer.

## Run it

| Where | How | Status |
|---|---|---|
| SolidCraft 0.68.0+ on the desktop | Install the Learn plugin with one download. A **Learn** panel docks beside the model. | works today |
| SolidCat in the browser | The same plugin and panel, once SolidCat can run plugins in the browser. | in progress |
| Any SolidCraft 0.68.0+ (development) | A lesson window in your browser, next to the app. See below. | works today |

### The Learn plugin

1. Open the download and click **Add the lessons**, then **Open SolidCraft**. The same app updates the lessons and can take them out; your progress
   stays either way. Without the app: in SolidCraft, open **File › Settings › Plugins…**, choose **Install from URL…**, click the address field, paste
   `raykholo/solidcraft-learn`, choose **Review package**, and then **Install**. The review lists the design commands the lessons run.
   The plugin asks for no files or folders, and keeps your progress in SolidCraft's settings. When there is a new version, the
   plugin's card in **Settings > Plugins** shows an **Update** button.
2. The **Learn** panel docks on the left of an open design; on SolidCraft's Start page, click **New design** first. Press **Start / Next**, or pick a lesson in its **Lessons** tab.
   **Learn** in the Model tab's **Plugins** group brings it back.

Lessons start in **Your turn**: the panel shows one small task and you do it, then press **Start / Next**.
Next checks your design. If something isn't right yet, it says what, and how to put it right.
**Hint** and **Show me** help along the way, and **Why?** tells you more about the step. To watch first, choose **Watch** in
the **Learners** tab: SolidCraft then does the steps for you, one with each **Start / Next**. A lesson that starts from an empty design asks
you to open a new one first, so your own work is never cleared.

**Learners** keeps track of who is learning on this computer, with no account and nothing sent anywhere.
Type your name, or leave it as "Me". **Add learner** starts someone else with their own progress; pick a
name to switch. **Start / Next** takes each person back to the step they were on. In the design they saved, the lesson
goes on right there; in a new one, the steps before it play again so the design matches. **Remove** asks first.

The build for our SolidCraft fork can also move progress between computers. (A released SolidCraft
won't install a plugin that names a folder until you choose one, so the release build leaves this out.)
**Export** (Learners tab) saves everyone's progress to `solidcraft-learn-progress.json` in the Progress folder, and **Import** on another
computer reads it back: steps done on either computer count, and people with the same name are merged.

**Keep a log** (Learners tab, off until you turn it on) notes each press in the panel with its time, lesson and step, to see where
someone got stuck. It stays on that computer, in `plugin-user-data/learn.json` in SolidCraft's data folder; **Delete log** removes it,
and `python3 tools/log-table.py <that file>` prints it. `python3 tools/log-report.py --html report.html` shows which steps to fix first;
[how to run a beginner test](docs/beginner-test.md) says what to do before and after.

**For someone else on your Linux computer:** `tools/learner-setup.sh install` adds one app-menu entry, **SolidCraft Learn**, with
SolidCraft 0.80.0 and the course ready to start. It has its own settings, plugins and designs folder, so your own SolidCraft
isn't touched, and it needs no password. `tools/learner-setup.sh remove` takes it away and keeps their designs unless you add `--designs`.
Someone else after them? `new-learner` adds an empty learner and keeps everyone's progress, after a backup. `check` says what is
there and who is learning. `update` brings newer versions without changing the layout; `update --layout` puts the first-start one back.

**Find a lesson** (Lessons tab): type what you want to do, such as "round an edge" or "screw", or choose a topic. Up to
eight rows come back, lessons first, then single steps; a step opens with the ones before it already built, on a new design.
Looking a step up changes no progress: Start in another new design goes on where you were.
**Recommended next** at the top is the first lesson you haven't done whose groundwork you have. The search reads
`content/index.json`, which `npm run index` writes from the lessons: run it after changing one, or `npm run ci` fails. The
everyday words are in `tools/index-lessons.mjs`; a command that is new to the lessons needs its line there.

Build it: Rust with `rustup target add wasm32-unknown-unknown`, [wasm-tools](https://github.com/bytecodealliance/wasm-tools)
and `zip`, then `npm run plugin:build` (writes `plugin/dist/learn.zip`) and `npm run plugin:test`
(`solidcraft-cli plugin check` and the plugin's test cases).
For the fork, `npm run plugin:build:next` builds `plugin/dist/learn-next.zip` with the `next` feature; `LEARN_NEXT_MODULE` supplies a module built elsewhere.
The next build draws the Lesson tab with SolidCraft's own controls (`ui-controls@0.1` with `ui@0.4`):
the step's title and number, what to do, a picture, and the buttons; the explanation is behind Why?.
The welcome picture is `plugin/learn/pictures/welcome.png`, the planter from lesson 70.
Its manifest panel is `runtime_ui` in `plugin.next.json`, and `describe()` returns the same tree.
Every step has a picture from SolidCraft itself, `plugin/learn/pictures/steps/<lesson>/<step>.png`, and a twin
for the light theme, `<step>.light.png`: the button to press and the place to click, outlined in red. The step's
`picture` says what to show, and `node tools/step-pictures.mjs --port <control port> [lesson[/step] ...]` takes
them again from a running SolidCraft (its header says how to start one; `THEME=light` makes the twins).
`npm run validate` fails while one is missing. The last step shows what the lesson makes:
`plugin/learn/pictures/lessons/<id>.png`, rendered by `node tools/lesson-pictures.mjs [lesson-id ...]` from the
lesson's demo with `solidcraft-cli snapshot`. Run it for a new or changed lesson; `plugin:build:next` refuses to
pack while a lesson has no picture.

In the next build the host outlines the control a step uses (`point-at@0.1`, fork 0.69.0-learn.1 on):
the step's `points_at`, or on a Your-turn task the first command of its demo. Using the control clears it.

Not yet in the plugin: checking camera moves (lesson 1's orbit and zoom steps can't tell whether you turned
the view) and formatted text.

### How much fuel the re-check uses

After each change SolidCraft gives the panel 1,000,000 fuel to look at the design and say how the step stands, and
shows an error when that runs out. To see what each step takes:

```sh
npm run plugin:build            # plugin/learn/learn.wasm
npm run fuel:record             # what solidcraft-cli answers at each step of seven lessons, into test/replies
npm run fuel                    # a table; fails when a run uses more than 900,000
```

`npm run fuel -- --all` lists every step. `npm run fuel -- --before old.wasm` sets an older version's module beside this
one, and fails when a step that used to be told done no longer is. Add `--limit 20000000` to see what a run that breaks off
would have used. `npm run fuel:next` measures the next build (`npm run plugin:build:next` first), with one more line
for opening the panel while a search is on, and never fails on the amount.

### Development: lesson window next to the app

You need Node 20 or newer and a SolidCraft release (0.68.0 or newer).

```sh
npm install
solidcraft --control 7878 &     # SolidCraft with its control channel on
npm run present                 # then open http://127.0.0.1:7979/ and put it beside SolidCraft
```

The lesson window finds the running app by itself, from the port file SolidCraft writes beside its token.
If a lesson starts from an empty design and yours has work in it, the window asks before closing it.

## How a lesson plays

- **Watch.** SolidCraft does each step itself, with its agent cursor showing which button it uses, while
  the lesson narrates. Pause, step back or skip at any time.
- **Your turn.** The lesson gives you a task and watches the live design. It says what is still missing,
  offers hints from gentle to explicit, and **Show me** lets SolidCraft do the step for you.
  **Start over** takes back everything you did since the step began, and nothing older.
- **Assistant tutor.** An assistant teaches in chat from the same lessons and checks your work with the
  same checker: `tutor/SKILL.md` and `tools/tutor.mjs`.

## Curriculum

| # | Lesson | You learn |
|---|---|---|
| 1 | Look around | what a design is, the origin and planes, standard views, orbit, zoom, home |
| 2 | Your first sketch | sketch planes, lines, rectangles, circles, open and closed shapes |
| 3 | Pin it down | degrees of freedom, a constraint, dimensions, a fully defined sketch |
| 4 | Extrude | from flat to solid, sketching on a face, cutting |
| 5 | Revolve | round parts from a half section, a hole from the gap, joining |
| 6 | Fillet and chamfer | edges, rounding and beveling, several edges at once |
| 7 | Editing history | change an early size and watch it rebuild, roll the timeline back and forward |
| 8 | Your first real part | a cable rest built from everything so far |
| 9 | Mirror and pattern | repeat features across a plane, along a row and around an axis |
| 10 | Shell and hole | an open box, a simple hole and a counterbored hole |
| 11 | Sketch tools | arcs, trimming, sketch fillets, geometric constraints and offset outlines |
| 12 | Sweep and loft | an offset plane, a square-to-circle loft and a swept circular section |
| 13 | Parameters and configurations | named sizes in a sketch and extrude, changing a value and switching between saved sizes |
| 14 | Components and joints | separate parts, grounding a base, a revolute joint and driving its angle |
| 15 | Sheet metal | a stock rule, a flat tab, bent edges, unfolding and refolding with the same volume |
| 16 | Surfaces | a skin from an open line, extending an edge and thickening into a solid |
| 17 | Weldments | rectangular tube placed on a line layout, mitered corners and separate frame members |
| 18 | Sketch constraints | tangent joins, equal sides, horizontal and vertical relations, symmetry about a construction line and a fully defined bracket |
| 19 | Threaded holes | M4 clearance and tapped holes, a counterbore, a repeated hole and reading sizes with Inspect Holes |
| 20 | Combine bodies | separate blocks, joining material, cutting with a tool body and keeping only an overlap |
| 21 | Construction planes | an offset plane for a boss and an angled plane for a slanted cut |
| 22 | Sweep a handle | a tangent curved path, a round section square to its start and a swept handle joined to a base |
| 23 | Capstone: phone stand | a fully defined side profile, a wide extrusion, a lightening cut, contact fillets and patterned ledge openings |
| 24 | Draft and split | sloped walls for mold release, a neutral plane and splitting one body into two without losing material |
| 25 | Move, copy and scale | move a body by distance, keep a copy, rotate about an axis and scale uniformly |
| 26 | Ribs and webs | an L-shaped shelf bracket, a rib from one open line and a web from lines on a mid plane |
| 27 | Slots and polygons | a center to center slot, an inscribed hexagon, a circular sketch pattern and one cut through a wrench-holder plate |
| 28 | Text and emboss | a rounded name plate, sketch text, raised letters with Join and engraved letters with Cut |
| 29 | Primitive solids | a toy rocket from a cylinder, cone, sphere and box fins, joined without sketches |
| 30 | Coils and threads | a compression spring from a circular coil and a modeled external thread on a separate rod |
| 31 | Direct edits | lengthening a face with Press Pull, thickening a wall with Offset Face and healing a hole with Delete Face |
| 32 | Pattern on Path | five separate studs spaced along a line and a tangent arc |
| 33 | Molded part features | an open plastic case, hollow screw posts, a locating lip and a snap catch |
| 34 | Gears | matching tooth sizes, parallel pivots, center distance and linked turns |
| 35 | Stitch to solid | open surface walls, patch caps and stitching a closed boundary into a solid |
| 36 | Sheet metal flanges | inside and outside height references, a bend radius override and folded and flat envelopes |
| 37 | Standard fasteners | two plates with clearance holes, a library screw and nut, and changing a standard part’s length |
| 38 | Materials and mass | physical materials, density, mass and center of mass on two samples |
| 39 | Hems and folds | a returned edge, a fold along a sketch line and a flap from an open path |
| 40 | Weldment details | two sketch routes, trimming a tube to an upright, a triangular gusset and separate end caps |
| 41 | Assembly patterns | repeating a component, reflecting an instance and editing their shared shape |
| 42 | Guided lofts | two offset sections, a plain loft and a curved guide rail that reshapes its middle |
| 43 | Variable fillets | a changing radius along one edge, unequal face setbacks and a two-distance chamfer |
| 44 | Your first drawing | a plate with a through hole on a sheet: standard views, a section through the hole, dimensions and the title block |
| 45 | Configurations and suppression | a hole pattern switched off by a configuration row, a saved thickness and a fillet that follows each version |
| 46 | Check how parts fit | finding overlap, resizing a pin and measuring its clearance |
| 47 | Exploded view | separate a three-part stack in saved views, show the offsets and return to the assembled placement |
| 48 | Assembly drawing | two assembled parts on a sheet, a parts list and numbered balloons |
| 49 | Detail and break views | enlarge a small feature and shorten a long plain stretch on paper |
| 50 | Capstone: wall bracket | a constrained L profile with shared thickness, an inside fillet, two mounting holes and a drawing sheet |
| 51 | Capstone: hinge | two leaves and a pin, a revolute joint, interference, an exploded view and an assembly drawing |
| 52 | Capstone: electronics cover | a sheet base, two side flanges, a returned edge, patterned vents and a flat pattern |
| 53 | Capstone: table frame | a mitered top frame, four fitted legs, gussets, end caps and steel mass |
| 54 | Capstone: molded case | a shelled case half with drafted outer walls, two ribs, a hollow screw boss and a locating lip |
| 55 | Capstone: kitchen scoop | surface walls, patch caps, stitch to solid, shell and a rounded flat handle |
| 56 | Capstone: gear pair | a plate with two fixed shafts, meshing spur gears, revolute joints, linked turns and an interference review |
| 57 | Capstone: jar lid | a shelled cap, an internal thread, a rounded rim, patterned grip ribs and material mass |
| 58 | Capstone: parameter-driven phone stand | a named width and angle, a retaining ledge, and narrow and wide configurations with a suppressed cable notch |
| 59 | Capstone: stepped shaft | Stepped revolve, end chamfers, thread, keyway and drawing |
| 60 | Capstone: tool holder | patterned blind pockets for hex keys, a label slot, raised front text and rounded corners |
| 61 | Capstone: pipe clamp | two separate halves, a pipe passage, clearance holes, a rigid joint, library screws and interference |
| 62 | Capstone: cable clip | a constrained C profile, a centered extrusion, inside fillets and a desk mounting hole |
| 63 | Capstone: shelf bracket | a triangular rib, two screw holes, a mirrored bracket pair and a named shelf depth |
| 64 | Capstone: drawer handle | an extruded grip and posts, rounded roots and blind tapped mounting holes |
| 65 | Capstone: hose adapter | a stepped revolve, a shell open at both ends, end chamfers and an external thread |
| 66 | Capstone: control knob | an extruded blank, patterned grip grooves, a D-shaped bore, a rounded rim and an engraved indicator |
| 67 | Capstone: spool holder | a base and upright pin, a revolved hub, components, a revolute joint and an interference review |
| 68 | Capstone: pegboard hook | a bent round-rod sweep, a rounded tip and two rear pegs on a one-inch grid |
| 69 | Capstone: laptop riser | a sheet platform, two angled feet, a front hem, patterned vents and a flat pattern |
| 70 | Capstone: planter pot | a tapered revolve, an open shell, patterned floor drains and a rounded rim |
| 71 | Capstone: bookend | a dimensioned L plate, triangular brace, outer fillets and two countersunk base holes |
| 72 | Capstone: desk tray | an open shelled tray, two dividers from one sketch, a finger notch and rounded inside corners |
| 73 | Capstone: soap dish | a rounded open shell, five patterned drain slots and softened rim and bottom edges |
| 74 | Capstone: door wedge | a dimensioned wedge, patterned grip bars, a hanging hole and thin-end chamfers |
| 75 | Capstone: cookie cutter | a dimensioned star opening, an offset cutting wall, a wider pressing rim and a flange fillet |
| 76 | Capstone: wall hook rail | two countersunk mounting holes, an extruded hook, a rectangular pattern and rounded roots |
| 77 | Capstone: wall key holder | rounded plate, countersunk holes, patterned pegs and a top shelf |
| 78 | Capstone: pen cup | a revolved cup, an open shell, a ring of side holes and a rounded rim |
| 79 | Capstone: drink coaster | a dimensioned disk, shallow pocket, patterned grip slots and rounded outer edge |
| 80 | Capstone: curtain rod bracket | two countersunk mounting holes, a side-sketched arm, a U cradle for a 20 mm rod and rounded roots |
| 81 | Capstone: plant label | a dimensioned pointed tag, thin extrusion, recessed writing panel, tie hole and rounded top corners |
| 82 | Capstone: bottle cap | a revolved tall cap, bottom-opening shell, internal practice thread, circular grip pattern and rounded top |
| 83 | Capstone: headphone hanger | a tangent-arc J section, dimensions, a wide extrusion, a mounting plate, two countersunk holes and rounded band contact edges |
| 84 | Capstone: caster wheel | a stepped revolve, through axle bore, circular-patterned web openings and rounded tread edges |
| 85 | Capstone: bird feeder roof | a dimensioned gable and pitch angle, a long extrusion, an underside shell, a ridge hanging passage and rounded eaves |
| 86 | Capstone: wall vent cover | a shallow revolved dish, patterned slots, four countersunk screw seats and a rounded lip |
| 87 | Capstone: tape dispenser | a dimensioned arc profile, roll pocket, crosswise axle bore, blade seat and rounded outer edges |
| 88 | Capstone: picture frame corner | a mirrored mitered rail, rear glass rabbet, blind hanging slot and chamfered front opening |

## How it is built: content and presenters

| Layer | Where | What it is |
|---|---|---|
| Content | `content/` | The lessons and a glossary, as JSON data. No code. |
| Contract | `schema/` | JSON Schemas the content must follow, and the shape of learner progress (`progress.schema.json`). |
| Presenters | `plugin/`, `presenter/`, `tools/tutor.mjs` | Code that reads the content and plays it. No lesson text. |

You can rewrite a lesson without touching code, or redesign how lessons look without touching a lesson.
CI proves the split on every push:

- every lesson and the glossary validate against the schemas (`npm run validate`), plus what a schema can't
  express: unique ids, known prerequisites, each concept introduced exactly once;
- no sentence from the content appears in any presenter (`npm run split`);
- every lesson's demo, run through a real SolidCraft release, passes the lesson's own checks (`npm run replay`).

## Writing a lesson

1. **Copy a lesson.** Start from the closest one in `content/lessons/` and name the file `NN-your-id.json`,
   where `NN` is its place in the curriculum. Set `id`, `number`, `title`, `summary`, `estimated_minutes`
   and `prerequisites` (the ids of lessons to finish first).
2. **Decide where it starts.** `setup.fresh_design: true` starts from an empty design; `setup.actions`
   then builds whatever the lesson needs to begin with (lesson 4 rebuilds lesson 3's sketch this way).
3. **Write the steps.** Each step is one idea:
   - `title`: at most four words in lessons 1 to 10;
   - `task`: what the learner does in Your-turn mode, as an instruction: one action, where to click. In lessons 1 to 10
     at most two short sentences, 25 words together. A step with nothing to do has `short` instead, with the same limits;
   - `narration`: why, and what happens, in plain words, as "we" (behind Why?, and shown while SolidCraft does the step);
   - `picture`: what its picture shows (`tools/step-pictures.mjs` lists the fields); needed in lessons 1 to 10;
   - `demo`: what SolidCraft does in Watch mode: engine commands (`{"command", "params"}`), standard views
     (`{"view": "top"}`) and camera moves (`{"camera": {"orbit_deg", "tilt_deg", "zoom"}}`); A drawing view is named by its label, `{"$view": "Above Front"}`, wherever a command wants a view id; the player looks the id up just before the command runs. A command that wants a face's number gets `"index": "$face"` beside the point and the body, because the numbers differ between versions of SolidCraft.
   - `check`: when the step counts as done, read from the live design: `sketch` (plane, lines, circles,
     profiles, dimensions, constraints by kind, degrees of freedom, how far it reaches, the line a size stands on, the slant of its sheet, loose ends), `sketch_open`,
     `feature` (type, count, healthy, rolled back, suppressed, the names typed in its dialog, the places it was made at, what was chosen in it),
     `bodies` (count, exact volume, how much material the step adds or takes away, where each body sits, or one body by name), `materials` (each body's material and mass), `drawing` (the open drawing's views by kind, dimension count, views with saved break bands and title block), `parameters`
     (named values, their units, configuration rows, the active row), `holes` (center, diameter, counterbore, thread), `assembly` (components grounded or free, joints by type and angle),
     `camera_view`,
     `camera_moved`, and `all` / `any` to combine them. A step without a check is read and continued;
   - `hints`: one to five, from gentle to explicit;
   - `introduces`: the glossary ids it explains first. Add new ideas to `content/concepts.json`; each is
     introduced by exactly one step in the whole curriculum.
   A lesson whose commands don't fit a release manifest (a host takes at most 128) sets
   `"host_needs": ["command-namespaces"]` and lists its own commands in `plugin/learn/plugin.next.json`:
   the release plugin leaves it out, and the next build carries it, granting whole command
   namespaces (`"drawing.*"`). Lesson 49 is the first.
4. **Use only what SolidCraft has.** `solidcraft-cli commands --id <command>` shows a command's parameters.
   Button names and shortcuts in hints come from SolidCraft's own guide. If a lesson needs something
   SolidCraft lacks, file an issue upstream and teach around it; never fake it.
5. **Write every word yourself.** Never copy text, structure, images or exercises from another product's
   tutorials. American spelling.
6. **Check it.** `npm run ci && npm run replay` must pass. Then play it in both modes with the development
   window: `npm run present`.

`schema/lesson.schema.json` documents every field.

## Privacy

Learn sends nothing from your computer: your name, your progress and your designs stay on it.
The plugin has no way to reach the internet. SolidCraft itself asks GitHub for the plugin and its updates, and has its own
setting for usage statistics.

## License

Code: MIT (`LICENSE`). Lesson content in `content/`: CC BY 4.0 (`content/LICENSE.md`). Packages by others inside the plugin:
`plugin/learn/CREDITS.txt`. The zip carries all three as `LICENSES.txt`, and each release has a `SHA256SUMS.txt`.
Making a release: [docs/release.md](docs/release.md).
