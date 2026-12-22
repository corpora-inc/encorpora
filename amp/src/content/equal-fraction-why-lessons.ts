import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const senses = { part: "part", parts: "part", whole: "whole" };

export const equalFractionWhyMethods: Record<string, ProblemMethod> = {
  "equal-fraction-why": {
    goal: "Find the fraction that names the same amount as a given fraction, and say why the two are equal.",
    intuition:
      "A fraction names equal parts of one whole. In $\\frac{1}{2}$, the bottom number, called the denominator, says the whole is cut into 2 equal parts. The top number, called the numerator, says we have 1 of them. Cut that half into 2 smaller equal parts. Now the whole has 4 parts and we have 2 of them, so the same amount is $\\frac{2}{4}$. Fractions that name the same amount are called equivalent fractions.",
    senses,
    terms: ["equivalent-fractions", "numerator", "denominator"],
    method: [
      "Check that both strips, or both number lines, are the same length.",
      "Look straight down from the end of the given amount, or from the given point. Count the parts of the second strip or line up to that place.",
      "Say why: find how many small parts are the same size as one large part.",
    ],
    watch:
      "Adding the same number to the top and the bottom changes the amount. Look at how many small parts fit in one large part.",
  },
};

export const equalFractionWhyPrinciples: Record<string, string> = {
  "equal-fraction-why":
    "If every part of a whole is cut into 2 equal pieces, there are 2 times as many parts in the whole and 2 times as many in the amount: $\\frac{3}{4} = \\frac{3 \\times 2}{4 \\times 2} = \\frac{6}{8}$. In general, $\\frac{a}{b} = \\frac{a \\times k}{b \\times k}$ for any whole number $k$ that is not 0. The two fractions name the same point on a number line.",
};

export const equalFractionWhyLessons: Lesson[] = [
  chainLesson({
    id: "equal-fraction-why-lesson",
    title: "Two fractions, one amount",
    summary:
      "A fraction names equal parts of a whole. Cutting the parts smaller changes how many there are, but not how much you have. So two fractions can look different and be equal.",
    senses,
    templateIds: ["equal-fraction-why"],
    objectives: [
      "Name the fraction equal to a given one, using strips or number lines.",
      "Explain why two fractions are equal by comparing the sizes of their parts.",
    ],
    openingTitle: "Cut the parts, keep the amount",
    opening: [
      "Take a paper strip and fold it into 2 equal parts. Shade 1 part. The shaded amount is one half, written $\\frac{1}{2}$.",
      "Now fold the strip again so that each half becomes 2 equal parts. The strip has 4 parts, and 2 are shaded. The shaded amount is now called $\\frac{2}{4}$.",
      "Nothing was added and nothing was erased. So $\\frac{1}{2} = \\frac{2}{4}$.",
      "The bottom number, the denominator, tells how many equal parts make the whole. The top number, the numerator, tells how many of them are shaded.",
      "A number line works the same way. Cut the space from 0 to 1 into 2 equal parts, or into 4. The point at $\\frac{1}{2}$ and the point at $\\frac{2}{4}$ are the same point.",
    ],
    example: {
      prompt:
        "Two strips are the same length. The first is cut into 3 equal parts and $\\frac{2}{3}$ is shaded. The second is cut into 6 equal parts. Which fraction of the second strip is the same amount, and why?",
      steps: [
        "Line up the strips. One third of the first strip is as long as 2 sixths of the second strip.",
        "The first strip has 2 thirds shaded. Each third is 2 sixths, so that is $2 \\times 2 = 4$ sixths.",
        "The equal fraction is $\\frac{4}{6}$. The reason is that each third is the same size as 2 sixths.",
      ],
      answer: "$\\frac{4}{6}$, because each third is the same size as 2 sixths",
    },
    methodTitle: "Line up, count, say why",
    method: [
      "Make sure the wholes are the same size. Fractions can be compared only when they are parts of equal wholes.",
      "Go straight down from the end of the shaded part, or from the point. Count the parts of the second strip or line up to that place.",
      "Find how many small parts are the same size as one large part. That is the reason the fractions are equal.",
    ],
    formalTitle: "Equivalent fractions",
    formal: [
      "Two fractions are equivalent when they are the same size, or name the same point on a number line.",
      "Cutting each of $b$ equal parts into $k$ equal pieces gives $b \\times k$ parts in the whole. An amount of $a$ parts becomes $a \\times k$ pieces. So $\\frac{a}{b} = \\frac{a \\times k}{b \\times k}$.",
    ],
    pitfalls: [
      "Adding the same number to the top and the bottom. $\\frac{1}{2}$ is not equal to $\\frac{3}{4}$.",
      "Keeping the top number. $\\frac{1}{4}$ is less than $\\frac{1}{2}$, because fourths are smaller than halves.",
    ],
    parentGuide:
      "Cut two equal strips of paper. Fold one into 4 parts and one into 8. Shade 3 fourths of the first, then ask how many eighths cover the same length and why.",
  }),
];

export const equalFractionWhyFacetMappings: FacetMapping[] = [
  {
    templateId: "equal-fraction-why",
    facetId: "equivalent-fractions.3.NF.A.3",
    extent: "partial",
  },
];
