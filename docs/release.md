# Making a release

There are two editions: 0.1.x for the SolidCraft everybody downloads (`plugin/learn/plugin.json`), and 0.2.x for our own
build of it (`plugin/learn/plugin.next.json`).

## Before the tag

1. Put the new number into the edition's file.
2. Write `docs/releases/v<number>.md`: what is new for a learner, in plain words, and which SolidCraft it needs.
   No list of commits. The tests and the release both stop without it.
3. Play lesson 1 and every lesson whose view or buttons changed, by hand, in the panel.
4. Install over the last release, with progress in it, and on a computer that never had it: `tools/learner-setup.sh update <zip>`
   and `install <zip>`. Accept everything it suggests. Your progress must still be there after the update.
5. Look at the panel in the light and the dark theme. Pictures, buttons and the last line of each step must be readable.

## The tag

Push `v<number>`. For 0.1.x the release build does the rest, and stops at the first thing that is wrong:

- it packs `learn.zip` with `LICENSES.txt` in it, and publishes it with your notes and `SHA256SUMS.txt`;
- it installs that zip the way a newcomer does, on the current and on the newest SolidCraft, and starts lesson 1;
- it keeps two pictures of each with the release, the page before Install and lesson 1. **Look at them**;
- only then it makes the release Latest, which is what **Install from URL** and **Update** take.

A 0.2.x release is made by hand with its own `learn.zip` before its tag build runs; that build then adds the checksum. Never make it Latest.

## Afterward, the same day

- `tools/learner-setup.sh`: the SolidCraft and Learn numbers in it.
- [Start here](start.md): still what a newcomer sees?

## Why the zip has no number in its name

SolidCraft takes exactly one zip from a release, and `releases/latest/download/learn.zip` has to stay the same address.
The number is in the release's name, in the package, and on the plugin's card.
