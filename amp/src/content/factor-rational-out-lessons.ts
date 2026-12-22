import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const senses = {
  term: "term-expression",
  terms: "term-expression",
  product: "product-multiply",
};

export const factorRationalOutMethods: Record<string, ProblemMethod> = {
  "factor-rational-out": {
    goal: "Write an expression such as $-3x + 5$ as a fraction or a negative number times an expression in parentheses.",
    intuition:
      "In $-3x + 5$, the parts joined by + or − are called terms: $-3x$ and $5$. A number in front of parentheses multiplies every term inside. So $-\\frac{1}{2}(6x - 10)$ equals $-3x + 5$. Factoring out $-\\frac{1}{2}$ goes the other way. Divide each term by $-\\frac{1}{2}$ to find what must be inside.",
    senses,
    terms: ["factor-out", "distributive-property"],
    method: [
      "Divide each term by the number you are factoring out. To divide by a fraction, multiply by the fraction turned over: dividing by $\\frac{2}{3}$ is multiplying by $\\frac{3}{2}$.",
      "Keep track of signs. Dividing by a negative number changes the sign of every term.",
      "Write the number, then the results in parentheses. Multiply back to check.",
    ],
    watch:
      "Divide both terms, and change both signs when the number is negative. Dividing by $\\frac{1}{2}$ makes a number twice as large, not half as large.",
  },
};

export const factorRationalOutPrinciples: Record<string, string> = {
  "factor-rational-out":
    "Since $-\\frac{1}{2} \\cdot 6x = -3x$ and $-\\frac{1}{2} \\cdot (-10) = 5$, we get $-3x + 5 = -\\frac{1}{2}(6x - 10)$. In general, for any number $k \\ne 0$, $ax + b = k\\left(\\frac{a}{k}x + \\frac{b}{k}\\right)$. This is the distributive property, $k(p + q) = kp + kq$, read from right to left.",
};

export const factorRationalOutLessons: Lesson[] = [
  chainLesson({
    id: "factor-rational-out-lesson",
    title: "Factoring out a fraction or a negative number",
    summary:
      "A number in front of parentheses multiplies everything inside. To pull a number out in front, divide everything by it. This works for fractions and for negative numbers too.",
    senses,
    templateIds: ["factor-rational-out"],
    objectives: [
      "Factor a fraction out of an expression with two terms.",
      "Factor a negative number out and get every sign right.",
      "Check a factored expression by multiplying back.",
    ],
    openingTitle: "Undo the multiplying",
    opening: [
      "Start with $\\frac{1}{2}(8x + 6)$, where $x$ stands for a number. The $\\frac{1}{2}$ multiplies both parts inside: half of $8x$ is $4x$, and half of 6 is 3. So $\\frac{1}{2}(8x + 6) = 4x + 3$.",
      "Now go backward. Begin with $4x + 3$ and pull out $\\frac{1}{2}$. What must be inside the parentheses? Something whose half is $4x$, which is $8x$, and something whose half is 3, which is 6.",
      "Each part of an expression that is joined by + or − is called a term. Pulling a number out is called factoring it out. You divide every term by that number.",
      "Dividing by $\\frac{1}{2}$ asks how many halves there are, so it doubles: $4 \\div \\frac{1}{2} = 8$. In general, dividing by a fraction is the same as multiplying by the fraction turned over.",
      "A negative number, a number less than 0, changes signs. $4x + 3$ with $-\\frac{1}{2}$ pulled out is $-\\frac{1}{2}(-8x - 6)$.",
    ],
    example: {
      prompt: "Factor $-\\frac{2}{3}$ out of $4x - 6$.",
      steps: [
        "Divide each term by $-\\frac{2}{3}$. That is the same as multiplying by $-\\frac{3}{2}$, the fraction turned over with the same sign.",
        "The $x$ term: $4x \\cdot \\left(-\\frac{3}{2}\\right) = -6x$.",
        "The number term: $-6 \\cdot \\left(-\\frac{3}{2}\\right) = 9$. A negative times a negative is positive.",
        "Write the number in front: $-\\frac{2}{3}(-6x + 9)$.",
        "Check: $-\\frac{2}{3} \\cdot (-6x) = 4x$ and $-\\frac{2}{3} \\cdot 9 = -6$.",
      ],
      answer: "$-\\frac{2}{3}(-6x + 9)$",
    },
    methodTitle: "Divide every term, then check",
    method: [
      "Write the number you are factoring out, then open parentheses.",
      "Divide each term by that number and write the results inside. For a fraction, multiply by the fraction turned over.",
      "If the number is negative, every sign inside is the opposite of the sign you started with.",
      "Multiply back. You must get the expression you started with.",
    ],
    formalTitle: "The distributive property, read backward",
    formal: [
      "The distributive property says $k(p + q) = kp + kq$. A number in front of parentheses multiplies each term inside.",
      "So for any $k \\ne 0$, $ax + b = k\\left(\\frac{a}{k}x + \\frac{b}{k}\\right)$. The two sides are equal for every value of $x$.",
    ],
    pitfalls: [
      "Dividing only the first term.",
      "Changing only one sign when the number is negative.",
      "Multiplying by the fraction when you should divide by it.",
    ],
    parentGuide:
      "Choose a value such as $x = 2$ and work out both forms. If the two answers differ, look for a sign that was not changed.",
  }),
];

export const factorRationalOutFacetMappings: FacetMapping[] = [
  {
    templateId: "factor-rational-out",
    facetId: "linear-expressions.7.EE.A.1",
    extent: "partial",
  },
];
