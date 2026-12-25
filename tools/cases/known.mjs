// Wrong answers a check still accepts, each with the reason it stays for now. tools/break-lessons.mjs lists them
// without counting them as a fault, and says so when one of them is refused after all: then its line can go.
export const KNOWN = {
  "sketch-tools/parallel: the left and right sides": "The next step but one asks how much can still move, and refuses it.",
  "capstone-bookend/round: the near one of the two top edges": "It takes away as much. Asking for both edges by place would refuse someone who rounds them in two goes.",
  "capstone-cookie-cutter/size: from the top tip to the bottom one": "The star is as high as it is wide.",
  "capstone-cookie-cutter/round: an inner edge on top": "It is as high as the right one, and the star is drawn by eye, so its length says nothing.",
  "capstone-soap-dish/rim: the lowest edge for one of them": "It takes away nearly as much. Asking for both edges by place would refuse someone who rounds them in two goes.",
  "capstone-bird-feeder-roof/slope-length: the slope on the right": "Both slopes are equally long, so the roof is the same.",
  "capstone-stepped-shaft/thread: from the step up": "The same thread, begun at the other end.",
  "capstone-hose-adapter/thread: from the step up": "The same thread, begun at the other end.",
  "capstone-stepped-shaft/chamfers: the edge of the step for the lowest one": "It takes away as much. Asking for both edges by place would refuse someone who cuts them in two goes.",
  "capstone-shelf-bracket/rib: sideways instead of into the corner": "The diagonal is drawn by eye, so its rib can be as big as this one.",
};
