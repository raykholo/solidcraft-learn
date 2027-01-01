# The downloads for Mac, Windows and Linux

One small app, **SolidCraft Learn**. It finds SolidCraft, shows what the lessons may do, adds or updates them, and opens SolidCraft.
`setup/app` is the app, `setup/art` its pictures, `setup/package` what builds the downloads.

## What the app and the packages agree on

- The program is called `solidcraft-learn` (`solidcraft-learn.exe`). Its version is the one in `plugin/learn/plugin.json`.
- `LEARN_ZIP=<absolute path to learn.zip>` is set while it is built. The package is inside the program; nothing is downloaded.
- `LEARN_ICONS=<absolute folder>` is set while it is built: `icon-256.png` and `icon.ico`, made from `setup/art/icon.svg`.
- `--version` prints `solidcraft-learn <version>` and ends.
- `--status --json <file>`, `--install --yes --json <file>` and `--remove --yes --json <file>` work without a window. They write one
  JSON object and end with 0 or 1: `ok` true or false, `solidcraft` the version found or null, `installed` the version of the lessons
  in it or null, `message` one sentence. `--status` is ok when SolidCraft was found. Removing keeps the learner's progress.
- `--lang en|de` and `--theme light|dark` choose for this start only. Without them it follows the computer.
  `--page about` starts with About showing.
- `LEARN_SOLIDCRAFT=<path to solidcraft-cli>` and `LEARN_PLUGINS_DIR=<folder>` are for tests: use exactly these, look nowhere else.
- App id: `io.github.raykholo.solidcraft_learn`, on the Mac `io.github.raykholo.solidcraft-learn`.
- Files of a release, next to `learn.zip` and `SHA256SUMS.txt`: `SolidCraft-Learn-<version>-macos.dmg`, `SolidCraft-Learn-<version>-windows-setup.exe`,
  `SolidCraft-Learn-<version>-linux-x86_64.AppImage` with its `.zsync`, `solidcraft-learn_<version>_amd64.deb`. Never a second `.zip`:
  SolidCraft takes exactly one from a release.
- Enter presses the main button of the page that shows, so the checks can walk through it the way a person does.
- The licenses of what is built in are in `setup/app/third-party.txt`. The packages carry that file next to `LICENSE`.
