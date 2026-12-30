import type { ContentFamily } from "./registry/types";
import {
  generatePegBoard,
  pegBoardTemplates,
} from "../math/peg-board-practice";
import {
  pegBoardLesson,
  pegBoardMethod,
  pegBoardPrinciple,
} from "../content/peg-board-lessons";

export const family = {
  id: "peg-board",
  practice: {
    templates: pegBoardTemplates,
    generate: generatePegBoard,
    preserveAlgebra: true,
  },
  lessons: [pegBoardLesson],
  methods: Object.fromEntries(
    pegBoardTemplates.map((t) => [t.id, pegBoardMethod]),
  ),
  principles: Object.fromEntries(
    pegBoardTemplates.map((t) => [t.id, pegBoardPrinciple]),
  ),
  facetMappings: pegBoardTemplates.map((t) => ({
    templateId: t.id,
    facetId: "build-and-draw-shapes.core",
    extent: "partial" as const,
  })),
  archetypeLinks: {
    "build-shape-sticks-balls": ["shape.build"],
    "build-shape-by-count": ["shape.build"],
    "copy-peg-shape": ["shape.build"],
  },
} satisfies ContentFamily;
