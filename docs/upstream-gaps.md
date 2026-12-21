# What a guided panel plugin still needs from SolidCraft

The Learn plugin (`plugin/`) runs on SolidCraft 0.68.0 today: a docked panel, Watch mode through
design commands, and Your-turn checks through a `design.changed` listener reading `document.inspect`
and `sketch.inspect`. These are the host capabilities it lacks, each with how the plugin works
around it now and the related upstream work we found (checked 2026-12-20). Each is one topic. Together they are proposed upstream as
[RFC 0015 amendment 4](https://github.com/tangency-labs/solidcraft/pull/35761), sections 4a to 4i in this order, plus 4j.

| # | Gap | Today in the plugin | Related upstream |
|---|---|---|---|
| 1 | **Controls panels from a component.** A panel declared with `controls` (ui_version 2) can't be returned by `ui-provider-v2.describe`, because the WIT `ui-v2` records have no `controls` case, and every run compares `describe` with the manifest. So a compiled plugin can't use the UI kit's labels, headings or wrapped text. | Plain item-list rows, wrapped at 40 characters by the plugin, with blank rows as spacing. | #35181 (controls built from data at run time), #27001 (closed), PR #23968 (controls, manifest only) |
| 2 | **Rich panel content.** Paragraph text that wraps to the panel width, headings, emphasis for terms, and small images (a lesson picture, a button's icon). | Same as 1; no pictures. | #33495 (images from granted folders, different case) |
| 3 | **Reading the view camera.** A plugin can move the view (`view.front`…, PR #18387) but can't read where it looks, and nothing tells it when the view changes. Lesson 1's "orbit" and "zoom" steps need both, as does any "look at it from the top" check. A `view.changed` listener event plus a read command for the current camera would cover it. | Camera steps show "Press Next when you have done it". Relative camera moves (`orbit_deg`, `zoom`) are left out, because `view.navigate` needs the current camera. | none found |
| 4 | **Pointing at the app's own UI.** Highlighting the button a step uses (Extrude, Finish Sketch) or the timeline marker, as the control channel's `ui.handles` and agent cursor do. Those are in the `app` group, which is too much to ask a learner to grant. | The narration and hints name the button instead. The lessons already say which control each step points at (`points_at`). | none found |
| 5 | **Timed events.** Something like `listeners` with `{"on": ["tick"], "every_ms": 30000}`, or a one-shot "call me back in N seconds", so a panel can show a hint after a pause or play Watch mode on its own. | A Hint button only; Watch moves on with Next. | none found (#33497 is about coalescing, not timers) |
| 6 | **A fresh design from a plugin.** `file.new` sits in the `file` group, whose consent screen speaks of reading and writing files. A lesson only needs an empty design in a new tab. | The panel asks the learner to choose File › New Design, then pick the lesson again. | none found |
| 7 | **Running plugins in the browser.** `craft-plugin-wasm` has no wasm32 backend, so no plugin runs in the web app. SolidCat is building one in the crate's shape, to propose upstream. | Desktop only. | none found |
| 8 | **Bundled or featured plugins.** A way for a build to ship a plugin preinstalled (still listed and removable in Preferences › Plugins), or to list it for one-click install. Install from URL already works for a public GitHub release. | Install from a zip. | PR #26362 (store build installs from files only) |
| 9 | **Undo of a plugin step from its panel.** Back in Watch mode can't undo the step it just played; the learner presses Ctrl+Z. | Back shows the previous step's text only. | #34427 (list steps and go back), #34630 |
| 10 (4j) | **Optional capabilities.** A manifest naming a capability the host lacks is refused at install, and a component importing an unknown interface fails to load, so one package can't use a new host feature and still install on older hosts. Proposed: `optional_capabilities` in the manifest, missing imports linked to stubs that return `unsupported`, and a confirmation listing only what this host grants. | Two packages from one source: `learn.zip` for releases and `learn-next.zip` for builds with the new capabilities. | RFC 0015 amendment 4, section 4j |

Everything else the course needs works from a plugin today: running every command the lessons use,
reading the design for checks, a listener on design changes, buttons that grey out through data
bindings, tabs, a progress bar, item lists, per-user storage for where the learner is, and the
consent screen asking for nothing beyond design commands.
