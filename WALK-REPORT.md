# Beginner walk: SolidCraft Learn

Walked on 2026-12-20 in SolidCraft 0.68.0 at 1600 × 1000. Installed `raykholo/solidcraft-learn` through File > Settings > Plugins > Install from URL > Review package > Install. The installed package identifies itself as SolidCraft Learn 0.1.1. No recovery dialog appeared.

All app actions used clicks, keys and text through the supplied bridge. No lesson, plugin or application source was read during the walk. Afterward, local lesson JSON was read to identify step IDs and compare hints. Findings describe the installed package; local content may differ. Screenshot filenames sometimes say “next” before a delayed transition completed; the image itself is the evidence. There are 243 screenshots, including every reached lesson step and both Watch repeats.

## Ranked findings

### 1. The installed course contains only ten lessons

- **Where:** install / panel; lessons 11 and 12.
- **What happened:** The Lessons tab ends at “10. Shell and hole.” Arrow Down, End and Page Down did not reveal more entries. Local content inspected afterward includes `11-sketch-tools` and `12-sweep-loft`. A beginner expects the installed course to contain the promised twelve lessons.
- **Kind:** stuck.
- **Screenshot:** [walk/11-00-list.png](walk/11-00-list.png), [walk/11-00-list-end.png](walk/11-00-list-end.png).
- **Suggested fix:** Publish an installable package containing all twelve lessons, and display its course version and lesson count in the panel. Verify the URL installation against the release contents.

### 2. A normal rectangle exhausted the automatic check budget

- **Where:** `08-first-part/channel-sketch`.
- **What happened:** After I opened a sketch on the top face and drew the channel rectangle, the panel said the check listener used all 1,000,000 fuel and could not refresh. It still said four lines were needed while the rectangle was visible. Check and Next did not resolve the state. After two Hint clicks, Show me created another channel sketch and restored progression. A beginner expects drawing a rectangle to be checked without a technical resource error.
- **Kind:** bug / check fails wrongly.
- **Screenshot:** [walk/08-08-next.png](walk/08-08-next.png), [walk/08-07-retry.png](walk/08-07-retry.png), [walk/08-07-show.png](walk/08-07-show.png).
- **Suggested fix:** Reduce the work performed by refresh checks and recover the panel after a failed refresh. Preserve and inspect the user's existing sketch instead of requiring a duplicate demonstration sketch.

### 3. Show me does not reliably repair the flange task

- **Where:** `05-revolve/flange-profile`, `05-revolve/revolve-flange`.
- **What happened:** In Your turn, Show me placed the flange rectangle below the tube's floor line. My full-turn revolve with Operation = Join left two bodies; the check correctly reported two. After two Hint clicks, Show me displayed a flange and allowed Next, but the browser still listed `Body1` and `Body1 (1)`. In the clean Watch repeat the rectangle was above the floor line and the final browser contained one body. A beginner expects the same construction in both modes and one joined body when the panel says it is done.
- **Kind:** bug / check passes wrongly.
- **Screenshot:** [walk/05-08-show.png](walk/05-08-show.png), [walk/05-10-join.png](walk/05-10-join.png), [walk/05-10-result.png](walk/05-10-result.png), [walk/05-11-next.png](walk/05-11-next.png), [walk/05-08-watch.png](walk/05-08-watch.png), [walk/05-11-watch.png](walk/05-11-watch.png).
- **Suggested fix:** Make the demonstration use the same world-space rectangle in both modes, verify face contact with the tube, and recheck the actual one-body result after Show me before allowing progression.

### 4. The notch check says Done before drawing the notch

- **Where:** `04-extrude/notch-rectangle`.
- **What happened:** I entered the new face sketch, which said “No geometry yet.” The notch step immediately said “Done. Press Next to go on.” I had not drawn its rectangle. A beginner expects Done to refer to the current task, not the supplied plate outline.
- **Kind:** check passes wrongly.
- **Screenshot:** [walk/04-06-next.png](walk/04-06-next.png).
- **Suggested fix:** Count geometry in the active notch sketch only; require its rectangle to overlap the plate's right boundary.

### 5. The panel clips the instructions and moves its buttons

- **Where:** panel; especially `03-pin-it-down/hole-place`, `05-revolve/half-section`, `06-fillet-chamfer/several-edges`.
- **What happened:** Prose is split into widely spaced, centered rows. Long tasks stop mid-sentence above the status area. Adding a hint or a Done message moves Next, Hint and Show me. Some repeated clicks consequently hit a different row or empty space. A beginner expects a readable paragraph, a complete task and stable controls.
- **Kind:** layout.
- **Screenshot:** [walk/03-11-position.png](walk/03-11-position.png), [walk/05-03-next.png](walk/05-03-next.png), [walk/06-05-next.png](walk/06-05-next.png).
- **Suggested fix:** Render narration and tasks as wrapping paragraphs, provide a visible accessible scroll area, and anchor the navigation controls. Keep the full task visible independently of glossary text.

### 6. Hint repeatedly produced no visible help

