import { lessonComponents, numberedLessons } from "./squared-scope.js";
import { observed } from "./squared-locations.js";
import { originalCourses } from "./original-courses.js";
import { books } from "./original-guide.js";
import type {
  MappedCourse,
  MappedEdition,
  MappedNode,
  CatalogLink,
} from "./contracts.js";
import type { CatalogMath } from "./compiler.js";
const publisher = {
  publisher: "Great Minds",
  jurisdiction: "US",
  language: "en",
  inventoryVerified: false,
  attribution:
    "Independent AMP practice suggestions. Great Minds has not endorsed these mappings.",
};
export const elementary = [
  "gk",
  "g1",
  "g2",
  "g3",
  "g4",
  "g5",
  "g6",
  "g7",
  "g8",
];

export function originalEdition(
  math: CatalogMath,
  additional: readonly MappedCourse[] = originalCourses(),
): MappedEdition {
  const byId = new Map(math.families.map((t) => [t.id, t.skillId]));
  const courses = ([4, 5] as const).map((grade): MappedCourse => {
    const nodes: MappedNode[] = [];
    const source =
      "https://www.onlinemathlearning.com/common-core-math-worksheets-grade" +
      grade +
      ".html";
    books[grade].forEach((unit, i) => {
      const parentId = grade + "-" + (i + 1);
      nodes.push({
        id: parentId,
        parentId: null,
        label: "Module " + (i + 1) + " · " + unit.title,
        kind: "module",
        order: i + 1,
        source,
        instructional: true,
        review: "candidate",
        links: [],
      });
      let lesson = 1;
      for (const [last, target, review, , , note] of unit.groups) {
        for (; lesson <= last; lesson++) {
          nodes.push({
            id: parentId + "-" + lesson,
            parentId,
            label: "Lesson " + lesson,
            kind: "lesson",
            order: lesson,
            source,
            instructional: true,
            review: "candidate",
            links: [
              {
                role: "target",
                skillId: byId.get(target)!,
                templateIds: [target],
                coverage: note ? "partial" : "direct",
                ...(note ? { note } : {}),
              },
              {
                role: "prerequisite",
                skillId: byId.get(review)!,
                templateIds: [review],
                coverage: "direct",
              },
            ],
          });
        }
      }
    });
    return {
      id: "g" + grade,
      gradeBands: [String(grade)],
      label: "Grade " + grade,
      source,
      nodes,
      expectedLessons: (grade === 4
        ? [19, 5, 38, 16, 41, 16, 18]
        : [16, 29, 16, 33, 21, 34]
      ).flatMap((n, i) =>
        Array.from({ length: n }, (_, j) => [grade, i + 1, j + 1].join("-")),
      ),
    };
  });
  return {
    ...publisher,
    id: "eureka-original-2015",
    curriculumId: "eureka-math",
    year: 2015,
    label: "Eureka Math · original (2015)",
    revision: "1",
    license: "AMP-authored crosswalk only",
    source:
      "https://www.onlinemathlearning.com/common-core-math-worksheets.html",
    expectedCourses: [
      ...elementary,
      "algebra-1",
      "geometry",
      "algebra-2",
      "precalculus",
    ],
    courses: [...courses, ...additional].sort((a, b) => {
      const ids = [
        ...elementary,
        "algebra-1",
        "geometry",
        "algebra-2",
        "precalculus",
      ];
      return ids.indexOf(a.id) - ids.indexOf(b.id);
    }),
  };
}

/** Only locations independently identified for this specific revision belong
 * here. The original edition's lesson numbers cannot be substituted. */
export type Sample = readonly [
  grade: number,
  module: number,
  topic: string,
  lesson: number,
  practice: string,
  review: string,
  note: string,
];
export const middleExamples: Sample[] = [
  [
    3,
    5,
    "A",
    1,
    "equal-area-fraction",
    "fraction-model",
    "Check that each part has equal area.",
  ],
  [
    3,
    5,
    "A",
    4,
    "equal-area-part-size",
    "fraction-model",
    "Ask for the size of one part in words and symbols.",
  ],
  [
    4,
    4,
    "A",
    3,
    "fraction-decompositions-select",
    "fraction-model",
    "Ask how the parts reconstruct the original fraction.",
  ],
  [
    4,
    4,
    "D",
    20,
    "like-fraction-difference",
    "fraction-decompositions-select",
    "Connect the difference to the measured quantity in the story.",
  ],
  [
    5,
    4,
    "C",
    18,
    "decimal-area-model",
    "fraction-model",
    "Connect the decimal model to a product of fractions.",
  ],
  [
    5,
    4,
    "E",
    28,
    "multidigit-decimal-product",
    "decimal-area-model",
    "Use the product in a measurement conversion.",
  ],
];
/** K–8, one sample teacher ISBN per grade for identifying this edition.
 * https://edreports.org/reports/overview/great-minds-pbc-eureka-math-2nd-edition-2027/ */
