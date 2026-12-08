import { chainLesson } from "./chain-lesson-kit";
import type { ProblemMethod } from "./problem-lessons";
const senses = { "line plot": "dot-plot", "line plots": "dot-plot" } as const;
const method: ProblemMethod = {
  goal: "Measure objects in halves or fourths of an inch, then record how many have each length.",
  intuition:
    "A ruler divides an inch into equal spaces. Two spaces make halves; four make fourths, also called quarters. A line plot puts one $X$ above a number line for each measured object.",
  terms: ["dot-plot", "fraction"],
  senses,
  method: [
    "Check that each object starts at 0. Read the whole inches, then count the equal spaces to its end.",
    "Find that length on the plot. Add one $X$ for that object, even when another object has the same length.",
    "Count the $X$ marks at each length, including 0. The counts added together must equal the number of objects.",
  ],
  watch:
    "Count spaces, not tick marks. The tick at 0 is the starting point, not the first part of an inch.",
};
const principle =
  "With four equal spaces per inch, each space measures one fourth of an inch. With two, each measures one half. Each object contributes exactly one $X$ at its measured length. Equal lengths share a stack, and unused lengths have count 0.";
export const measureFractionPlotMethods = { "measure-fraction-plot": method };
export const measureFractionPlotPrinciples = {
  "measure-fraction-plot": principle,
};
export const measureFractionPlotLessons = [
  chainLesson({
    id: "measure-fraction-plot-lesson",
    title: "From rulers to a line plot",
    summary: method.intuition!,
    templateIds: ["measure-fraction-plot"],
    senses,
    objectives: [
      "Read half-inch and quarter-inch ruler marks.",
      "Build a line plot with one $X$ per object.",
    ],
    openingTitle: "Measure one object at a time",
    opening: [
      "Each ruler starts at 0. An end two quarter-inch spaces past 2 inches is 2 1/2 inches from 0.",
      "Measure each object before counting the repeated lengths. Empty marks on the plot keep the steps equal.",
    ],
    example: {
      prompt:
        "Five straws start at 0. Three end one quarter-inch space past 2 inches; two end three quarter-inch spaces past 2 inches. Make the line plot.",
      steps: [
        "One quarter past 2 is 2 1/4 inches. Three straws have that length, so put 3 $X$ marks there.",
        "Three quarters past 2 is 2 3/4 inches. Put 2 $X$ marks there.",
        "Keep 2 and 2 1/2 on the scale with count 0. Check: 3 plus 2 is 5 $X$ marks for 5 straws.",
      ],
      answer: "2 inches: 0; 2 1/4 inches: 3; 2 1/2 inches: 0; 2 3/4 inches: 2",
    },
    methodTitle: "Read, plot, count",
    method: method.method,
    pitfalls: [
      method.watch!,
      "One $X$ per different length loses repeated measurements. Use one $X$ per object.",
    ],
    formalTitle: "Every object contributes one mark",
    formal: [principle],
    parentGuide:
      "Ask your learner to point to each object's end, name its length, and add exactly one $X$ at that length.",
  }),
];
