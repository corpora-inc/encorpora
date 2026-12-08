import type { ContentFamily } from "./registry/types";
import { generateFinancialTerms, financialTermsTemplates } from "../math/financial-terms-practice";
import {
  financialTermsFacetMappings,
  financialTermsLessons,
  financialTermsMethods,
  financialTermsPrinciples,
} from "../content/financial-terms-lessons";

export const family = {
  id: "financial-terms",
  practice: {
    templates: financialTermsTemplates,
    generate: generateFinancialTerms,
    preserveAlgebra: true,
  },
  lessons: financialTermsLessons,
  methods: financialTermsMethods,
  principles: financialTermsPrinciples,
  facetMappings: financialTermsFacetMappings,
  archetypeLinks: {
    "financial-terms-classify": ["finance.credit-concept"],
  },
} satisfies ContentFamily;
