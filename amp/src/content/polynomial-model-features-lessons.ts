import { chainLesson } from "./chain-lesson-kit";
import type { ProblemMethod } from "./problem-lessons";

const method: ProblemMethod = {
  goal: "Read a graph or table in terms of its two quantities, or choose a graph from a description.",
  intuition:
    "A point on a graph tells a story about two quantities. For a box, the horizontal coordinate gives the cut size. The vertical coordinate gives the volume, the space inside the box. A high point shows the greatest volume, not the largest cut. For a track, height 0 means ground level. Negative height means the track is underground.",
  method: [
    "Name the quantity and unit on each axis or table heading. Read the input, the quantity chosen, before the output, the quantity calculated.",
    "Locate the requested feature: a high point, a zero, or a section that rises or stays above the horizontal axis.",
    "Interpret it using both quantity names and their units. For graph choices, check every feature in the description.",
  ],
  watch:
    "A positive output is above zero; an increasing output rises as the input grows. A falling curve can stay above zero.",
};

const principle =
  "A graph pairs each allowed input with its output. A zero is an input with output 0. An increasing interval is a set of consecutive inputs where larger inputs give larger outputs. A maximum is a greatest output on the stated domain, the allowed inputs. These features must be interpreted using the model's quantities and units.";

export const polynomialModelMethods = { "polynomial-model-features": method };
export const polynomialModelPrinciples = {
  "polynomial-model-features": principle,
};
export const polynomialModelLessons = [
  chainLesson({
    id: "polynomial-model-features-lesson",
    title: "Read a box or track model",
    templateIds: ["polynomial-model-features"],
    summary:
      "A graph connects two quantities. Read each coordinate with its quantity and unit to explain a high point, a ground crossing or a rising section.",
    objectives: [
      "Interpret the features of a volume or height model.",
      "Choose a graph that fits every part of a verbal description.",
    ],
    openingTitle: "Read both quantities",
    opening: [
      "You need to read coordinates and substitute numbers into formulas. In an ordered pair, the first number is horizontal and the second is vertical.",
      "A box's graph can rise and then fall as the cuts grow. Taller sides help at first, but larger cuts also shrink the base.",
      "A track's graph uses height above ground. A zero is an input where the height is 0, so the track meets the ground.",
    ],
    example: {
      prompt:
        "Squares are cut from an 18-inch square sheet to make a box. The cut size is $x$ inches. Its volume is $V(x) = x(18 - 2x)^2$ cubic inches, where the square means multiplying the base width by itself. The graph's highest point is $(3, 432)$. What does it mean?",
      steps: [
        "The horizontal coordinate, 3, is a cut size of 3 inches. The vertical coordinate, 432, is a volume of 432 cubic inches.",
        "Check the dimensions: height 3 inches and base width $18 - 2(3) = 12$ inches give volume $3 \\times 12 \\times 12 = 432$ cubic inches.",
        "The point is highest, so no other allowed cut gives a larger volume. Cuts before it increase volume; cuts after it decrease volume.",
      ],
      answer: "A 3-inch cut gives the greatest volume, 432 cubic inches.",
    },
    methodTitle: "Name, locate, interpret",
    method: method.method,
    formalTitle: "Features and allowed inputs",
    formal: [
      principle,
      "For sheet width $s$, cut size $x$ gives height $x$ and base width $s - 2x$. Thus volume is $V(x) = x(s - 2x)^2$.",
      "Usable boxes have $0 < x < s/2$: the height and base width must both be positive. Zero-volume endpoints describe collapsed boundary cases.",
      "For a track, positive height means above ground. Increasing height means climbing. Ground crossings and high or low points are different features.",
    ],
    pitfalls: [
      method.watch!,
      "Keep input and output in order, with their units.",
      "Check every feature before choosing a graph; matching one zero is not enough.",
    ],
    parentGuide:
      "Ask what each coordinate measures before interpreting the point. Then ask whether the curve is rising, above zero, or both.",
  }),
];
