import type { ContentFamily } from "./registry/types";
import {
  generateRegressionFitCompute,
  regressionFitComputeTemplates,
} from "../math/regression-fit-compute-practice";
import {
  regressionFitComputeContent,
  regressionFitComputeFacetMappings,
} from "../content/regression-fit-compute-lessons";

/** The line of best fit and r from a table of data (structured-work-v1). */
export const family = {
  id: "regression-fit-compute",
  practice: {
    templates: regressionFitComputeTemplates,
    generate: generateRegressionFitCompute,
    preserveAlgebra: true,
  },
  ...regressionFitComputeContent,
  facetMappings: regressionFitComputeFacetMappings,
  archetypeLinks: {
    "regression-fit-compute": [
      "bivariate.regression-compute",
      "bivariate.correlation-coefficient",
      "bivariate.correlation",
      "bivariate.linear-fit",
    ],
  },
} satisfies ContentFamily;