- **Where:** panel; `01-look-around/front-view`, `orbit`, `zoom`; `03-pin-it-down/pin-corner`, `hole-place`; `05-revolve/flange-profile`, `revolve-flange`; `06-fillet-chamfer/several-edges`; `09-mirror-pattern/pattern-ring`; `10-shell-hole/counterbored-hole`.
- **What happened:** At these stuck points I clicked Hint twice without seeing usable new guidance, then used Show me. A hint did eventually become visible at the notch step (“Rectangle is on the Sketch tab”). Post-walk JSON inspection shows useful hints exist for some early tasks, including Ctrl+1 and mouse gestures, but these were not visible during those attempts. A beginner expects each Hint click to visibly reveal help.
- **Kind:** wrong or missing hint.
- **Screenshot:** [walk/01-04-hint1.png](walk/01-04-hint1.png), [walk/01-04-hint2.png](walk/01-04-hint2.png), [walk/03-05-hint2.png](walk/03-05-hint2.png), [walk/09-07-hints.png](walk/09-07-hints.png).
- **Suggested fix:** Put hints in a dedicated, automatically visible area with “Hint 1 of N”; keep the button stationary. Confirm both hints are visible on the installed release before treating Show me as the next recovery action.

### 7. The first camera exercise assumes knowledge it is meant to teach

- **Where:** `01-look-around/front-view`, `orbit`, `zoom`.
- **What happened:** “Turn the camera to the front view” describes a result without identifying a control. “Orbit” and “Zoom” similarly omit the physical mouse action in the main task. Two hints did not visibly help. Show me performed these tasks. The bridge also exposes no drag or wheel action, so manual orbit and wheel zoom could not be faithfully exercised through the supplied controls.
- **Kind:** stuck / misleading narration.
- **Screenshot:** [walk/01-04-next.png](walk/01-04-next.png), [walk/01-06-next.png](walk/01-06-next.png), [walk/01-07-next.png](walk/01-07-next.png).
- **Suggested fix:** Replace the front-view task with “Press Ctrl+1 to look straight at the front of the block.” Replace orbit with “Hold the right mouse button over the model and drag sideways to look from another angle.” Replace zoom with “Point at the block and turn the mouse wheel to zoom in, then turn it the other way to zoom out.” Add drag and wheel support to the walk bridge separately.

### 8. Pinning the rectangle contradicts the named corner

- **Where:** `03-pin-it-down/pin-corner`.
- **What happened:** My loose rectangle was above and left of the origin. Show me pinned its bottom-right corner, although the task says bottom-left. Subsequent dimensions enlarged it beyond the screen. A beginner expects the pictured result to match the named corner.
- **Kind:** misleading narration.
- **Screenshot:** [walk/03-04-next.png](walk/03-04-next.png), [walk/03-05-show.png](walk/03-05-show.png), [walk/03-07-next.png](walk/03-07-next.png).
- **Suggested fix:** Select the actual geometric bottom-left corner for the demonstration. Replacement hint: “Undo the loose rectangle. Choose Rectangle, click the origin for the bottom-left corner, then click above and to its right for the opposite corner.” Frame the whole rectangle after dimensions change.

### 9. Sketch panels hide the area the task asks me to use

- **Where:** `04-extrude/notch-rectangle`, `05-revolve/flange-profile`.
- **What happened:** Entering a face or Front sketch placed the required right edge behind the sketch controls and Learn panel. I could not see where to draw the notch or flange. Show me subsequently reframed the model so the geometry was visible. A beginner expects the working area to remain in the unobstructed canvas.
- **Kind:** layout / stuck.
- **Screenshot:** [walk/04-06-next.png](walk/04-06-next.png), [walk/05-08-next.png](walk/05-08-next.png), [walk/04-06-show-result.png](walk/04-06-show-result.png).
- **Suggested fix:** Fit sketches to the unobstructed viewport when opening them, reserving space for both panels.

### 10. Coordinate tasks omit the steps needed to place geometry precisely

- **Where:** `06-fillet-chamfer/several-edges`; `09-mirror-pattern/pattern-ring`; `10-shell-hole/simple-hole`, `counterbored-hole`.
- **What happened:** I was asked to choose edges by coordinates and make a circular pattern around an offset axis without instructions for locating those edges or constructing that axis. For the first hole I guessed a point on the floor and set diameter 4 and Extents = All; Done appeared without my ever entering (20,20). The later top view shows the two holes at different vertical positions, although both tasks ask for Y = 20. A beginner expects guidance for entering the coordinates and a check that verifies them.
- **Kind:** wrong or missing hint / check passes wrongly.
- **Screenshot:** [walk/06-05-next.png](walk/06-05-next.png), [walk/09-07-next.png](walk/09-07-next.png), [walk/10-06-result.png](walk/10-06-result.png), [walk/10-08-show.png](walk/10-08-show.png).
- **Suggested fix:** Add a preceding exercise that creates and names the offset axis using real UI controls. Explain the Hole dialog's Reference 1 and Reference 2 placement workflow, with illustrated selections and offsets. Validate hole centers as well as volume. Highlight the specific edges for the multiple-edge task.

### 11. Typing after opening Install from URL goes to the window behind it

