import type { ContentFamily } from "./registry/types";
import {
  countSquareTemplates,
  generateCountSquare,
} from "../math/area-clause-practice";
import {
  areaClauseLessons,
  areaClauseMethods,
  areaClausePrinciples,
} from "../content/area-clause-lessons";

const ids = countSquareTemplates.map((t) => t.id);

export const family = {
  id: "count-square-units",
  practice: {
    templates: countSquareTemplates,
    generate: generateCountSquare,
    preserveAlgebra: true,
  },
  lessons: areaClauseLessons.filter((l) =>
    l.templateIds.some((id) => ids.includes(id)),
  ),
  methods: Object.fromEntries(ids.map((id) => [id, areaClauseMethods[id]!])),
  principles: Object.fromEntries(
    ids.map((id) => [id, areaClausePrinciples[id]!]),
  ),
  facetMappings: [
    {
      templateId: "define-unit-square",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
    {
      templateId: "which-is-a-unit-square",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
    {
      templateId: "count-square-units",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
    {
      templateId: "gaps-overlaps",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
  ],
  archetypeLinks: {
    "define-unit-square": ["measure.unit-square"],
    "which-is-a-unit-square": ["measure.unit-square"],
    "count-square-units": ["measure.area"],
    "gaps-overlaps": ["measure.unit-square"],
  },
} satisfies ContentFamily;
