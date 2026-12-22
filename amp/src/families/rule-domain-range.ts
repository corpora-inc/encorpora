import type { ContentFamily } from "./registry/types";
import {
  generateRuleDomainRange,
  ruleDomainRangeTemplates,
} from "../math/rule-domain-range-practice";
import {
  ruleDomainRangeContent,
  ruleDomainRangeFacetMappings,
} from "../content/rule-domain-range-lessons";

/** Domain or range from a rule, with no graph (single-choice-v1). */
export const family = {
  id: "rule-domain-range",
  practice: {
    templates: ruleDomainRangeTemplates,
    generate: generateRuleDomainRange,
    preserveAlgebra: true,
  },
  ...ruleDomainRangeContent,
  facetMappings: ruleDomainRangeFacetMappings,
  archetypeLinks: { "rule-domain-range": ["function.domain-range"] },
} satisfies ContentFamily;
