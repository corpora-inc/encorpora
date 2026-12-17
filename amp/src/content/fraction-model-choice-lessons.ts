import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

export const fractionModelChoiceMethods: Record<string, ProblemMethod> = {
  "fraction-model-choice": {
    goal: "Choose the picture whose shaded part or shaded group matches a fraction.",
    terms: ["numerator", "denominator"],
    method: [
      "The denominator counts the equal parts in one whole, or the objects in one group.",
      "The numerator counts the shaded parts, or the objects you mean.",
      "Two pictures match when they shade the same share, even if one uses fewer, larger parts.",
    ],
    watch:
      "Equal parts matter. A shape cut into unequal pieces does not show the fraction just because the shaded count matches the numerator.",
  },
};

export const fractionModelChoicePrinciples: Record<string, string> = {
  "fraction-model-choice":
    "A fraction $\\frac{a}{b}$ means $a$ equal parts out of $b$. Pictures are equivalent when the shaded count over the total count names the same value.",
};

export const fractionModelChoiceLessons: Lesson[] = [
  chainLesson({
    id: "fraction-model-choice-lesson",
    title: "Choose the picture of a fraction",
    summary:
      "The denominator counts equal parts or objects. The numerator counts the ones you mean. Two pictures can show the same fraction with different counts.",
    templateIds: ["fraction-model-choice"],
    objectives: [
      "Choose the shape that shades a stated fraction in equal parts.",
      "Choose the group or strip that shows the same fraction.",
    ],
    openingTitle: "Count equal parts",
    opening: [
      "A fraction such as $\\frac{3}{4}$ means 3 equal parts out of 4.",
      "The parts have to be the same size. Four unequal pieces are not fourths.",
      "$\\frac{3}{4}$ is also 6 parts out of 8, because each fourth is two eighths.",
    ],
    example: {
      prompt: "Which strip shows the same amount as $\\frac{6}{8}$?",
      steps: [
        "$\\frac{6}{8}$ is 6 equal parts out of 8.",
        "Divide the top and the bottom by 2. $\\frac{6}{8}=\\frac{3}{4}$.",
        "A strip with 3 of 4 equal parts shaded shows the same amount.",
      ],
      answer: "The strip with 3 of 4 equal parts shaded.",
    },
    methodTitle: "Match the share, not one of the numbers",
    method: [
      "Read the denominator as the equal parts, or as the objects in the group.",
      "Read the numerator as the shaded parts, or as the objects named.",
      "For an equivalent picture, multiply or divide the top and the bottom by the same number.",
    ],
    formalTitle: "Equal parts and equivalent pictures",
    formal: [
      "$\\frac{a}{b}$ is $a$ of $b$ equal parts.",
      "$\\frac{a}{b}=\\frac{ka}{kb}$ when $k$ is a positive whole number.",
    ],
    pitfalls: [
      "Shading the unshaded count instead of the numerator.",
      "Keeping the numerator and changing only the denominator.",
      "Adding the same number to the top and the bottom.",
    ],
    parentGuide:
      "Fold a paper strip into 8 equal parts and shade 6. Then fold another into 4 and shade 3. Ask why they match.",
  }),
];

export const fractionModelChoiceFacetMappings: FacetMapping[] = [
  {
    templateId: "fraction-model-choice",
    facetId: "fraction-model.core",
    extent: "partial",
  },
];
