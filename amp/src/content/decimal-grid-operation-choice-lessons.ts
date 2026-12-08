import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const senses = { whole: "whole", part: "part" };

export const decimalGridOperationChoiceMethods: Record<string, ProblemMethod> =
  {
    "decimal-grid-operation-choice": {
      goal: "Choose the hundredths model of a product of tenths, or of a decimal split into equal groups.",
      senses,
      terms: ["tenth", "hundredth"],
      method: [
        "For a product of tenths, shade that many columns, then take that many rows of them. The overlap is the product, in hundredths.",
        "For a quotient, shade the dividend in hundredths and split it into the divisor's number of equal groups.",
        "One group is the quotient. A group whose size is the divisor answers a different question.",
      ],
      watch:
        "Tenths times tenths make hundredths. Adding the column squares and the row squares is not the product.",
    },
  };

export const decimalGridOperationChoicePrinciples: Record<string, string> = {
  "decimal-grid-operation-choice":
    "A tenth of a tenth is a hundredth, so $a$ tenths times $b$ tenths is $ab$ hundredths. Splitting a shaded decimal into $k$ equal groups makes one group the quotient.",
};

export const decimalGridOperationChoiceLessons: Lesson[] = [
  chainLesson({
    id: "decimal-grid-operation-choice-lesson",
    title: "See a decimal product or quotient",
    summary:
      "Tenths times tenths make hundredths. On a hundredths grid, the product is the overlap of the columns and the rows. A quotient is one equal group of the shaded dividend.",
    senses,
    templateIds: ["decimal-grid-operation-choice"],
    objectives: [
      "Choose the hundredths grid that shows a product of two tenths.",
      "Choose the hundredths model that shows a decimal split into equal groups.",
    ],
    openingTitle: "The overlap is the product",
    opening: [
      "A hundredths grid is one whole cut into 100 equal squares. One column of 10 squares is one tenth.",
      "Six tenths times four tenths means four tenths of those six columns. The block where they meet has 24 squares, so the product is 0.24.",
      "To divide, shade the dividend and deal it into equal groups. The squares in one group are the quotient.",
    ],
    example: {
      prompt: "Which model shows 0.2 × 0.5?",
      steps: [
        "0.2 is 2 columns of a hundredths grid.",
        "Five tenths of those columns is a block 2 across and 5 down.",
        "The block has 10 squares. 10 hundredths is 0.10, or 0.1.",
      ],
      answer: "The grid whose overlap is 10 hundredths.",
    },
    methodTitle: "Count the overlap, or count one group",
    method: [
      "Mark the columns for the first tenth, and the rows for the second.",
      "Count only the squares in both marks. That count is the product in hundredths.",
      "For division, shade every hundredth of the dividend, then split the shading into equal groups.",
    ],
    formalTitle: "Tenths times tenths",
    formal: [
      "One tenth times one tenth is one hundredth, because $(1/10)\\times(1/10)=1/100$.",
      "So $a$ tenths times $b$ tenths is $ab$ hundredths.",
      "If $D$ hundredths are split into $k$ equal groups, one group has $D/k$ hundredths. That group is the quotient.",
    ],
    pitfalls: [
      "Shading every column square and every row square adds the factors. The product is only the overlap.",
      "Reading tenths times tenths as tenths moves the decimal point one place too far.",
      "Groups of a size equal to the divisor answer how many such groups fit, not what one share is.",
    ],
    parentGuide:
      "Shade two tenths on a hundred square, then cover half of that shading. Ask how many squares are still in both colors.",
  }),
];

export const decimalGridOperationChoiceFacetMappings: FacetMapping[] = [
  {
    templateId: "decimal-grid-operation-choice",
    facetId: "decimal-arithmetic.core",
    extent: "partial",
    rationale:
      "Choosing a hundredths model of a product of tenths, or of a decimal split into equal groups. Computing the same operation by entering digits is a different response.",
  },
];
