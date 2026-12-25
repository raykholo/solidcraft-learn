// All cases of this folder in one: lesson, step, and then what the learner does. For tools/break-lessons.mjs,
// beside the two older files.
import { MISTAKES as FROM_11 } from "./mistakes-11-30.mjs";
import { MISTAKES as FROM_31 } from "./mistakes-31-50.mjs";
import { MISTAKES as FROM_51 } from "./mistakes-51-70.mjs";
import { MISTAKES as FROM_71 } from "./mistakes-71-88.mjs";
import { MISTAKES as MORE } from "./mistakes-more.mjs";
import { MISTAKES as MORE_31, OTHER_WAYS as MORE_WAYS_31 } from "./more-31-49.mjs";
import { OTHER_WAYS as WAYS_FROM_11 } from "./other-ways-11-30.mjs";
import { OTHER_WAYS as WAYS_FROM_31 } from "./other-ways-31-50.mjs";
import { OTHER_WAYS as WAYS_FROM_51 } from "./other-ways-51-70.mjs";
import { OTHER_WAYS as WAYS_FROM_71 } from "./other-ways-71-88.mjs";

/** One table of several, step by step. A text says why there is no other way, so an answer in another table wins over it. */
export function merge(...tables) {
  const out = {};
  for (const table of tables) {
    for (const [lesson, steps] of Object.entries(table)) {
      out[lesson] ??= {};
      for (const [step, cases] of Object.entries(steps)) {
        const had = out[lesson][step];
        if (had === undefined || typeof had === "string") out[lesson][step] = typeof cases === "string" ? had ?? cases : { ...cases };
        else if (typeof cases !== "string") Object.assign(had, cases);
      }
    }
  }
  return out;
}

export const MISTAKES = merge(FROM_11, FROM_31, FROM_51, FROM_71, MORE, MORE_31);
export const OTHER_WAYS = merge(WAYS_FROM_11, WAYS_FROM_31, WAYS_FROM_51, WAYS_FROM_71, MORE_WAYS_31);
