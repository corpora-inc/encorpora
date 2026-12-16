import type { ContentFamily } from "./registry/types";
import { regentsAlgebra2Trigonometry2016June } from "../curriculum/released-items/regents-2016-06-algebra2-trigonometry";
import { regentsAlgebra2Trigonometry2017January } from "../curriculum/released-items/regents-2017-01-algebra2-trigonometry";

/** New York Regents Algebra 2/Trigonometry (2005 standards): the last two regular administrations, and the archetypes no earlier source named. */
export const family = {
  id: "regents-algebra2-trig-ledger",
  archetypes: [
    {
      id: "sequence.sigma-notation",
      domain: "advanced-math",
      summary:
        "Write a finite series in sigma notation, or expand or evaluate a sum given in sigma notation",
    },
    {
      id: "circle.standard-position",
      domain: "geometry",
      summary:
        "Find the quadrant, a coterminal angle or the reference angle of an angle in standard position",
    },
    {
      id: "nonlinear.polynomial-inequality",
      domain: "advanced-math",
      summary:
        "Solve a quadratic or polynomial inequality from its zeros and the sign between them",
    },
    {
      id: "probability.binomial",
      domain: "data",
      summary:
        "Find or write the probability of exactly or at least k successes in n independent trials",
    },
    {
      id: "univariate.standard-deviation",
      domain: "data",
      summary:
        "Compute a population or sample standard deviation from a list or a frequency table",
    },
  ],
  archetypeLinks: {
    "sigma-notation-represent": ["sequence.sigma-notation"],
    "reference-angle-standard-position": ["circle.standard-position"],
    "polynomial-inequality-solve": ["nonlinear.polynomial-inequality"],
  },
  releasedLedgers: [
    regentsAlgebra2Trigonometry2016June,
    regentsAlgebra2Trigonometry2017January,
  ],
} satisfies ContentFamily;
