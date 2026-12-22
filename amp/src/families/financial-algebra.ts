import { chainLesson } from "../content/chain-lesson-kit";
import { chainFamily, dispatch, numberSurface } from "../math/chain-kit";
import { defineAxis } from "../math/variation/axes";
import type { TemplateMetadata } from "../math/contracts";
import type { ContentFamily } from "./registry/types";
import { household } from "../math/financial-algebra-household";
import { credit } from "../math/financial-algebra-credit";
import { housing } from "../math/financial-algebra-housing";
import { savings } from "../math/financial-algebra-savings";

import { investment } from "../math/financial-algebra-investment";
import { retirement } from "../math/financial-algebra-retirement";

import { records } from "../math/financial-algebra-records";
import { enterprise } from "../math/financial-algebra-enterprise";
import { terms } from "../math/financial-algebra-terms";
import { protection } from "../math/financial-algebra-protection";
import { economics } from "../math/financial-algebra-economics";
import { rates } from "../math/financial-algebra-rates";
import { reports } from "../math/financial-algebra-reports";

export const tasks = [
  ...records,
  ...enterprise,
  ...terms,
  ...protection,
  ...economics,
  ...rates,
  ...reports,

  ...household,
  ...credit,
  ...housing,
  ...savings,
  ...investment,
  ...retirement,
];

const templates: TemplateMetadata[] = tasks.map((t) => ({
  id: t.id,
  title: t.title,
  description: t.goal,
  version: 1,
  gradeBand: "9–12",
  skillId: t.skill,
  ...(t.document ? { requiredFigureCapability: "scenes-v1" as const } : {}),
  difficultyOffset: t.difficulty ?? 0,
}));

const generate = dispatch(
  templates,
  Object.fromEntries(
    tasks.map((t, i) => {
      const generator = chainFamily({
        template: templates[i]!,
        axes: { target: defineAxis("target", t.targets) },
        model: (r, { target }) => ({
          target,
          instance: t.make(r, target === t.targets[1]),
        }),
        variant: (m) => m.target,
        render: ({ instance }) => ({
          ...numberSurface({ ...instance, answer: String(instance.answer) }),
          ...(instance.figure ? { figure: instance.figure } : {}),
        }),
      });
      return [
        t.id,
        (seed: string) => {
          const { model, problem } = generator.generate(seed);
          problem.walkthrough = model.instance.walkthrough;
          return problem;
        },
      ];
    }),
  ),
);

export const family = {
  id: "financial-algebra",
  practice: { templates, generate, preserveAlgebra: true },
  lessons: tasks.map((t) => {
    let state = 2881;
    const example = t.make((lo, hi) => {
      state = (state * 16807) % 2147483647;
      return lo + (state % (hi - lo + 1));
    }, false);
    return chainLesson({
      id: t.id,
      title: t.title,
      templateIds: [t.id],
      summary: t.opening,
      objectives: [t.goal, t.reason],
      openingTitle: "Start with a small case",
      opening: [t.bridge],
      example: {
        prompt: example.prompt,
        figure: example.figure ?? { kind: "scene", scene: example.walkthrough },
        steps: example.explanation,
        answer: String(example.answer),
      },
      methodTitle: "How to solve it",
      method: t.method,
      formalTitle: "The general rule",
      formal: [t.rule],
      pitfalls: t.pitfalls,
      parentGuide: t.coach,
    });
  }),
  methods: Object.fromEntries(
    tasks.map((t) => [
      t.id,
      {
        goal: t.goal,
        intuition: [t.opening, t.bridge].join("\n\n"),
        method: t.method,
        watch: t.pitfalls[0],
      },
    ]),
  ),
  principles: Object.fromEntries(tasks.map((t) => [t.id, t.rule])),
  facetMappings: templates.map((t) => ({
    templateId: t.id,
    facetId: t.skillId + ".core",
    extent: "partial" as const,
  })),
  archetypes: tasks.map((t) => ({
    id: "finance." + t.id.slice(3),
    domain: "advanced-math" as const,
    summary: t.goal,
  })),
  archetypeLinks: Object.fromEntries(
    tasks.map((t) => [t.id, ["finance." + t.id.slice(3)]]),
  ),
} satisfies ContentFamily;
