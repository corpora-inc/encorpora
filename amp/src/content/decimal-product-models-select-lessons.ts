import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

export const decimalProductModelsSelectMethods: Record<string, ProblemMethod> =
  {
    "decimal-product-models-select": {
      goal: "Select every hundredths model of a product of two tenths, including the same product turned the other way.",
      terms: ["tenth", "hundredth"],
      method: [
        "The product of two tenths is the overlap of that many columns and that many rows.",
        "Swapping rows and columns keeps the same overlap.",
        "A block with the same number of squares but different factors is a different product.",
      ],
      watch:
        "Matching only the number of shaded squares can pick a different pair of factors.",
    },
  };

export const decimalProductModelsSelectPrinciples: Record<string, string> = {
  "decimal-product-models-select":
    "Multiplication of tenths is commutative: $a$ tenths times $b$ tenths and $b$ tenths times $a$ tenths are the same number of hundredths. A different factor pair is a different product, even when the number of squares matches.",
};

export const decimalProductModelsSelectLessons: Lesson[] = [
  chainLesson({
    id: "decimal-product-models-select-lesson",
    title: "Both ways to see a product",
    summary:
      "Tenths times tenths make hundredths. Turning the overlap swaps the factors and keeps the product. Another pair of factors is a different multiplication.",
    templateIds: ["decimal-product-models-select"],
    objectives: [
      "Select both orientations of a product of two tenths.",
      "Reject a model that matches only the number of hundredths.",
    ],
    openingTitle: "Turn the block, keep the product",
    opening: [
      "Three tenths times eight tenths is a block 3 one way and 8 the other. That is 24 hundredths, or 0.24.",
      "Eight by three is the same 24 squares turned. Both models show the product.",
      "Four by six is also 24 squares, but it shows four tenths times six tenths, not three times eight.",
    ],
    example: {
      prompt: "Select the 2 models that show 0.2 × 0.6 = 0.12.",
      steps: [
        "0.2 times 0.6 is an overlap of 2 by 6.",
        "An overlap of 6 by 2 is the same product turned.",
        "An overlap of 3 by 4 is also 12 squares, and it shows 0.3 times 0.4.",
      ],
      answer: "The 2 by 6 overlap and the 6 by 2 overlap.",
    },
    methodTitle: "Match the factors, not only the squares",
    method: [
      "Read the two tenths in the equation.",
      "Keep a model whose sides are those two numbers, in either order.",
      "Leave out a model whose sides are a different pair, even if the square count matches.",
    ],
    formalTitle: "Same factors, either order",
    formal: [
      "$a$ tenths times $b$ tenths is $ab$ hundredths.",
      "$b$ tenths times $a$ tenths is the same $ab$ hundredths.",
      "Another pair with product $ab$ is a different multiplication.",
    ],
    pitfalls: [
      "Choosing every model with the same number of squares, including a different factor pair.",
      "Choosing the columns and the rows added together.",
      "Keeping only one orientation and missing the turned block.",
    ],
    parentGuide:
      "Build 2 rows of 6 tiles, then turn the rectangle. Ask whether it is still 12 tiles, and whether 3 rows of 4 is the same multiplication.",
  }),
];

export const decimalProductModelsSelectFacetMappings: FacetMapping[] = [
  {
    templateId: "decimal-product-models-select",
    facetId: "decimal-arithmetic.core",
    extent: "partial",
    rationale:
      "Selecting both orientations of a hundredths model for a product of tenths, and rejecting a same-size product of different factors. Entering the product is a different response.",
  },
];
