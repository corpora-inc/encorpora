import type { FacetMapping } from "./coverage";
import { chainLesson } from "./chain-lesson-kit";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const senses = { side: "side", sides: "side" };

export const shapeTwoPropertiesMethods: Record<string, ProblemMethod> = {
  "shape-two-properties": {
    goal: "Choose the shape that has both of two properties, or one of them and not the other.",
    intuition:
      "A property is something that is true about a shape, such as having 4 sides. Two properties sort shapes into four groups: both are true, only the first, only the second, or neither. A Venn diagram shows these groups with two circles that overlap. The part where the circles overlap is for shapes with both properties.",
    senses,
    terms: ["parallel", "right-angle"],
    method: [
      "Read the two properties. Decide whether each one must be true or must not be true.",
      "Test every shape for the first property, and cross out the ones that fail.",
      "Test the shapes that are left for the second property. One shape remains.",
    ],
    watch:
      "Check both properties on the same shape. In a Venn diagram, the part inside one circle only means that the other property is not true.",
  },
};

export const shapeTwoPropertiesPrinciples: Record<string, string> = {
  "shape-two-properties":
    "A rectangle has parallel sides and right angles, so it goes where both circles overlap. A right triangle has a right angle and no parallel sides, so it goes in the right angle circle only. In general, with properties A and B, every shape is in exactly one of four groups: A and B, A but not B, B but not A, or neither.",
};

export const shapeTwoPropertiesLessons: Lesson[] = [
  chainLesson({
    id: "shape-two-properties-lesson",
    title: "Sorting shapes by two properties",
    summary:
      "A property is something true about a shape, such as having a right angle. Test a shape for two properties, one after the other, to see where it belongs.",
    senses,
    templateIds: ["shape-two-properties"],
    objectives: [
      "Find a shape that has both of two properties.",
      "Find a shape that has one property but not the other.",
      "Use a Venn diagram to sort shapes by two properties.",
    ],
    openingTitle: "Two questions about every shape",
    opening: [
      "Ask two questions about a shape. Does it have a right angle, a square corner like the corner of a page? Does it have parallel sides, sides that stay the same distance apart and never meet?",
      "A rectangle gets yes and yes. A right triangle gets yes for the right angle and no for parallel sides.",
      "A slanted parallelogram, a shape with 4 sides and 2 pairs of parallel sides, gets no and yes. A triangle with no right angle gets no and no.",
      "A Venn diagram draws this. One circle holds the shapes with a right angle, and the other holds the shapes with parallel sides. The circles overlap, and the rectangle goes in the overlap.",
    ],
    example: {
      prompt:
        "Which shape has at least one pair of parallel sides but no right angle: a square, a right triangle, a regular hexagon (6 equal sides and 6 equal angles) or a triangle with 3 equal sides?",
      steps: [
        "Test for parallel sides first. A triangle never has them, because every two of its sides meet. That leaves the square and the hexagon.",
        "Now test for a right angle. The square has 4 right angles, so it does not fit.",
        "The hexagon's angles are all wider than a right angle, so it has none. Its opposite sides are parallel. It fits.",
      ],
      answer: "The regular hexagon",
    },
    methodTitle: "One property at a time",
    method: [
      "Say what the question wants: yes and yes, or yes and no.",
      "Use the first property to cross out shapes. Look at the marks: a small square marks a right angle, and matching marks show equal sides.",
      "Use the second property on the shapes that are left.",
    ],
    formalTitle: "Four groups",
    formal: [
      "For two properties A and B, each shape belongs to exactly one group: both A and B, A only, B only, or neither.",
      "In a Venn diagram, the overlap is for both, the rest of each circle is for one only, and the space outside is for neither.",
    ],
    pitfalls: [
      "Stopping after the first property.",
      "Putting a shape with both properties in the part for only one.",
      "Thinking a turned square has no right angles. Turning a shape does not change its angles.",
    ],
    parentGuide:
      "Lay two loops of string on a table so they overlap. Name one loop right angles and the other parallel sides, then sort paper shapes into them.",
  }),
];

export const shapeTwoPropertiesFacetMappings: FacetMapping[] = [
  {
    templateId: "shape-two-properties",
    facetId: "shape-hierarchy.5.G.B.4",
    extent: "partial",
  },
];
