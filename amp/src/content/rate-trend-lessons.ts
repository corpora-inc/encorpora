import { graph } from "../math/scene/author";
import type { FacetMapping } from "./coverage";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";
import { chainLesson } from "./chain-lesson-kit";

/**
 * Method, principle and lesson for telling a quantity's direction from the
 * trend of its rate: a graph that rises can bend upward or downward, and so
 * can one that falls. The rate is always the signed rate of change.
 */

const senses = {
  interval: "interval",
  intervals: "interval",
  model: "model",
};
const noLink = ["rate", "rates", "period", "even", "turn", "range"];

export const rateTrendMethods: Record<string, ProblemMethod> = {
  "rate-trend-intervals": {
    goal: "Say whether a quantity is increasing or decreasing, and whether its rate of change is increasing or decreasing, from a graph or from a wave model.",
    intuition:
      "A car can keep moving forward while it slows down. Its distance still grows, but each second it grows by less. So a changing quantity raises two separate questions. Is the quantity going up or down? And is its rate of change going up or down? The rate of change is the slope of the graph, and it has a sign. A slope of $-5$ is less than a slope of $-2$. On a graph, the slope is increasing where the curve bends upward and decreasing where it bends downward.",
    senses,
    noLink,
    terms: ["rate-of-change", "midline"],
    method: [
      "Find the direction first. The quantity is increasing where the graph rises from left to right and decreasing where it falls.",
      "Then find how the rate changes. The rate is increasing where the graph bends upward, which is called concave up. It is decreasing where the graph bends downward, which is called concave down.",
      "Put the two answers together one interval at a time. The direction changes at a high or low point. The rate's trend changes where the bending changes.",
      "For a wave model, find the maximum, minimum and midline crossings on each side of the input. A wave bends downward above its midline and upward below it.",
    ],
    watch:
      "Keep the two questions apart, and keep the sign of the rate. A falling graph that gets steeper has a decreasing rate, because slopes such as $-2$ and then $-5$ are getting smaller.",
  },
};

export const rateTrendPrinciples: Record<string, string> = {
  "rate-trend-intervals":
    "On an interval, a function $f$ is increasing when its rate of change is positive and decreasing when it is negative. The rate of change is increasing where the graph of $f$ is concave up and decreasing where it is concave down. A point where the concavity changes is called a point of inflection. For $f(t)=A\\cos(B(t-h))+D$ with $A>0$, or the same with sine, the graph is concave down where $f(t)>D$ and concave up where $f(t)<D$.",
};

/** The lesson's graph: flat at $t=0$, a high point at 8, a low point at 16,
 * and changes of bending at 4, 12 and 20. */
const exampleFigure = {
  kind: "scene" as const,
  scene: graph({
    x: [0, 24],
    y: [0, 10],
    grid: [2, 1],
    tick: [4, 2],
    labels: "auto",
    axisNames: ["t (months)", "depth (m)"],
    frame: true,
  })
    .id("g")
    .curve(
      { f: "poly", c: [2, 0, 0.28125, -0.0234375] },
      { domain: [0, 8], ends: ["none", "none"], color: "accent" },
    )
    .curve(
      { f: "poly", c: [-22, 9, -0.84375, 0.0234375] },
      { domain: [8, 16], ends: ["none", "none"], color: "accent" },
    )
    .curve(
      { f: "poly", c: [170, -27, 1.40625, -0.0234375] },
      { domain: [16, 24], ends: ["none", "none"], color: "accent" },
    )
    .scene({
      title:
        "Graph of the depth against time: a smooth curve that rises and falls",
    }),
};