const firstModuleBooks = [
  "979-8-89997-185-3",
  "979-8-89997-191-4",
  "979-8-89997-197-6",
  "979-8-89997-203-4",
  "979-8-89997-209-6",
  "979-8-89997-215-7",
  "979-8-89997-221-8",
  "979-8-89997-227-0",
  "979-8-89997-233-1",
];
export function squaredEdition(math: CatalogMath): MappedEdition {
  const byId = new Map(math.families.map((t) => [t.id, t.skillId]));
  const source =
    "https://edreports.org/reports/detail/great-minds-pbc-eureka-math-2nd-edition-2027/";
  const courses: MappedCourse[] = [];
  const titles = new Map(math.skills.map((s) => [s.id, s.title]));
  const locations: [number, number, string, number, number, CatalogLink[]][] =
    middleExamples.map(([g, unit, topic, lesson, practice, review, note]) => [
      g,
      unit,
      topic,
      lesson,
      1,
      [
        {
          role: "target",
          skillId: byId.get(practice)!,
          templateIds: [practice],
          coverage: "partial",
          note,
        },
        {
          role: "prerequisite",
          skillId: byId.get(review)!,
          templateIds: [review],
          coverage: "direct",
        },
      ],
    ]);
  for (const [g, unit, topic, lesson, gateway, skillId] of observed) {
    locations.push([
      g,
      unit,
      topic,
      lesson,
      gateway,
      skillId === "-"
        ? []
        : [
            {
              skillId,
              role: "target",
              coverage: "partial",
              note: "Practice component: " + titles.get(skillId),
            },
          ],
    ]);
  }
  for (const g of firstModuleBooks.keys()) {
    const nodes: MappedNode[] = [];
    const url =
      source +
      (g < 3
        ? "kindergarten-to-second"
        : g < 6
          ? "third-to-fifth"
          : "sixth-to-eighth") +
      "/gateway-one";
    for (const [grade, unit, topic, lesson, gateway, links] of locations) {
      if (g !== grade) continue;
      const moduleId = [g, unit].join("-"),
        topicId = moduleId + "-" + topic;
      function add(
        id: string,
        parentId: string | null,
        kind: string,
        label: string,
        order: number,
        links: CatalogLink[] = [],
      ) {
        if (kind !== "lesson" && nodes.some((n) => n.id === id)) return;
        nodes.push({
          id,
          parentId,
          kind,
          label,
          order,
          links,
          instructional: true,
          review: kind === "lesson" && !links.length ? "gap" : "candidate",
          source: url.replace(/one$/, ["", "one", "two", "three"][gateway]),
        });
      }
      add(moduleId, null, "module", "Module " + unit, unit);
      add(topicId, moduleId, "topic", "Topic " + topic, topic.charCodeAt(0));
      add(
        moduleId + "-" + lesson,
        topicId,
        "lesson",
        "Lesson " + lesson,
        lesson,
        links,
      );
    }
    const known = new Map(nodes.map((n) => [n.id, n]));
    for (const { unit, lesson, source, skillId } of numberedLessons(g)) {
      const parentId = [g, unit].join("-");
      const id = parentId + "-" + lesson;
      const observed = known.get(id);
      if (observed) {
        // Keep the documented topic. Only a lesson-specific reference
        // can resolve a gap in the review.
        const match = lessonComponents[id];
        if (match && observed.review === "gap") {
          const [skillId, note, family] = match;
          observed.links = [
            {
              skillId,
              note,
              role: "target",
              coverage: "partial",
              ...(family ? { templateIds: [family] } : {}),
            },
          ];
          observed.review = "candidate";
          observed.source = source;
        }
        continue;
      }
      if (!known.has(parentId)) {
        const module: MappedNode = {
          id: parentId,
          parentId: null,
          kind: "module",
          label: "Module " + unit,
          order: unit,
          instructional: true,
          source,
          review: "candidate",
          links: [],
        };
        nodes.push(module);
        known.set(parentId, module);
      }
      nodes.push({
        id,
        parentId,
        kind: "lesson",
        label: "Lesson " + lesson,
        order: lesson,
        instructional: true,
        source,
        review: "range",
        links: [
          {
            skillId,
            role: "target",
            coverage: "partial",
            note: "Suggested for this part of the module. Check the skill against your lesson before saving.",
          },
        ],
      });
    }
    courses.push({
      id: "g" + (g || "k"),
      lessonNumbering: "module",
      gradeBands: [String(g || "K")],
      label: g ? "Grade " + g : "Kindergarten",
      editionCheck:
        "Check the edition against the Module 1 Teach book (ISBN " +
        firstModuleBooks[g] +
        ").",
      source: url,
      nodes,
      expectedLessons: nodes
        .filter((n) => n.kind === "lesson")
        .map((n) => n.id),
    });
  }
  return {
    ...publisher,
    id: "eureka-squared-2027",
    curriculumId: "eureka-math-squared",
    year: 2027,
    label: "Eureka Math² · 2nd edition (2027)",
    revision: "1",
    license: "AMP-authored crosswalk only",
    source,
    expectedCourses: elementary,
    courses,
  };
}
