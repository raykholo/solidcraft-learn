/** A host takes at most this many items in runtime.commands. */
export const LIMIT = 128;

const VIEW = { iso: "view.isometric" };

/**
 * Every command and standard view the lessons use. A lesson with host_needs is in the next build only
 * (build.rs leaves it out of the release component), so its commands count only there.
 */
export function commandsUsed(lessons, { next = false } = {}) {
  const used = new Set();
  const walk = (x) => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (x && typeof x === "object") {
      if (typeof x.command === "string") used.add(x.command);
      if (typeof x.view === "string") used.add(VIEW[x.view] ?? `view.${x.view}`);
      // Command parameters may have a view name (explode.show, drawing views).
      // They are data, not standalone camera actions. So are the view a check compares with and the one a picture is taken in.
      Object.entries(x).filter(([key]) => !["params", "check", "picture"].includes(key)).forEach(([, value]) => walk(value));
    }
  };
  for (const lesson of lessons) if (next || !lesson.host_needs?.length) walk(lesson);
  return used;
}