export const rateTrendLessons: Lesson[] = [
  chainLesson({
    id: "rate-trend-lesson",
    title: "Rising or falling, and how the rate changes",
    summary:
      "A quantity can go up while it slows down, or go down while it speeds up. To describe it, answer two questions. Is the graph rising or falling? And is it bending upward or downward? The first tells the direction of the quantity. The second tells whether its rate of change, the slope, is increasing or decreasing.",
    senses,
    noLink,
    templateIds: ["rate-trend-intervals"],
    objectives: [
      "From a graph, find every interval where a quantity is increasing or decreasing at an increasing or decreasing rate, and the times where the rate's trend changes.",
      "For a sine or cosine model, describe the quantity and its rate at one input by locating that input in the cycle.",
    ],
    openingTitle: "Two questions about one graph",
    opening: [
      "Water fills a tank quickly at first and then more slowly. The depth goes 2, 6, 8, 9 meters. It is increasing the whole time. But the gains are 4, then 2, then 1: the rate is decreasing. The graph rises and bends downward.",
      "Now the tank drains slowly at first and then faster. The depth goes 9, 8, 6, 2. The changes are $-1$, then $-2$, then $-4$. The depth is decreasing, and the rate is decreasing too, because $-4$ is less than $-1$. The graph falls and bends downward.",
      "So the bending tells how the rate changes, whichever way the graph is going. Bending upward means the slope is increasing. Bending downward means the slope is decreasing. A graph that bends upward is called concave up, and one that bends downward is called concave down.",
      "A wave such as $T(t)=8\\cos\\left(\\frac{\\pi}{12}(t-15)\\right)+21$ follows the same rule. Its midline is the level halfway between its highest and lowest values, here 21. Above the midline the wave bends downward. Below the midline it bends upward.",
    ],
    example: {
      prompt:
        "The graph shows the depth of water in a reservoir, in meters, for $0\\le t\\le 24$, where $t$ is the time in months after a study began. Rate means the signed rate of change, so a rate that goes from $-2$ to $-5$ is decreasing. On which intervals is the depth increasing at a decreasing rate?",
      figure: exampleFigure,
      choices: [
        "$4<t<8$ and $20<t<24$",
        "$0<t<8$ and $16<t<24$",
        "$4<t<12$ and $20<t<24$",
        "$0<t<4$ and $16<t<20$",
      ],
      steps: [
        "The depth is increasing where the graph rises as $t$ increases: on $0<t<8$ and $16<t<24$. It is decreasing on $8<t<16$.",
        "The rate is the slope of the graph. The slope is increasing where the graph bends upward: on $0<t<4$ and $12<t<20$. It is decreasing where the graph bends downward: on $4<t<12$ and $20<t<24$.",
        "Both conditions hold where a rising part bends downward: on $4<t<8$ and $20<t<24$.",
        "Check one of them. From $t=4$ to $t=8$ the graph still climbs, but it flattens as it nears the high point at $t=8$. The gains are getting smaller.",
      ],
      answer: "$4<t<8$ and $20<t<24$",
    },
    methodTitle: "Direction first, then bending",
    method: [
      "Mark where the graph rises and where it falls. That gives the direction of the quantity.",
      "Mark where the graph bends upward and where it bends downward. That gives the trend of the rate.",
      "Combine the two on each interval. For a wave model, locate the input between a maximum, a midline crossing and a minimum, a quarter cycle apart.",
    ],
    formalTitle: "Sign of the rate and concavity",
    formal: [
      "A function is increasing on an interval where its rate of change is positive and decreasing where its rate of change is negative.",
      "The rate of change is increasing on an interval where the graph is concave up and decreasing where the graph is concave down. A point where the concavity changes is a point of inflection.",
      "For $f(t)=A\\cos(B(t-h))+D$ or $f(t)=A\\sin(B(t-h))+D$ with $A>0$, the graph is concave down where $f(t)>D$ and concave up where $f(t)<D$. The points of inflection are the midline crossings.",
    ],
    pitfalls: [
      "Choosing every interval where the quantity increases, without checking how the graph bends.",
      "Reading a fall that gets steeper as an increasing rate. The rate is signed: $-5$ is less than $-2$.",
      "Taking a high or low point for the place where the rate's trend changes. The trend changes where the bending changes.",
    ],
    parentGuide:
      "Ask your learner to trace the graph with a finger and say two things for each part: going up or down, and bending up or down.",
  }),
];

export const rateTrendFacetMappings: FacetMapping[] = [
  {
    templateId: "rate-trend-intervals",
    facetId: "pcx-rate-patterns.core",
    extent: "partial",
  },
];
