import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

export const decimalModelChooseMethods: Record<string, ProblemMethod> = {
  "decimal-model-choose": {
    goal: "Choose the number line, strip, or grid that shows a stated decimal.",
    terms: ["tenth", "hundredth"],
    method: [
      "Read the decimal as tenths or hundredths.",
      "On a number line, check that 0 to 1 is cut into 10 equal parts for tenths, then count from 0.",
      "On a strip or a grid, the denominator is the number of equal parts in the whole.",
    ],
    watch:
      "A line from 0 to 10, or a line cut into 8 parts, does not show tenths just because the point is on the 7th mark.",
  },
};

export const decimalModelChoosePrinciples: Record<string, string> = {
  "decimal-model-choose":
    "A tenth is one of 10 equal parts of a whole. A hundredth is one of 100. On a number line, the point is that many equal steps from 0, and the steps must be the size the decimal names.",
};

export const decimalModelChooseLessons: Lesson[] = [
  chainLesson({
    id: "decimal-model-choose-lesson",
    title: "Match a decimal to its model",
    summary:
      "0.7 is 7 tenths. On a number line, that is 7 of 10 equal parts from 0 to 1. A strip shades 7 of 10 parts. A hundredths grid would shade 70 squares for the same amount.",
    templateIds: ["decimal-model-choose"],
    objectives: [
      "Choose the number line that shows a stated tenth or hundredth.",
      "Choose the strip or grid that shades a stated decimal.",
    ],
    openingTitle: "Count from zero",
    opening: [
      "0.7 means 7 tenths. The whole is cut into 10 equal parts, and you take 7 of them.",
      "On a number line from 0 to 1, those 10 parts are the spaces between the marks. Start at 0 and count 7 spaces.",
      "A line from 0 to 10 with a point at 7 shows the whole number 7, not 0.7.",
    ],
    example: {
      prompt: "Which number line shows a point at 0.7?",
      steps: [
        "0.7 is 7 tenths, so the line must run from 0 to 1 in 10 equal parts.",
        "Count 7 parts from 0. The point is past the middle.",
        "A point 3 parts from 0 is 0.3. A line cut into 8 parts is not tenths.",
      ],
      answer: "The line from 0 to 1 in tenths, with the point 7 parts from 0.",
    },
    methodTitle: "Match the parts to the decimal",
    method: [
      "Decide whether the decimal names tenths or hundredths.",
      "Check the whole: 0 to 1 for tenths, and 0 to 0.1 for hundredths of that tenth.",
      "Count the equal parts from 0, or count the shaded parts.",
    ],
    formalTitle: "Tenths and hundredths",
    formal: [
      "0.k is k tenths, which is k of 10 equal parts.",
      "0.0k is k hundredths, which is k of 100 equal parts.",
      "The point is k equal steps from 0 only when each step is the place the decimal names.",
    ],
    pitfalls: [
      "Counting from 1 instead of from 0.",
      "Using a line cut into 8 parts because the digit is 7.",
      "Reading 0.7 as the whole number 7.",
    ],
    parentGuide:
      "Draw a line from 0 to 1 and fold it into 10. Ask where 0.7 sits, then where 7 would sit on a line from 0 to 10.",
  }),
];

export const decimalModelChooseFacetMappings: FacetMapping[] = [
  {
    templateId: "decimal-model-choose",
    facetId: "decimal-fractions.tenths-hundredths-notation",
    extent: "partial",
    rationale:
      "Choosing a number line, tenths strip, or hundredths grid for a stated decimal from 0.01 to 0.99. Naming a shaded model by entry is a different response.",
  },
];
