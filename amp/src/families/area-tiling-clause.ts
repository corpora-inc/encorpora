import type { ContentFamily } from "./registry/types";
import {
  areaTilingClauseTemplates,
  generateAreaTilingClause,
} from "../math/area-clause-practice";
import {
  areaClauseLessons,
  areaClauseMethods,
  areaClausePrinciples,
} from "../content/area-clause-lessons";

const ids = areaTilingClauseTemplates.map((t) => t.id);

export const family = {
  id: "area-tiling-clause",
  practice: {
    templates: areaTilingClauseTemplates,
    generate: generateAreaTilingClause,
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
      templateId: "tile-then-multiply",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
    {
      templateId: "split-tiled-count",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
    {
      templateId: "choose-the-split",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
    {
      templateId: "your-own-cut",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
    {
      templateId: "which-cut",
      facetId: "rectangle-area.core",
      extent: "partial",
    },
  ],
  archetypeLinks: {
    "tile-then-multiply": ["measure.area"],
    "split-tiled-count": ["measure.area-distributive"],
    "choose-the-split": ["measure.area-distributive"],
    "your-own-cut": ["measure.area", "measure.area-distributive"],
    "which-cut": ["measure.area-distributive"],
  },
} satisfies ContentFamily;
