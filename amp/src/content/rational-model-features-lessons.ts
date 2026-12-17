import { chainLesson } from "./chain-lesson-kit";
import type { ProblemMethod } from "./problem-lessons";

const method: ProblemMethod = {
  goal: "Interpret a model's points, rising intervals and long-run behavior using its two quantities.",
  intuition:
    "Sharing a fixed bill among more guests lowers each guest's share. If each guest also pays for a meal, the average bill stays above that meal cost. A graph shows this with a falling curve that levels off. A medicine model can rise to a peak and then fall. Read the time horizontally and concentration, the amount per liter, vertically.",
  method: [
    "Name the input and output, the quantities on the horizontal and vertical axes. Include their units.",
    "Find the requested point, rising section or value the output approaches. On a table, compare outputs as the inputs grow.",
    "Check the formula to tell whether an approached value is ever reached. A small positive fraction is not zero.",
    "For graph choices, check the start, direction, peak and tail against the entire description.",
  ],
  watch:
    "An average is a cost per guest, not the total bill. A curve can approach a value forever without reaching it.",
};
const principle =
  "A rational model is a fraction of polynomials, expressions made by adding constant multiples of whole-number powers of the input. Its denominator, the bottom expression, cannot be zero. A horizontal asymptote is a horizontal line the graph approaches as the input grows without bound. A peak gives a greatest output, not a last input.";

export const rationalModelMethods = { "rational-model-features": method };
export const rationalModelPrinciples = { "rational-model-features": principle };
export const rationalModelLessons = [
  chainLesson({
    id: "rational-model-features-lesson",
    title: "Read average cost and concentration models",
    templateIds: ["rational-model-features"],
    summary:
      "Read both quantities in a model. A point gives an input and output; a peak gives a greatest output. The far end of a graph shows what the output approaches.",
    objectives: [
      "Interpret points and peaks with their units.",
      "Distinguish an approached value from one actually reached.",
      "Choose a graph from a description of its features.",
    ],
    openingTitle: "Share a fixed cost",
    opening: [
      "You need to read coordinates, divide numbers and substitute into formulas. In an ordered pair, the horizontal input comes before the vertical output.",
      "A fixed hall bill of 180 dollars is shared among guests. With 20 guests, each pays 9 dollars toward the hall. With 60 guests, each pays 3 dollars.",
      "If food costs another 5 dollars per guest, the averages are 14 and 8 dollars. More guests reduce the hall share, but each still pays for food.",
      "Concentration means an amount per volume. A medicine concentration of 4 $\\text{mg/L}$ means 4 milligrams per liter of blood. A peak on its time graph gives the greatest concentration and when it occurs.",
    ],
    example: {
      prompt:
        "A club pays 180 dollars for a hall plus 5 dollars per guest. What does its average cost approach as the number of guests grows?",
      steps: [
        "Let $n$ be the positive guest count. The total bill is $180 + 5n$ dollars. Divide by $n$ to find the average per guest.",
        "$A(n) = \\frac{180 + 5n}{n} = 5 + \\frac{180}{n}$. The fixed bill is spread over more guests, so its share shrinks.",
        "The share $180/n$ approaches 0 but is positive for every positive guest count. Therefore the average approaches 5 dollars from above.",
      ],
      answer:
        "The average cost approaches 5 dollars per guest and stays above it.",
    },
    methodTitle: "Read the feature in context",
    method: method.method,
    formalTitle: "Peaks and long-run behavior",
    formal: [
      principle,
      "For fixed cost $F > 0$ and per-guest cost $c > 0$, the average for $n > 0$ guests is $A(n) = c + F/n$. It decreases toward $c$ and stays above $c$.",
      "A concentration model is $C(t) = at/(t^2+b)$, where $t$ is nonnegative time and $a$ and $b$ are positive constants. Here $t^2$ means time multiplied by itself.",
      "Its peak time is $\\sqrt{b}$, the positive number whose square is $b$. Concentration rises before that time, falls afterward and approaches 0 without reaching it again.",
      "For example, $C(t) = 16t/(t^2+4)$ peaks at 2 hours with 4 $\\text{mg/L}$. At both 1 hour and 4 hours, it is 3.2 $\\text{mg/L}$. The same concentration can occur before and after the peak.",
    ],
    pitfalls: [
      method.watch!,
      "Keep time and concentration in their coordinate order.",
      "Do not confuse a peak with a level that continues forever.",
      "Read an increasing interval in inputs, not output values.",
    ],
    parentGuide:
      "Ask what the curve approaches and why. For shared costs, separate the shrinking hall share from the cost charged for every guest.",
  }),
];
