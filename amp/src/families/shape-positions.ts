import type { ContentFamily } from "./registry/types";
import {
  generateShapePositions,
  shapePositionsTemplates,
} from "../math/shape-positions-practice";
import {
  shapePositionsLessons,
  shapePositionsMethods,
  shapePositionsPrinciples,
} from "../content/shape-positions-lessons";

export const family = {
  id: "shape-positions",
  practice: {
    templates: shapePositionsTemplates,
    generate: generateShapePositions,
    preserveAlgebra: true,
  },
  lessons: shapePositionsLessons,
  methods: shapePositionsMethods,
  principles: shapePositionsPrinciples,
  facetMappings: [
    {
      templateId: "shape-positions",
      facetId: "name-shapes.K.G.A.1",
      extent: "partial",
    },
  ],
  archetypes: [
    {
      id: "shape.relative-position",
      domain: "geometry",
      summary: "Name or locate a solid using relative position words",
    },
  ],
  archetypeLinks: {
    "shape-positions": ["shape.relative-position", "shape.name-solid"],
  },
} satisfies ContentFamily;
