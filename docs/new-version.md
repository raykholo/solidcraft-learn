# A new SolidCraft is out: do the lessons still work?

`tools/new-version.mjs` compares two versions of `solidcraft-cli`, but only where the lessons, their checks and the
plugin touch them. It names the lessons and steps at risk and how to play just those.

## On release day

1. Get the command line tool of the new version. It is a download of about 175 MB, without the app.

   ```sh
   new=0.71.0
   d=$(mktemp -d)
   gh release download "v$new" -R tangency-labs/solidcraft -p "solidcraft-cli-$new-linux-x86_64.tar.gz" -p SHA256SUMS.txt -D "$d"
   (cd "$d" && grep " solidcraft-cli-$new-linux-x86_64.tar.gz\$" SHA256SUMS.txt | sha256sum -c - && tar xzf "solidcraft-cli-$new-linux-x86_64.tar.gz")
   cli=$(find "$d" -type f -name solidcraft-cli | head -1)
   gh release view "v$new" -R tangency-labs/solidcraft --json body --jq .body > "$d/notes.md"
   gh api "repos/tangency-labs/solidcraft/contents/docs/plugin-runtime.md?ref=v$new" -H 'Accept: application/vnd.github.raw' > "$d/groups.md"
   ```

2. Compare it with the version in `.solidcraft-version`. The old side is a `solidcraft-cli` too, or the file step 5 saved.

   ```sh
   npm ci
   node tools/new-version.mjs old.json "$cli" --notes "$d/notes.md" --new-groups "$d/groups.md"
   ```

3. Run the lines under **Play these**. The ones that build the plugin need Rust and `wasm-tools`. A lesson that fails there needs a change before learners get the new version.
4. Open the app for the steps under **Look at these steps**: a button was renamed or moved, and no replay sees that.
5. When all is well, save the new version as the next old side, and put its number into `.solidcraft-version`.

   ```sh
   node tools/new-version.mjs --describe "$cli" old.json --groups "$d/groups.md"
   ```

## Reading the report

| It says | It means |
|---|---|
| **Sure to break** (exit code 1) | A command, parameter, choice or reply field we use is gone or different, or a lesson names a button that isn't there. |
| **Possible** (exit code 0) | A default we rely on changed, a value differs, or only the wording of a description did. Play the lesson to know. |
| **Release notes** | Lines that name a tool, button or dialog field from the lessons. `!` marks a line about a change or a known problem. |
| **Good to know** | Nothing breaks, but we may want to act. |
| **Not compared** | What this run could not tell, and commands that neither version has. Read it before you trust "nothing we use changed". |

Exit code 2 means the comparison itself failed. `--json` gives the whole report as data. `--no-designs` skips the small
designs and takes seconds, but then units and values are not compared.

If one command in our manifest is gone, SolidCraft refuses the whole package, so every lesson is at risk. A command that
only our own build of the plugin calls is never more than possible: no learner's panel runs it.

A saved side keeps the small designs it was made with. When one of them changes in `DESIGNS`, the report says so and leaves
it out until the saved side is written again.

## What it can't see

- **Read or edit.** `solidcraft-cli commands` doesn't say which commands only read. The panel's own check after a change
  may run only those. The tool goes by the words "Read-only" in a description, which are not proof: `assembly.mass_properties`
  has them and is refused as an edit. `npm run plugin:test` runs the plugin itself.
- **Permission groups** are not in that list either. They come from the table in SolidCraft's `docs/plugin-runtime.md`.
- **Commands without a schema** are compared by their one-line description, so those findings are only ever possible. So are
  the findings for a command that has a schema in one version only.
- **Defaults** come from the schema or from the words "Default: …". A default inside a nested value isn't read. A default
  told in other words shows up as a changed one.
- **The camera** and whether a drawing is open: no replay shows those replies, so only their descriptions are compared.
- **The window**: dialogs, where a click lands, pictures. Release notes and the install gate cover part of it.
- **Geometry**: a shape that comes out differently from the same command. Only a replay shows that.

