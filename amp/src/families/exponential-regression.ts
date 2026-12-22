import type { ContentFamily } from "./registry/types";
import {
  exponentialRegressionTemplates,
  generateExponentialRegression,
} from "../math/exponential-regression-practice";
import {
  exponentialRegressionContent,
  exponentialRegressionFacetMappings,
} from "../content/exponential-regression-lessons";

/** y = ab^x fitted to a table: worked by calculator, and as one choice. */
export const family = {
  id: "exponential-regression",
  practice: {
    templates: exponentialRegressionTemplates,
    generate: generateExponentialRegression,
    preserveAlgebra: true,
  },
  ...exponentialRegressionContent,
  facetMappings: exponentialRegressionFacetMappings,
  archetypeLinks: {
    "exponential-regression-fit": [
      "bivariate.regression-compute",
      "bivariate.nonlinear-fit",
    ],
    "exponential-regression-choice": [
      "bivariate.nonlinear-fit",
      "bivariate.regression-compute",
    ],
  },
} satisfies ContentFamily;
