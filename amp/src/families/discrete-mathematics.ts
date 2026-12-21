import { discreteNoLink, discreteSenses } from "../content/discrete-glossary";
import type { ContentFamily } from "./registry/types";
import {
  discreteExample,
  generate,
  templates,
} from "../math/discrete-mathematics-practice";
import { chainLesson } from "../content/chain-lesson-kit";
import entries from "../content/discrete-mathematics.json";
const lessons = Object.values(entries);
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
      senses: discreteSenses(l.id),
      noLink: discreteNoLink(l.id),
      id: l.id,
      title: l.title,
      summary: l.opening,
      templateIds: [l.id],
      objectives: [l.goal, l.reasonGoal],
      openingTitle: l.headline,
      opening: [l.bridge],
      example: {
        prompt: p.prompt,
        figure: { kind: "scene", scene: p.walkthrough },
        steps: p.explanation,
        answer: p.answer,
      },
      methodTitle: "How to solve it",
      method: l.method,
      formalTitle: "The general rule",
      formal: [l.principle],
      pitfalls: [l.watch, l.secondWatch],
      parentGuide: l.coach,
    });
  }),
  methods: Object.fromEntries(
    lessons.map((l) => [
      l.id,
      {
        senses: discreteSenses(l.id),
        goal: l.goal,
        intuition: [l.opening, l.bridge].join("\n\n"),
        terms: l.terms,
        method: l.method,
        watch: l.watch,
      },
    ]),
  ),
  principles: Object.fromEntries(lessons.map((l) => [l.id, l.principle])),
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
