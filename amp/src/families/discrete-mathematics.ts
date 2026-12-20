import type { ContentFamily } from "./registry/types";
import {
  discreteNotation,
  discreteExample,
  generate,
  templates,
} from "../math/discrete-mathematics-practice";
import { chainLesson } from "../content/chain-lesson-kit";
import entries from "../content/discrete-mathematics.json";
import book from "../../books/course-library/discrete.json";

const lessons = book.semesters
  .flatMap((s) => s.units.flatMap((u) => u.lessons))
  .map((l) => {
    const meta = entries[l.title as keyof typeof entries];
    return {
      ...meta,
      idea: discreteNotation(l.idea),
      bookTitle: l.title,
    };
  });
const known: Record<string, string> = {
  "dm-ranked-roles": "probability.permutations",
  "dm-committee-count": "probability.combinations",
};
export const family = {
  id: "discrete-mathematics",
  practice: { templates, generate, preserveAlgebra: true },
  lessons: lessons.map((l) => {
    const p = discreteExample(l.id);
    return chainLesson({
      id: l.id,
      title: l.title,
      summary: l.opening,
      templateIds: [l.id],
      objectives: [l.goal],
      openingTitle: l.bookTitle,
      opening: [l.opening],
      example: {
        prompt: p.prompt,
        steps: p.explanation,
        answer: p.answer,
      },
      methodTitle: "How to solve it",
      method: l.method,
      formalTitle: "The general rule",
      formal: [l.idea],
      pitfalls: [l.watch],
      parentGuide: l.coach,
    });
  }),
  methods: Object.fromEntries(
    lessons.map((l) => [
      l.id,
      { goal: l.goal, intuition: l.opening, method: l.method, watch: l.watch },
    ]),
  ),
  principles: Object.fromEntries(lessons.map((l) => [l.id, l.idea])),
  facetMappings: templates.map((t) => ({
    templateId: t.id,
    facetId: t.skillId + ".core",
    extent: "partial" as const,
  })),
  archetypes: templates
    .filter((t) => !known[t.id])
    .map((t) => ({
      id: "discrete." + t.id.slice(3),
      domain: "advanced-math" as const,
      summary: t.description,
    })),
  archetypeLinks: Object.fromEntries(
    templates.map((t) => [t.id, [known[t.id] ?? "discrete." + t.id.slice(3)]]),
  ),
} satisfies ContentFamily;
