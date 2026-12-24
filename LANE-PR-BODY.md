After each change to the design, the Learn panel checks how the step stands. It has a small fixed budget for that. In a
sketch with a few more lines the budget ran out, so the learner saw an error or had to press Next to be told.

What changes for a learner:

- More steps should be marked done by themselves, also when the sketch is larger or the design has several sketches.
- The error about the budget should no longer show. When a design is too large to look at in one go, the panel stops
  in time, says that Next will check the step, and Next checks it as before.

How it works:

- The panel builds only the parts of each answer that the step's check asks for, and passes over the rest.
- While it reads, it asks SolidCraft how much of the budget is left (`control.usage`, there since 0.68.0). The fixed
  limit of 5,000 bytes is gone.
- Of several sketches it reads the newest first. If that one proves the step done, the others don't matter.
- `npm run fuel:record` and `npm run fuel` measure every step of seven lessons. CI runs both, and fails when a run
  uses more than 900,000 of the 1,000,000.

Not yet built or measured: CI is the first to compile and run this.