- **Where:** install.
- **What happened:** I clicked Install from URL and typed the repository. It appeared in Preferences search behind the modal, while the repository field remained empty. Clicking that field explicitly let me continue. A beginner expects the new dialog's input to receive typing.
- **Kind:** bug.
- **Screenshot:** [walk/00-04-url.png](walk/00-04-url.png).
- **Suggested fix:** Focus the repository field when the modal opens and prevent background inputs from receiving text.

### 12. Package review exposes internal-looking entry names

- **Where:** install.
- **What happened:** Review package lists `start`, `pick`, `next`, `back`, `show`, `hint`, `watch` and “Available by command.” These do not explain what will appear for the learner. A beginner expects friendly action names and a short explanation of permissions.
- **Kind:** layout / misleading narration.
- **Screenshot:** [walk/00-06-review-result.png](walk/00-06-review-result.png).
- **Suggested fix:** Replace the entry description with “Adds a Learn panel with lessons, hints, guided demonstrations and checks of your current design.” Keep detailed command identifiers in an expandable technical section.

### 13. Next can fail immediately after a successful modeling action

- **Where:** `04-extrude/extrude-plate`.
- **What happened:** After Done in Extrude, Next produced “The design, editing context or plugin settings changed while the plugin ran. Nothing was applied.” The plate was present and the task said Done. Closing the error and retrying advanced normally. A beginner expects Next to wait for the finished action to settle.
- **Kind:** bug.
- **Screenshot:** [walk/04-04-next.png](walk/04-04-next.png).
- **Suggested fix:** Disable Next during pending design updates or refresh and retry its read-only transition when the design revision changes.

## Completion and assistance

“Yes” means the panel reached its ending and completion mark, including recovery through Show me. It does **not** mean every task was independently completed. Minutes are approximate elapsed screenshot spans, rounded up, excluding installation and reporting. Hint counts count attempted clicks, even when nothing visible appeared. Button movement makes the notch count a minimum.

| Lesson | Finished | Hints used | Show me used | Minutes |
|---|---|---:|---|---:|
| 1. Look around | Yes, assisted | 6 | front view, orbit, zoom (3) | 2 |
| 2. Your first sketch | Yes, manual | 0 | 0 | 2 |
| 3. Pin it down | Yes, assisted | 4 | pin corner, circle position (2) | 4 |
| 4. Extrude | Yes, assisted | at least 2 | notch rectangle (1) | 4 |
| 5. Revolve | Yes in panel; manual join failed | 4 | flange profile, join recovery (2) | 5 |
| 6. Fillet and chamfer | Yes, assisted | 2 | multiple edges (1) | 3 |
| 7. Editing history | Yes, manual | 0 | 0 | 4 |
| 8. Your first real part | Yes, assisted | 2 | channel sketch after check failure (1) | 7 |
| 9. Mirror and pattern | Yes, assisted | 2 | circular pattern (1) | 5 |
| 10. Shell and hole | Yes, assisted; first hole position guessed | 2 | counterbored hole (1) | 4 |
| 11. Sketch tools | No: absent from installed list | 0 | 0 | — |
| 12. Sweep and loft | No: absent from installed list | 0 | 0 | — |
| 1 again, Watch | Yes | 0 | Automatic Watch actions only | ~2 |
| 5 again, Watch | Yes | 0 | Automatic Watch actions only | ~3 |

The initial Your turn selection occurred before Start; I selected Your turn again during lesson 1 step 3 and after starting each later lesson to ensure the task mode was active. The panel provides little persistent indication of mode. Watch repeats used clean designs and automatic actions; the clean revolve repeat ended with one body. No forbidden bridge commands were used. One attempted Ctrl+A key was rejected by the bridge; Backspace allowed normal field editing.

## What worked well

- The documented settings path exists and the plugin opens its Learn panel immediately after installation.
- The recipe, paper, floor and wall analogies explain unfamiliar CAD concepts well.
- Line, rectangle and circle tasks explain their click sequence clearly.
- Sketch completion feedback responds to actual drawing, and fully constrained geometry changes color as described.
- Editing the early width and extrusion rebuilt the later chamfer successfully.
- Timeline back and forward buttons worked for the rollback exercises.
- Mirror, rectangular pattern, shell, cut and fillet could be completed through ordinary dialogs.
- Clean Watch mode gives useful visible results without requiring command knowledge.

## Validation and remaining coverage

This was a real UI walkthrough, not a code change or automated test run. Ten installed lessons reached completion marks; every reached step was captured. Lessons 11 and 12 remain blocked by the installed package's contents. Independent completion remains unverified for the assisted tasks listed above. Manual drag orbit and wheel zoom remain untested because the supplied bridge does not expose those gestures. No build, cargo test, CI job, git commit or push was run.

## Network URLs

No URLs were fetched directly by shell or web tools. The only network-facing action was the authorized UI installation of `raykholo/solidcraft-learn`; the review dialog displayed `github.com/raykholo/solidcraft-learn` (https://github.com/raykholo/solidcraft-learn). The app's internal fetch URLs were not exposed by the UI and were not inspected.
