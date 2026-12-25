/**
 * The events a page gets that connects in the middle of a lesson: `kept` with `ev` added.
 *
 * The question whether to go on in a new design is left out. It belongs to the page where Start over was pressed, and
 * a page loaded later would ask it once more after a "Not now".
 */
export function keepForLater(kept, ev) {
  if (ev.type === "needs_new_design") return kept;
  if (ev.type === "step" || ev.type === "preparing" || ev.type === "lesson") return [ev];
  // Only the latest check matters.
  return [...(ev.type === "checked" ? kept.filter((e) => e.type !== "checked") : kept), ev];
}
