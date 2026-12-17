import type { ContentFamily } from "./registry/types";
import { actPractice1 } from "../curriculum/released-items/act-practice-1";
import { actPractice2 } from "../curriculum/released-items/act-practice-2";
import { actPractice3 } from "../curriculum/released-items/act-practice-3";
import { actPractice4 } from "../curriculum/released-items/act-practice-4";

/** ACT mathematics: the four free official practice tests, as released-item ledgers, and the archetypes no earlier source named. */
export const family = {
  id: "act-ledger",
  archetypes: [
    {
      id: "triangle.side-angle-order",
      domain: "geometry",
      summary:
        "Order a triangle's sides from its angle measures, or its angles from its side lengths",
    },
    {
      id: "expression.extreme-from-bounds",
      domain: "algebra",
      summary:
        "Find the greatest or least value of an expression when each variable lies in a stated interval",
    },
    {
      id: "function.arithmetic",
      domain: "advanced-math",
      summary:
        "Add, subtract, multiply or divide two functions and give the result's rule, a value or its domain",
    },
    {
      id: "sequence.infinite-geometric-sum",
      domain: "advanced-math",
      summary:
        "Find the sum of an infinite geometric series or decide that it has no finite sum",
    },
  ],
  archetypeLinks: {
    "fl-integer-multiply-divide": ["rational.signed-multiply"],
    "fl-function-arithmetic": ["function.arithmetic"],
    "infinite-geometric-sum": ["sequence.infinite-geometric-sum"],
  },
  releasedLedgers: [actPractice1, actPractice2, actPractice3, actPractice4],
} satisfies ContentFamily;
