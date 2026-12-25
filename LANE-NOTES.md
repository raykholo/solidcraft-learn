# Lane notes: messages a beginner can act on

## What is written

- `plugin/learn-src/src/plain.rs` (new) turns what the checker found into sentences. It compares the check with the design: how much too wide or too tall, which side, how far too far left, right, to the front, to the back, too low or too high.
- `needed()` in `lib.rs` now also gets the check and the design it was judged on, and uses `plain.rs`. Messages that were already plain stay as they were, apart from a shorter one for a sketch on the wrong plane, which was over 240 characters.
- `say` is optional on each entry of `boxes` and `holes`, and on `exploded_view`: in both checkers and in the schema, with eleven new shared cases. For an exploded view it stands in for the words about how the parts moved, not for a view that is missing or hidden. It may have 225 characters, so that it stays under 240 with "Not quite." in front.
- The test `every_message_of_every_lesson_is_one_a_beginner_can_act_on` reads `content/lessons`, makes each check fail in many ways, and prints lesson, step and sentence for each refusal.

## What the second reading changed

The public CI log of the first draft was read. That draft compiled, and 41 of 42 Rust tests passed. Two things were red, and both should be mended now:

- **Four messages with coordinates** (`threaded-holes`: `head-seat`, `tap`; `capstone-drawer-handle`: `left-tap`, `right-tap`). The code looked for " hole at (", but a thread or a counterbore stands between the two words. `names_hole` looks for both parts.
- **`check-split.mjs`**: five words about an icon in History also stand in a lesson. They are worded differently now.

These would have told a learner something wrong:

- **An earlier hole or part got the blame.** Many steps list only their own new one. One is named now only when no other unlisted one is less than twice as far off. Otherwise the general sentence comes.
- **A point out of place** was measured in the open or last sketch, also when the checker had judged another. Both now go by the same sketch (`judged_sketch`) and the same curves (`own_curves`).
- **Too little freedom was called too much** where a step asks for at least so many ways to move.
- **Of several overlaps only one was told.** Now the message says how many there are and how many there should be. Names with brackets stay whole.
- **A rule that is there too often** read as one still needed.
- **A hole at the wrong height** names the height, also when it is off sideways too.
- **Of several ways to do a step**, a lesson's own sentence could come with coordinates in front.
- **"2 to 3 lines" with 5 there** read as lines still needed. No lesson has such a range yet.

## Unproven

The changes of the second reading were not compiled, tested or linted. Still to run, in this order:

1. `cargo test --manifest-path plugin/learn-src/Cargo.toml --lib -j 4`
2. the same with `--features next`
3. `npm ci`, then `npm run ci`

Also open:

- The lesson replays never ran: the run stopped before them.
- `tools/check-split.mjs`: some of the new phrases were looked up in the lessons by hand, not all of them.
- When a new hole or part is far off and an earlier, unlisted one is much nearer, the earlier one is still blamed. A lesson ends that by listing the earlier ones too.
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

- **Which branch goes in.** `wip/learn-messages-port` carries the first draft of this work on to `learn-029`, with its own second reading. It names one side of a part where this branch tells the size. We suggest taking that one, and from here only what it lacks: the count of overlaps, a rule that is there too often, a hole's height told together with its sideways error, the range "2 to 3", and the schema test for `say`.
- This branch starts from `main`, the copy this lane was given, not from `learn-029` as the brief says. Those two conflict in `lib.rs`, `plugin.next.json` and `tools/step-pictures.mjs` even without this work.
- "Left", "right", "front" and "back" are those of the part seen from the front. Someone who has turned the view sees them otherwise.
- The presenter's own window still shows the checker's words as they are. It is for development, so it was left alone.
