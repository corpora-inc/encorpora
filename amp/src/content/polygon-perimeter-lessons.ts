import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

export const polygonPerimeterMethods: Record<string, ProblemMethod> = {
  "polygon-perimeter": {
    goal: "Find the distance around a shape with straight sides, or find one side when the distance around is given.",
    intuition:
      "Walk once around the edge of a shape and come back to where you began. The distance you walked is called the perimeter. Each straight part of the edge is a side. So the perimeter is the lengths of all the sides added together.",
    senses: { side: "side", sides: "side" },
    terms: ["perimeter", "polygon"],
    method: [
      "Count the sides, so you know how many lengths to use.",
      "To find the perimeter, add the length of every side. If the sides are all equal, multiply one side by the number of sides.",
      "To find a missing side, add the sides you know. Then subtract that sum from the perimeter.",
    ],
    watch:
      "Use every side exactly once, even a side with no label when all sides are equal. On a grid, count the edges around the outside, not the squares inside.",
  },
};

export const polygonPerimeterPrinciples: Record<string, string> = {
  "polygon-perimeter":
    "A triangle with sides 3, 4 and 6 has perimeter $3 + 4 + 6 = 13$. A polygon is a closed shape with straight sides, and its perimeter $P$ is the sum of all its side lengths. If all $n$ sides have length $s$, then $P = n \\times s$. If one side is unknown, it equals $P$ minus the sum of the other sides.",
};

export const polygonPerimeterLessons: Lesson[] = [
  chainLesson({
    id: "polygon-perimeter-lesson",
    title: "The distance around any polygon",
    summary:
      "A polygon is a closed shape with straight sides. Its perimeter is the distance once around it. Add the lengths of all the sides to find it.",
    senses: { side: "side", sides: "side" },
    templateIds: ["polygon-perimeter"],
    objectives: [
      "Find the perimeter of a polygon with any number of sides.",
      "Find a missing side length when the perimeter is known.",
      "Find the perimeter of a figure drawn on a grid of unit squares.",
    ],
    openingTitle: "Go around once",
    opening: [
      "Picture a fence around a garden. The fence follows every side of the garden once and meets itself. Its length is the perimeter, the distance around.",
      "Say the garden has 5 sides: 4 meters, 6 meters, 5 meters, 7 meters and 3 meters. The fence needs $4 + 6 + 5 + 7 + 3 = 25$ meters.",
      "The shape does not matter. A triangle has 3 lengths to add. A hexagon, a shape with 6 sides, has 6.",
      "Sometimes all the sides are equal. Then you add the same number again and again, so you can multiply. A hexagon with sides of 4 centimeters has perimeter $6 \\times 4 = 24$ centimeters.",
    ],
    example: {
      prompt:
        "A pentagon, a shape with 5 sides, has a perimeter of 40 centimeters. Four of its sides are 9, 6, 8 and 7 centimeters. How long is the fifth side?",
      steps: [
        "All 5 sides add up to 40, so the 4 known sides and the missing side make 40 together.",
        "Add the known sides: $9 + 6 + 8 + 7 = 30$.",
        "The missing side is the part of 40 that is left: $40 - 30 = 10$.",
        "Check by going all the way around: $9 + 6 + 8 + 7 + 10 = 40$.",
      ],
      answer: "10 centimeters",
    },
    methodTitle: "Count the sides, then add",
    method: [
      "Count the sides. Mark each side as you use its length, so none is missed or used twice.",
      "Add all the lengths to find the perimeter. For equal sides, multiply one length by the number of sides.",
      "For a missing side, add the lengths you know and subtract that sum from the perimeter.",
      "On a grid, trace the outside edge. Each edge of a small square is 1 unit long.",
    ],
    formalTitle: "Perimeter as a sum",
    formal: [
      "The perimeter of a polygon is the sum of the lengths of its sides. All the lengths must be in the same unit.",
      "If a polygon has $n$ sides and each has length $s$, its perimeter is $n \\times s$.",
    ],
    pitfalls: [
      "Leaving out a side that has no label.",
      "Giving the sum of the known sides as the missing side.",
      "Counting the squares inside a figure. That is its area, not its perimeter.",
    ],
    parentGuide:
      "Find a sign or a tile with more than 4 sides. Measure each side together, then lay a string around the edge and compare its length with the sum.",
  }),
];

export const polygonPerimeterFacetMappings: FacetMapping[] = [
  {
    templateId: "polygon-perimeter",
    facetId: "perimeter.3.MD.D.8",
    extent: "partial",
  },
];
