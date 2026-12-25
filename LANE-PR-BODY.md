When a step isn't right yet, the panel now says what is off in plain words, which way it is off, and what to click.

Before and after:

- "a body from (0, 0, 0) to (80, 50, 8)" is now "the part is 60 mm wide, and it should be 80 mm. Its right side stops short."
- "a 4.5 mm hole at (10, 20)" is now "a hole is 5 mm too far right and 2 mm too far to the front."
- "exploded component moves" is now "the parts are too close together."
- "exactly 0 degrees of freedom left (now 2)" is now "part of the sketch can still move, so a size or a place is missing."

Sheet rules, materials, joints, parameters, the configuration table, title blocks, overlaps and the numbers in a step's box are covered, too.

A lesson can give its own sentence (`say`) for each entry of `boxes` and `holes`, and for an exploded view. Both checkers use it. No lesson uses it yet.

A new test reads all lessons, makes each part of each check fail, and refuses a message with coordinates, inner names, more than 240 characters or more than three sentences.

When it can't tell which of several holes or parts is the new one, the panel says so in general words and doesn't blame one from an earlier step.

The first draft was compiled and tested in CI; the corrections after it have not been built or run yet. See LANE-NOTES.md.
