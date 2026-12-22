import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** A point or an axis crossing of a curved graph, said in its story. */
export const curvePointMeaningContent = workContent([
  {
    id: "curve-point-meaning",
    title: "What a point on a curved graph means",
    goal: "Say what a point on a curved graph means in its story.",
    summary:
      "A graph can show how something changes with time. Each point on it is one short fact: at this time, there is this much. The two axes, the number lines at the edges, tell what each number measures.",
    objectives: [
      "Read a point as a time and an amount.",
      "Say what it means when the curve meets one of the axes.",
    ],
    intuition:
      "Picture a graph of the height of a ball. Time goes across and height goes up. The point $(2, 18)$ is above 2 on the time axis and level with 18 on the height axis. So 2 seconds after the throw, the ball is 18 feet high. At the left edge no time has passed, so the height there is the height at the start. Where the curve comes down to the bottom axis the height is 0, and the ball is on the ground.",
    terms: ["y-intercept", "x-intercept"],
    method: [
      "Read the names of the two axes and their units.",
      "Take the first number of the point as the time. Take the second as the amount.",
      "On the upright axis the time is 0. This is the start.",
      "On the bottom axis the amount is 0.",
      "Say it as one sentence with both units.",
    ],
    watch:
      "Keep the order: across first, then up. The point $(2, 18)$ is not about 18 seconds.",
    principle:
      "A point $(a, b)$ on the graph of an amount over time says that the amount is $b$ at time $a$. The point $(0, b)$ on the $y$-axis is called a $y$-intercept, and it gives the starting amount. A point $(a, 0)$ on the $x$-axis is called an $x$-intercept, and it gives a time when the amount is 0.",
    example: {
      prompt:
        "A graph shows the water in a barrel, $y$ gallons, for $x$ hours after it starts to leak. It meets the $x$-axis at $(9, 0)$. What does this point mean?",
      steps: [
        "The first number, 9, is a number of hours.",
        "The second number, 0, is a number of gallons.",
        "So 9 hours after the leak starts, there are 0 gallons. That means the barrel is empty.",
      ],
      answer: "The barrel becomes empty 9 hours after it starts to leak.",
    },
    methodTitle: "Across, then up",
    methodText: [
      "Put a finger on the point. Go straight down to read the time, and straight across to read the amount.",
      "A point tells the amount at one time. To speak about a change you need two points. To say that an amount is the greatest, look at the whole curve.",
    ],
    formal:
      "A graph of $y$ against $x$ is the set of all points $(x, y)$ in which $y$ is the amount at time $x$. The curve between two points need not be straight, so the amount may change faster at some times than at others.",
    pitfalls: [
      "Swapping the time and the amount.",
      "Reading the amount at a time as the change since the start.",
      "Taking a marked point as the highest one only because it is marked.",
    ],
    parentGuide:
      "Draw a curve for something at home, such as the water in a tub while it drains. Point to a place on the curve and ask what was happening then.",
  },
]);

export const curvePointMeaningFacetMappings: FacetMapping[] = [
  {
    templateId: "curve-point-meaning",
    facetId: "qualitative-graphs.core",
    extent: "partial",
  },
];
