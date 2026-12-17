import type { ProblemMethod } from "./problem-lessons";

const location: ProblemMethod = {
  goal: "Choose the point at a given fraction or decimal location.",
  intuition:
    "A unit is the distance between consecutive whole numbers. Equal spaces divide that distance into equal fractional steps.",
  method: [
    "Find two consecutive whole-number labels. Count the spaces between them to find the value of one space.",
    "Count from a labeled value. Values increase to the right or upward; negative values lie left of or below zero.",
    "For a pair, read the horizontal coordinate first and the vertical coordinate second. Check both on the same graph.",
  ],
  watch:
    "Count spaces, not marks. A small tick need not represent one whole unit.",
};
const equivalence: ProblemMethod = {
  goal: "Explain why two fraction models represent the same amount.",
  intuition:
    "Cutting a piece into smaller pieces changes the piece count. It does not change the length or amount covered.",
  method: [
    "Check that both wholes have the same length. On number lines, compare the distance from 0 to 1.",
    "Find how many smaller pieces fit inside one larger piece. Use that grouping in the whole and the selected part.",
    "Compare the shaded lengths or the points' distances from zero. Equal lengths on equal units represent equal fractions.",
  ],
  watch:
    "More pieces can be smaller pieces. Compare the amount represented, not just the counts.",
};
export const standardPartsMethods: Record<string, ProblemMethod> = {
  "line-equality-reason": equivalence,
  "strip-equality-reason": equivalence,
  "measurement-description": {
    goal: "Describe what each data value measures, how it was collected, and its unit.",
    intuition:
      "A dataset is a collection of recorded values. Each value describes one measured quantity for one person, object, or trial.",
    method: [
      "Identify what one value tells about one person, object, or trial. This measured quantity is the attribute.",
      "Trace the procedure, including where a measurement starts and stops or what counts as a success.",
      "Name the unit and any rounding. Check the full description against the collection procedure.",
    ],
    watch:
      "How many observations were collected differs from what each observation measures. A time of day differs from elapsed time.",
  },
  "rearranged-total": {
    goal: "Tell whether moving objects changes how many there are.",
    intuition:
      "Moving objects changes their places. It does not add or take away an object.",
    method: [
      "Match the objects in the two pictures.",
      "Check whether any object came or went. Count each object once.",
    ],
    watch:
      "One group shown twice is still one group. Do not add the two views together.",
  },
  "recount-order": {
    goal: "Compare counts that start at different ends of a group.",
    intuition:
      "Counting tells how many objects there are. The last number stays the same when each object is counted once.",
    method: [
      "Start at one end and count each object once.",
      "Start at the other end. Count each object once and compare the last numbers.",
    ],
    watch: "Count the starting object once. Do not skip it or count it twice.",
  },
  "rational-horizontal": location,
  "rational-vertical": location,
  "rational-pair": location,
};
