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
| A full storage or too many calls ... | found by checking each call against the source of SolidCraft 0.70.0, see below |
| The fuel tool also measures opening the panel ... | it measured the re-check only |

We could not fetch the drafts anew. They come from the `origin/wip/` branches that were already in this copy, at the
commits above. **Compare those three with your latest before merging.** The folder with the lane's name and `.in` isn't here either.

Every test file of the three drafts is there. `record-replies.test.mjs`, `player-start-over.test.mjs`, `search.test.mjs`,
`search-cases.json` and `content/index.json` are the drafts' files, byte for byte.

## What the check against SolidCraft 0.70.0 found

Read line by line, we found no name, type or signature that wouldn't compile. Two things would have cost a learner
their press:

1. **Full storage.** The app ends the whole run at the first value that doesn't fit, so "try, then make room and try
   again" could never work, in the base either. `room.rs` now counts first, to the byte, as the app does.
2. **Too many calls.** A run may make 256. Start over on a design with 60 sketches came to more. It now reads designs of up
   to 40 sketches, looks at the design once less, and stops while 120 calls are left; the design is then put back.

Also: when Start over can't know how the step began, a press on it said nothing. Now it asks whether to build the step again in
a new design. The first sentence of that question changed, since "something is changed or gone" isn't always the reason.

## Decisions where drafts and base met

### Fuel of the re-check

| Where | Decision |
|---|---|
| Limits (300,000 / 500 / 500,000 / 100,000) | The draft's, unchanged. |
| Reading in a listener | All through the draft's `run_for`, `read_sketch` and `judged`. The base's later additions (`last_check`, `in_hand`, the saved flag) now come after what is kept back is checked. What couldn't be read says nothing, and Next judges it. |
| `saved` for a check | Read from the window, so it is added after the short reading. The shared test copies it over, since the short reading drops it. |
| `keep()` | A full storage drops the log first, as in the base, but by counting before it stores. |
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
estimate 72 KB, more than the 64 KiB there are. When something doesn't fit, these make way, in this order, in the next build:

1. the log;
2. what Start over kept (after that it offers a new design instead);
3. the page of a lesson left behind (Start still goes on in it);
4. the search that is on.

A log line, a page left behind and a search are never worth a press: without the room they are left out, and nothing says
so. The release build has no log and no Start over. It stores as before, so there a full storage still ends the press.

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
- The fuel numbers are estimates. `npm run fuel:next` now has a line for opening the panel with a search in it.
- The 120 calls kept for the rest of a press are counted by hand. A very long press (building up to a late step) can still
  run out of its 256 calls in the lesson's own commands, as it could before.
- That one start of a step and the storage estimate are as large as we think.
- Start over and Find in the real app: whether the same design gives the same sum, and whether the list flickers while typing.
- The new commands of the next build (`edit.checkpoint` and others) and their replies are read in the source of SolidCraft
  0.70.0, not run. `cargo test` proves only our side; the plugin's own test cases and a try in the app prove the rest.

## For the owner to decide

1. **Release build:** Start over stays out of it, since its 128 commands are used up. Drop some, or leave it so?
2. **Permission:** the next build's review screen would show `solid.*`, broader than what we use. Fine?
3. **A looked-up lesson followed to its end** doesn't count as done. We kept to "looking up is no progress". Should the end count?
4. **Recommended next** starts at the front, also for someone who began at lesson 40. Start still goes on where they were.
5. **Fuel in CI** fails over 900,000. With estimated limits, the first run may fail; then change the numbers in `lib.rs`.

6. **Release build with full storage:** it needs about 20 learners who are far along. Give it the same order, or leave it?

No lesson needs a change for this, so there is no table of lessons.
