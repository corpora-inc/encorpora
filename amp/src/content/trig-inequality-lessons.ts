import type { FacetMapping } from "./coverage";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";
import { chainLesson } from "./chain-lesson-kit";

/**
 * Method, principle and lesson for trigonometric inequalities on one turn:
 * boundary angles from the equation, then the arc of the unit circle where
 * the condition is true, then the overlap of two arcs.
 */

const senses = {
  interval: "interval",
  intervals: "interval",
  period: "period",
  model: "model",
};
const noLink = ["turn", "right", "left", "part", "parts", "end", "ends"];

export const trigInequalityMethods: Record<string, ProblemMethod> = {
  "trig-inequality-intervals": {
    goal: "Find the angles in one turn, or the times in one cycle, where a sine or cosine condition is true.",
    intuition:
      "An inequality is a statement that one side is greater or less than the other, such as $\\sin\\theta>\\frac{1}{2}$. On the unit circle (the circle of radius 1 around the origin), $\\sin\\theta$ is the height of the point for the angle $\\theta$, and $\\cos\\theta$ is how far right it is. The height is exactly $\\frac{1}{2}$ at only two angles in a turn. Those two angles cut the circle into two arcs. The condition is true on all of one arc and false on all of the other. When two conditions are joined by “and”, keep the angles that lie on both of their arcs.",
    senses,
    noLink,
    terms: ["inequality", "unit-circle", "interval", "radian"],
    method: [
      "Replace the inequality sign with an equals sign and solve. The solutions are the boundary angles.",
      "The boundary angles cut the circle into two arcs. Test one angle on each arc to see where the condition is true.",
      "For two conditions joined by “and”, keep only the angles where both arcs overlap.",
      "Write the answer as an interval. Include an end only when the sign allows the two sides to be equal there.",
    ],
    watch:
      "Check that the answer is one unbroken stretch inside the stated interval, and that every end is open or closed as the signs say.",
  },
};

export const trigInequalityPrinciples: Record<string, string> = {
  "trig-inequality-intervals":
    "For $-1<v<1$, let $\\alpha=\\arccos v$ and $\\beta=\\arcsin v$. Then $\\cos\\theta>v$ exactly when $-\\alpha<\\theta<\\alpha$, and $\\sin\\theta>v$ exactly when $\\beta<\\theta<\\pi-\\beta$, each up to adding whole turns of $2\\pi$. The opposite inequalities hold on the rest of the circle. With $\\ge$ or $\\le$ the boundary angles are included. Two conditions joined by “and” hold on the intersection of their solution sets.",
};

