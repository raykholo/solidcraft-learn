# Lane notes: messages a beginner can act on

## What is written

- `plugin/learn-src/src/plain.rs` (new) turns what the checker found into sentences. It compares the check with the design: how much too wide or too tall, which side, how far too far left, right, to the front, to the back, too low or too high.
- `needed()` in `lib.rs` now also gets the check and the design it was judged on, and uses `plain.rs`. Messages that were already plain stay as they were, apart from a shorter one for a sketch on the wrong plane, which was over 240 characters.
- `say` is optional on each entry of `boxes` and `holes`, and on `exploded_view`: in both checkers and in the schema, with eleven new shared cases. For an exploded view it stands in for the words about how the parts moved, not for a view that is missing or hidden. It may have 225 characters, so that it stays under 240 with "Not quite." in front.
- The test `every_message_of_every_lesson_is_one_a_beginner_can_act_on` reads `content/lessons`, makes each check fail in many ways, and prints lesson, step and sentence for each refusal.

## Unbuilt and unproven

This lane was told to write code only, so nothing was compiled, tested or linted. The code was read through, no more. Still to run, in this order:

1. `cargo test --manifest-path plugin/learn-src/Cargo.toml --lib -j 4`
2. the same with `--features next`
3. `npm ci`, then `npm run ci`

Where a surprise is most likely:

- The Rust has never met the compiler.
- The new test may still list messages to fix. Its designs are made up, so it shows how the words read, not how likely each one is.
- `tools/check-split.mjs`: likely phrases were looked up in the lessons by hand, not all of them.
- Nobody has read the new messages in the panel.

## Ten steps that would gain most from their own `say`

The numbers can't tell what went wrong here, and the lesson can.

1. `draft-and-split / split` (box): which half is checked, and which plane splits it.
2. `move-copy-scale / rotate` (box): the corner to turn around.
3. `move-copy-scale / scale` (box): the corner that stays put.
4. `pattern-on-path / pattern` (boxes): copies along the curve, turned like the first.
5. `gears / large-pivot` (box of the gear): the gear sits down on the support.
6. `assembly-patterns / mirror` (box of the mirrored block): across which plane.
7. `weldment-details / brace` (box of the gusset): the inner corner it belongs in.
8. `capstone-frame / trim` (boxes of the legs): the legs end under the rail.
9. `exploded-view / lift` (exploded view): the number to type beside the slider.
10. `threaded-holes / head-seat` (hole): the second hole, and the step for the screw head.

## For the owner to decide

- This branch starts from `main`, the copy this lane was given, not from `learn-029` as the brief says. Those two conflict in `lib.rs`, `plugin.next.json` and `tools/step-pictures.mjs` even without this work.
- "Left", "right", "front" and "back" are those of the part seen from the front. Someone who has turned the view sees them otherwise.
- The presenter's own window still shows the checker's words as they are. It is for development, so it was left alone.
