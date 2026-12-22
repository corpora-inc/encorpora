import type { ContentFamily } from "./registry/types";
import {
  feeChainGenerate,
  feeChainTemplates,
} from "../math/fee-chain-practice";
import {
  feeChainFacetMappings,
  feeChainLessons,
  feeChainMethods,
  feeChainPrinciples,
} from "../content/fee-chain-lessons";

export const family = {
  id: "fee-chain",
  practice: {
    templates: feeChainTemplates,
    generate: feeChainGenerate,
    preserveAlgebra: true,
  },
  lessons: feeChainLessons,
  methods: feeChainMethods,
  principles: feeChainPrinciples,
  facetMappings: feeChainFacetMappings,
  archetypeLinks: {
    "fee-plan-chain": ["finance.fee-compare", "linear.context"],
    "fee-rule-choice": ["function.rule", "linear.context"],
    "fee-budget-inequality": ["inequality.context"],
  },
  connections: [
    {
      from: "linear-inequalities",
      to: "linear-equation-modeling",
      kind: "application",
      explanation:
        "A fee plus a rate can be compared with a budget to find which counts fit. Written as an equation, the same fee and rate give the charge for any count.",
      templateIds: ["fee-rule-choice", "fee-budget-inequality"],
    },
  ],
} satisfies ContentFamily;