## When the lessons or checks change

- `node tools/new-version.mjs --used` writes `content/commands-used.json` again. The comparison always reads the lessons
  themselves; the file is there to look things up in, and to see in a pull request what a lesson newly depends on.
- A check that reads a new field needs a line in `FIELDS`, and a new read a line in `readsOf`, `PLUGIN_READS` or
  `TOOL_READS`, all in `tools/lib/command-diff.mjs`. If no small design shows the field, add one to `DESIGNS` in
  `tools/new-version.mjs`.

## Proposed: let GitHub do it

Not switched on. As `.github/workflows/new-version.yml` it looks for a new release every hour and compares it once.
A run that finds something sure to break fails, and GitHub reports that as for any failed run. The cache remembers which
versions were compared, so a broken one doesn't fail every hour.

```yaml
name: New SolidCraft
on:
  schedule:
    - cron: '17 * * * *'
  workflow_dispatch:
permissions:
  contents: read
jobs:
  compare:
    runs-on: ubuntu-latest
    timeout-minutes: 45
    env:
      GH_TOKEN: ${{ github.token }}
    steps:
      - uses: actions/checkout@v4
      - id: v
        run: |
          echo "old=$(cat .solidcraft-version)" >> "$GITHUB_OUTPUT"
          echo "new=$(gh release view -R tangency-labs/solidcraft --json tagName --jq '.tagName | ltrimstr("v")')" >> "$GITHUB_OUTPUT"
      - id: done
        uses: actions/cache/restore@v4
        with:
          path: compared.txt
          key: compared-${{ steps.v.outputs.old }}-${{ steps.v.outputs.new }}
      - id: get
        if: steps.v.outputs.old != steps.v.outputs.new && steps.done.outputs.cache-hit != 'true'
        env:
          OLD: ${{ steps.v.outputs.old }}
          NEW: ${{ steps.v.outputs.new }}
        run: |
          for side in OLD NEW; do
            v=${!side}; d="$RUNNER_TEMP/$side"; f="solidcraft-cli-$v-linux-x86_64.tar.gz"; mkdir -p "$d"
            gh release download "v$v" -R tangency-labs/solidcraft -p "$f" -p SHA256SUMS.txt -D "$d"
            (cd "$d" && grep " $f\$" SHA256SUMS.txt | sha256sum -c - && tar xzf "$f")
            gh api "repos/tangency-labs/solidcraft/contents/docs/plugin-runtime.md?ref=v$v" -H 'Accept: application/vnd.github.raw' > "$d/groups.md"
            echo "$side=$(find "$d" -type f -name solidcraft-cli | head -1)" >> "$GITHUB_OUTPUT"
          done
          gh release view "v$NEW" -R tangency-labs/solidcraft --json body --jq .body > "$RUNNER_TEMP/notes.md"
          echo "$NEW" > compared.txt
      - if: steps.get.outcome == 'success'
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - if: steps.get.outcome == 'success'
        run: npm ci
      # Before the comparison, whose exit code may end the job.
      - if: steps.get.outcome == 'success'
        uses: actions/cache/save@v4
        with:
          path: compared.txt
          key: compared-${{ steps.v.outputs.old }}-${{ steps.v.outputs.new }}
      - if: steps.get.outcome == 'success'
        env:
          OLD: ${{ steps.get.outputs.OLD }}
          NEW: ${{ steps.get.outputs.NEW }}
        run: |
          set -o pipefail
          node tools/new-version.mjs "$OLD" "$NEW" --notes "$RUNNER_TEMP/notes.md" \
            --old-groups "$RUNNER_TEMP/OLD/groups.md" --new-groups "$RUNNER_TEMP/NEW/groups.md" | tee "$RUNNER_TEMP/report.txt" || code=$?
          { echo '```'; cat "$RUNNER_TEMP/report.txt"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
          exit "${code:-0}"
```
