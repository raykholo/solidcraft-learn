// Wrong answers a check still accepts, each with the reason it stays for now. tools/break-lessons.mjs lists them
// without counting them as a fault, and says so when one of them is refused after all: then its line can go.
export const KNOWN = {
  "sketch-tools/parallel: the left and right sides": "The next step but one asks how much can still move, and refuses it.",
  "parameters/extrude: 5 typed as a number": "A check can't read the text in a dialog yet. The step Long refuses it.",
  "components-joints/joint: at a corner of the base": "A joint gives no place. The step that turns the arm refuses it.",
  "construction-planes/slope-sketch: the flat sheet": "A check can't tell a slanted sheet yet. The outline drawn on it is refused.",
  "construction-planes/slope-sketch: the sheet above the plate": "As above.",
  "construction-planes/slope-sketch: the sheet standing up in front": "As above.",
  "coils-and-threads/thread: from the bottom edge": "The balance point is read from the first body only, and that is the spring.",
};
