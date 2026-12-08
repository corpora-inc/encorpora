import { chainLesson } from "./chain-lesson-kit";
import type { ProblemMethod } from "./problem-lessons";

const method: ProblemMethod = {
  goal: "Name a solid shape, or tell where it is compared with another shape.",
  intuition:
    "A solid shape takes up space. A cube has six equal square faces. A sphere is round like a ball. A cylinder has two round flat ends. A cone has a round bottom and a point. Position words tell where one object is compared with another.",
  terms: ["cube", "sphere", "cylinder", "cone"],
  method: [
    "Find the shape named after the position word. It is the shape you compare with.",
    "Look above, below, at its side, or behind it. A shape in front hides part of the shape behind.",
    "For an everyday object, compare the whole object's flat surfaces, curved surfaces and points with each picture.",
  ],
  watch:
    "Keep the order of the two shapes. If a cone is above a cube, the cube is below the cone.",
};
const principle =
  "Above and below reverse when you switch the two objects. In front of and behind also reverse. Beside and next to mean at the side. A solid's name depends on its surfaces, not its size or position.";
export const shapePositionsMethods = { "shape-positions": method };
export const shapePositionsPrinciples = { "shape-positions": principle };
export const shapePositionsLessons = [
  chainLesson({
    id: "shape-positions-lesson",
    title: "Shapes and where they are",
    summary: method.intuition!,
    templateIds: ["shape-positions"],
    objectives: [
      "Use position words to compare two solids.",
      "Match an everyday object to a solid shape.",
    ],
    openingTitle: "Start from one shape",
    opening: [
      "A position tells where something is. To say where a ball is, compare it with another object.",
      "On top means above. Underneath means below. Beside and next to both mean at the side.",
      "An object in front can hide part of an object behind it. The hidden object may look higher on the page.",
    ],
    example: {
      prompt:
        "A sphere sits on a cylinder. A cube sits beside the cylinder. Which shape is below the sphere?",
      steps: [
        "Find the sphere, the round solid like a ball.",
        "Look underneath it. The solid there has two round flat ends and a curved side.",
        "That solid is a cylinder. The cube is at the side.",
      ],
      answer: "cylinder",
    },
    methodTitle: "Compare shapes and positions",
    method: method.method,
    pitfalls: [
      method.watch!,
      "A circle is flat. A soup can is solid: its whole shape is a cylinder.",
    ],
    formalTitle: "Position compares two objects",
    formal: [principle],
    parentGuide:
      "Use two objects and switch which one you name first. Ask how the position word changes.",
  }),
];
