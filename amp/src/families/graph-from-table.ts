import type { ContentFamily } from "./registry/types";
import {
  generateGraphFromTable,
  graphFromTableTemplates,
} from "../math/graph-from-table-practice";
import {
  graphFromTableFacetMappings,
  graphFromTableLessons,
  graphFromTableMethods,
  graphFromTablePrinciples,
} from "../content/graph-from-table-lessons";

/** Choose the picture graph or bar graph that shows a data set. */
export const family = {
  id: "graph-from-table",
  practice: {
    templates: graphFromTableTemplates,
    generate: generateGraphFromTable,
    preserveAlgebra: true,
  },
  lessons: graphFromTableLessons,
  methods: graphFromTableMethods,
  principles: graphFromTablePrinciples,
  facetMappings: graphFromTableFacetMappings,
  archetypeLinks: {
    "graph-from-table": ["data.table-to-graph", "data.picture-graph"],
    "scaled-graph-from-table": ["data.table-to-graph", "data.picture-graph"],
  },
} satisfies ContentFamily;
