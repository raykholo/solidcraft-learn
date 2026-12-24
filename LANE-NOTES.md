# Listener fuel: notes

Nothing here has been compiled or run. The rule for this work was to write code only, so there are no measured
numbers yet, and the table before and after is still open. The commands that fill it are below.

## What is written

- `plugin/learn-src/src/slim.rs`: a reader written by hand. It builds only the parts named for each command, and of a
  sketch only what the step's check asks for (`needs` in `checks.rs` now also says plane, constraints and profiles).
- `plugin/learn-src/src/lib.rs`: `READABLE` and `too_long` are gone. While it reads, the listener asks the app how much
  fuel is left (`control.usage`) and stops at 300,000 plus 500 for each value it has built. With less than 100,000
  left it does not write the page at all.
- Several sketches are read newest first. A pass on those that were read counts; anything else waits for Next.
- `document.inspect` is no longer asked for sketch counts, which nothing read. The saved state leaves out empty keys.
- `tools/record-replies.mjs`, `plugin/fuel` and a CI step: record, measure, and fail over 900,000 or on any error.
- In the next build, opening the panel writes a whole saved page, not one line, so there 500,000 is kept back.
- The released build now says "Your turn. Press Next when it's done." when a design was too long to read, or when only
  Next can judge the step. Before, it said nothing, and the learner waited.
- `plugin/fuel --before old.wasm` makes the table before and after, and fails when a step that was told done no longer is.
  `--next` measures the next build, with a made-up window.
- Tests: the reader against serde_json, cut-off text, stopping early, and every case of `test/check-cases.json` judged
  from the whole reply and from the kept parts, which must agree.

## What was looked up, not run

- `control.usage` is in the plugin interface and in the host's code at the release tags v0.68.0 and v0.69.2. The host
  notes the fuel left at each call from the plugin, so the answer is current.
- The fields and parameters of `document.inspect`, `sketch.inspect` and `timeline.inspect` come from
  `solidcraft-cli commands --id` of 0.69.2.
- A second reading of the whole change, against the definitions it calls: `plugin/fuel` against the source of wasmtime
  51.0.2, the listener against `wit/plugin.wit`. Nothing was found that would not compile. The cases about a dragged
  sketch compared nothing in the reader's test, since they had no starting point; now they do.

## Unproven

1. That it compiles: both builds of the plugin, and `plugin/fuel` with wasmtime 51 (needs Rust 1.97 or newer).
   `plugin/fuel` has no `Cargo.lock` yet; the first cargo run writes one, to be committed.
2. That the check results are unchanged: `cargo test` for the plugin, with and without `--features next`.
3. `npm run ci`, with the comparison of our comments to the lesson texts.
4. The numbers 300,000, 500,000, 500 and 100,000. They are estimates. The 500,000 is for opening the panel, which the tool
   doesn't run: only `check` is measured. The app's own wasmtime may count fuel a little differently from 51.
   The tool prints "the most for judging and the page", which is what the 300,000 has to cover.
5. `test/replies` is empty. CI records its own; whether to keep a copy in the repository is open.
6. The recordings write 30.0 as 30, so a reply is slightly shorter than the real one. The tool's saved state is made up
   from the lesson, not taken from a real press.

## The table

    npm run plugin:build && npm run fuel:record
    npm run fuel -- --all --before old.wasm

`old.wasm` is `plugin/learn/learn.wasm` built at commit b150584. That version never asks for its fuel, so its reading and
judging would show as one number.

## For the owner

- `npm run fuel` is part of CI and fails over 900,000. With estimated numbers the first run may fail; then the numbers in
  `lib.rs` are what to change. The next build is only shown.
- This branch starts at b150584, as the checkout was given, not at learn-029 as asked. The two have gone separate ways:
  merging them conflicts in `lib.rs`, `package.json`, `plugin.next.json` and `tools/step-pictures.mjs`. learn-029 has
  "What Next found stays when a change can't be judged", which touches the same part of `lib.rs`. Which one goes first?
- Keep the recordings in the repository, or let CI make them each time? We suggest CI: they then always fit the lessons.
