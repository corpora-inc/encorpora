import type { ContentFamily } from "./registry/types";
import {
  timeUnitRenameGenerate,
  timeUnitRenameTemplates,
} from "../math/time-unit-rename-practice";
import {
  timeUnitRenameFacetMappings,
  timeUnitRenameLessons,
  timeUnitRenameMethods,
  timeUnitRenamePrinciples,
} from "../content/time-unit-rename-lessons";

export const family = {
  id: "time-unit-rename",
  practice: {
    templates: timeUnitRenameTemplates,
    generate: timeUnitRenameGenerate,
    preserveAlgebra: true,
  },
  lessons: timeUnitRenameLessons,
  methods: timeUnitRenameMethods,
  principles: timeUnitRenamePrinciples,
  facetMappings: timeUnitRenameFacetMappings,
  archetypeLinks: { "rename-time-units": ["time.rename-units"] },
  connections: [],
} satisfies ContentFamily;