export const trigInequalityLessons: Lesson[] = [
  chainLesson({
    id: "trig-inequality-intervals-lesson",
    title: "Where a sine or cosine inequality is true",
    summary:
      "A sine or cosine reaches a given value at only two angles in each turn. Those two angles are the boundaries. Between them the function stays on one side of the value. So an inequality is true on one whole arc of the circle, and two inequalities are both true where their arcs overlap.",
    senses,
    noLink,
    templateIds: ["trig-inequality-intervals"],
    objectives: [
      "Solve an inequality in sine or cosine on one turn and write the answer as an interval with correct ends.",
      "Find where a cosine condition and a sine condition both hold, and when a periodic model is above or below a level.",
    ],
    openingTitle: "Two boundary angles, two arcs",
    opening: [
      "Picture a point going once around the unit circle, the circle of radius 1 around the origin. For the angle $\\theta$, its height is $\\sin\\theta$ and its distance to the right of the center is $\\cos\\theta$.",
      "Ask where the height is more than $\\frac{1}{2}$. The height is exactly $\\frac{1}{2}$ at $\\theta=\\frac{\\pi}{6}$ and at $\\theta=\\frac{5\\pi}{6}$. On the arc above those two points the height is more than $\\frac{1}{2}$. On the rest of the circle it is less.",
      "So $\\sin\\theta>\\frac{1}{2}$ for $\\frac{\\pi}{6}<\\theta<\\frac{5\\pi}{6}$. The sign $>$ does not allow the two sides to be equal, so the ends are left out. With $\\ge$ (greater than or equal to) they would be included.",
      "The word “and” between two conditions asks for the angles where both are true at once. Mark each condition's arc and keep the overlap.",
    ],
    example: {
      prompt:
        "Find all values of $\\theta$, with $0\\le\\theta<2\\pi$, for which $\\cos\\theta<0$ and $2\\sin\\theta\\ge 1$.",
      steps: [
        "Solve $\\cos\\theta=0$ to get the boundary angles $\\frac{\\pi}{2}$ and $\\frac{3\\pi}{2}$. The cosine is negative on the left half of the circle: $\\frac{\\pi}{2}<\\theta<\\frac{3\\pi}{2}$.",
        "Divide $2\\sin\\theta\\ge 1$ by 2 to get $\\sin\\theta\\ge\\frac{1}{2}$. Solve $\\sin\\theta=\\frac{1}{2}$ to get $\\frac{\\pi}{6}$ and $\\frac{5\\pi}{6}$. The sine is at least $\\frac{1}{2}$ on the arc above them: $\\frac{\\pi}{6}\\le\\theta\\le\\frac{5\\pi}{6}$.",
        "Both hold where the two arcs overlap, from $\\frac{\\pi}{2}$ to $\\frac{5\\pi}{6}$. At $\\frac{\\pi}{2}$ the cosine is 0, which is not less than 0, so that end is left out. At $\\frac{5\\pi}{6}$ both conditions are true, so that end is included.",
        "Check $\\theta=\\frac{2\\pi}{3}$: $\\cos\\theta=-\\frac{1}{2}$ and $2\\sin\\theta=\\sqrt{3}\\approx1.73$. Both conditions are true.",
      ],
      answer: "$\\frac{\\pi}{2}<\\theta\\le\\frac{5\\pi}{6}$",
    },
    methodTitle: "Equation first, then test the arcs",
    method: [
      "Solve the matching equation to find the two boundary angles in the stated interval.",
      "Test one angle on each arc, or use the picture: sine is height, cosine is distance to the right.",
      "For “and”, keep the overlap. Decide each end from the signs.",
    ],
    formalTitle: "The solution sets",
    formal: [
      "For $-1<v<1$, the solutions of $\\cos\\theta>v$ in one turn are $-\\arccos v<\\theta<\\arccos v$, and the solutions of $\\sin\\theta>v$ are $\\arcsin v<\\theta<\\pi-\\arcsin v$. Here $\\arccos v$ is the angle from 0 to $\\pi$ whose cosine is $v$, and $\\arcsin v$ is the angle from $-\\frac{\\pi}{2}$ to $\\frac{\\pi}{2}$ whose sine is $v$.",
      "Adding a whole turn, $2\\pi$, to every angle gives the solutions in any other turn. The solution set of two conditions joined by “and” is the intersection, the set of angles that belong to both solution sets.",
    ],
    pitfalls: [
      "Stopping at one condition, or taking every angle where at least one condition holds.",
      "Using $\\frac{\\pi}{6}$ where the value calls for $\\frac{\\pi}{3}$: $\\sin\\frac{\\pi}{6}=\\frac{1}{2}$ but $\\cos\\frac{\\pi}{6}=\\frac{\\sqrt{3}}{2}$.",
      "Writing an arc that passes through the end of the stated interval as one piece. It breaks into two pieces there.",
    ],
    parentGuide:
      "Ask your learner to sketch a circle, mark the two boundary points, and shade the arc where the condition is true before choosing an answer.",
  }),
];

export const trigInequalityFacetMappings: FacetMapping[] = [
  {
    templateId: "trig-inequality-intervals",
    facetId: "trigonometric-equations.core",
    extent: "partial",
  },
];
