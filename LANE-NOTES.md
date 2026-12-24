# Lane notes: three panel drafts on one branch

**Nothing was built, compiled, tested or linted.** That was the rule for this lane. Everything was read instead.
`tools/cases/known.mjs` is there, so the copy is the right one.

## What is here

| Commit | Draft |
|---|---|
| A check reads only what its step asks for, and stops before its fuel runs out | `learn-listener-fuel` (e9106ff) |
| Start over: takes back everything done since the step began | `learn-step-over` (42bb9c9) |
| Find a lesson or a step by a word, and look a step up without losing your place | `learn-find` (04483de) |
| After reading it all once more | our own fixes from reading the joined `lib.rs` top to bottom |

We could not fetch the drafts anew. They come from the `origin/wip/` branches that were already in this copy, at the
commits above. **Compare those three with your latest before merging.** The folder with the lane's name and `.in` isn't here either.

Every test file of the three drafts is there. `record-replies.test.mjs`, `player-start-over.test.mjs`, `search.test.mjs`,
`search-cases.json` and `content/index.json` are the drafts' files, byte for byte.

## Decisions where drafts and base met

### Fuel of the re-check

| Where | Decision |
|---|---|
| Limits (300,000 / 500 / 500,000 / 100,000) | The draft's, unchanged. |
| Reading in a listener | All through the draft's `run_for`, `read_sketch` and `judged`. The base's later additions (`last_check`, `in_hand`, the saved flag) now come after what is kept back is checked. What couldn't be read says nothing, and Next judges it. |
| `saved` for a check | Read from the window, so it is added after the short reading. The shared test copies it over, since the short reading drops it. |
| `keep()` | The base's: a full storage drops the log first. |
| `find` and `topic` | They have a press's fuel but judge the step as the re-check does. What they read is counted from zero again before the step is judged. |
| `tools/ci-plugin.sh` | Runs the same fuel steps as CI now. |

### Start over

| Where | Decision |
|---|---|
| The short look at a design | The fuel draft no longer keeps how many curves a sketch has, but Start over compares that. The next build keeps it, the release build doesn't. Without this the button would always have been on. A new test holds it. |
| Whole replies | Only a press reads them (`run_whole`), never a listener. |
| Entry name | `again` stays the name of Start over. See below for the other one. |
| Commands | `plugin.json` has exactly 128, none twice. The next build adds 18, so 146, which `build-plugin.mjs` shortens to patterns. |

### Find

| Where | Decision |
|---|---|
| Progress | A looked-up step is marked `visit` and `progress::record` writes nothing for it. This also holds when someone follows the looked-up lesson to its end. |
| The own lesson | A visit never pushes it out of the one place for a lesson left behind. It also comes first when both fit the open design. The very design a lesson runs in beats any likeness. |
| Start on the page that asks for a new design | If none was opened, it goes back to the learner's own step. |
| `to_step` and `again_at` | Only one of the two is ever kept. The draft put `again_at` back after `begin`; our `begin` never clears it too early, so that went. |
| Another learner | One function clears everything of the last one's lesson. Before, `left`, `to_step` and `again_at` could stay. |
| Lists | Find writes the list and its fields; the step's cells stay with the page and the re-check. |

### Storage

About 33 keys at most, of 128. With 20 learners who finished everything, a full log and the largest start of a step, we
estimate 72 KB, more than the 64 KiB there are. So when it is full, first the log goes (58 KB then), and next what Start over
kept. The button is gray for that step, and the progress is saved.

## Rename in `wip/learn-now-you`

That branch uses `again` for something else, in more places than the entry. All need another name; we suggest **`now-you`**:

1. The entry, in both manifests, and the button's id and `on_press` in `controls.rs`.
2. The cell `/can_again` (`/can_now_you`). Both would write the same one.
3. The test file `plugin/learn/tests/again-before-a-lesson.json`: same name, other content.
4. The tutor's commands `again` and `check-again` in `tools/tutor.mjs` and `tutor/SKILL.md`.
5. In Rust: the function `again()` in `lib.rs` clashes in reading with `mod again` and `state["again"]`. The mode value `again`
   and the progress key `again` don't clash, but another name is easier to follow.

## To run, in this order

1. `npm run index`. It has to write `content/index.json` anew: ours is the draft's file, and the lessons changed since.
   The rows in `test/search-cases.json` may need a look then.
2. `npm run ci`.
3. `cargo test` in `plugin/learn-src`, once without and once with `--features next`.
4. `npm run plugin:build && npm run plugin:build:next && npm run plugin:test`.
5. `cargo test --manifest-path plugin/fuel/Cargo.toml`. The first run writes a `Cargo.lock`, to be committed.
6. `npm run fuel:record && npm run fuel -- --all --before old.wasm`, then `npm run fuel:next`.

`tools/ci-plugin.sh` does steps 3 to 6 without the comparison.

## Unproven

- That it compiles, in either build, and that any old or new test passes.
- `tools/check-split.mjs`: a small script of our own looked for runs of five words in the added lines only, and finds none now.
- The fuel numbers are estimates. The fuel tool measures `check` only: not opening the panel with a long search in it. Its
  made-up state has no kept start, so for the next build it measures slightly too little.
- That one start of a step and the storage estimate are as large as we think.
- Start over and Find in the real app: whether the same design gives the same sum, and whether the list flickers while typing.
- The new commands of the next build (`edit.checkpoint` and others) are taken from the draft's notes. We found only
  `browser.visibility` in the released control documentation.

## For the owner to decide

1. **Release build:** Start over stays out of it, since its 128 commands are used up. Drop some, or leave it so?
2. **Permission:** the next build's review screen would show `solid.*`, broader than what we use. Fine?
3. **A looked-up lesson followed to its end** doesn't count as done. We kept to "looking up is no progress". Should the end count?
4. **Recommended next** starts at the front, also for someone who began at lesson 40. Start still goes on where they were.
5. **Fuel in CI** fails over 900,000. With estimated limits, the first run may fail; then change the numbers in `lib.rs`.

No lesson needs a change for this, so there is no table of lessons.
