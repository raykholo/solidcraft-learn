SolidCraft releases every few days, and twice a renamed or moved button or command broke a lesson before we noticed. `tools/new-version.mjs` compares two versions right after a release and names the lessons and steps at risk, so only those need to be played.

- It looks only at what the lessons, their checks and the plugin use: commands, parameters, choices, defaults, permission groups, ribbon buttons and the reply fields the checks read.
- What is sure to break comes first and gives exit code 1. What is only possible follows, then the command that plays those lessons, then the release note lines that name a tool the lessons use. `--json` gives the same as data.
- If nothing we use changed, it says so, and lists what it could not compare, such as a command neither version has.
- What only our own build of the plugin calls is listed as possible and puts no learner's lesson at risk.
- `content/commands-used.json` lists every command the course uses, with its values, lessons and steps. The tool writes it from the lessons.
- `docs/new-version.md` is the page for release day. It also holds a proposed workflow, which is not switched on.

Learners see no change. The unit tests and a comparison of two real versions have not been run yet.
