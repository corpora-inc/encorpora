import type { ContentFamily } from "./registry/types";
import {
  generateMeasureFractionPlot,
  measureFractionPlotTemplates,
} from "../math/measure-fraction-plot-practice";
import {
  measureFractionPlotLessons,
  measureFractionPlotMethods,
  measureFractionPlotPrinciples,
} from "../content/measure-fraction-plot-lessons";
export const family = {
  id: "measure-fraction-plot",
  practice: {
    templates: measureFractionPlotTemplates,
    generate: generateMeasureFractionPlot,
    preserveAlgebra: true,
  },
  lessons: measureFractionPlotLessons,
  methods: measureFractionPlotMethods,
  principles: measureFractionPlotPrinciples,
  facetMappings: [
    {
      templateId: "measure-fraction-plot",
      facetId: "fraction-line-plots.3.MD.B.4",
      extent: "partial",
    },
  ],
  archetypeLinks: {
    "measure-fraction-plot": ["measure.ruler", "data.fraction-line-plot"],
  },
} satisfies ContentFamily;
