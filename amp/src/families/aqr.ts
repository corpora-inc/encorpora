import { chainLesson } from "../content/chain-lesson-kit";
import { chainFamily, dispatch, numberSurface } from "../math/chain-kit";
import { defineAxis } from "../math/variation/axes";
import type { TemplateMetadata } from "../math/contracts";
import type { ContentFamily } from "./registry/types";
import { measures } from "../math/aqr-measures";
import { models } from "../math/aqr-models";
import { studies } from "../math/aqr-studies";
import { risks } from "../math/aqr-risks";

import { applied } from "../math/aqr-applied";
import { eventDiagrams } from "../math/aqr-event-diagrams";
import { comparisons } from "../math/aqr-comparisons";
export const tasks = [
  ...measures,
  ...models,
  ...risks,
  ...studies,
  ...applied,
  ...eventDiagrams,
  ...comparisons,
];

// Some familiar words have a different meaning in a score, survey or field.
// Keep the worked example, practice prompt and reference on the same sense.
const noLink: Record<string, string[]> = {
  "aq-coordinate-shift": ["column", "row"],
  "aq-precision": ["place"],
  "aq-tree": ["tree", "branch", "branches"],
  "aq-drawdown": ["balance"],
  "aq-truncated-axis": ["scale"],
  "aq-sampling-gradient": ["point", "points"],
  "aq-density": ["density", "square", "plot", "plots"],
  "aq-logistic": ["square"],
  "aq-index": ["index", "base", "point", "points", "weight", "weights"],
  "aq-weighted": ["weight", "weights", "point", "points", "scale"],
  "aq-curve": ["power"],
  "aq-strata": ["weight", "weights"],
  "aq-margin": ["point", "points", "range", "ranges"],
  "aq-contrast": ["point", "points", "range", "ranges"],
  "aq-mix": ["point", "points", "weight", "weights"],
};
const senses: Record<string, Record<string, string>> = {
  "aq-curve": { degree: "degree-temperature" },
  "aq-contrast": { change: "change" },
  "aq-pairs": { change: "change" },
  "aq-weighted": { change: "change" },
};
const templates: TemplateMetadata[] = tasks.map((t) => ({
  id: t.id,
  title: t.title,
  description: t.goal,
  glossaryNoLink: noLink[t.id],
  glossarySenses: senses[t.id],
  ...(t.diagram ? { requiredFigureCapability: "scenes-v1" as const } : {}),
  version: 1,
  gradeBand: "9–12",
  skillId: t.skill,
  difficultyOffset: t.level,
}));

const generate = dispatch(
  templates,
  Object.fromEntries(
    tasks.map((t, i) => {
      const g = chainFamily({
        template: templates[i]!,
        axes: { target: defineAxis("target", t.targets) },
        model: (r, { target }) => ({
          target,
          instance: t.make(r, target === t.targets[1]),
        }),
        variant: (m) => m.target,
        render: ({ instance }) => ({
          ...numberSurface({ ...instance, answer: String(instance.answer) }),
          ...(instance.diagram
            ? { figure: { kind: "scene" as const, scene: instance.diagram } }
            : {}),
        }),
      });
      return [
        t.id,
        (seed: string) => {
          const { model, problem } = g.generate(seed);
          problem.walkthrough = model.instance.walkthrough;
          return problem;
        },
      ];
    }),
  ),
);

export const family = {
  id: "aqr",
  practice: { templates, generate, preserveAlgebra: true },
  lessons: tasks.map((t) => {
    // Keep the reference example reproducible in the browser without the practice seed service.
    let state = 3623;
    const worked = t.make((lo, hi) => {
      state = (state * 16807) % 2147483647;
      return lo + (state % (hi - lo + 1));
    }, false);
    return chainLesson({
      id: t.id,
      noLink: noLink[t.id],
      senses: senses[t.id],
      title: t.title,
      templateIds: [t.id],
      summary: t.opening,
      objectives: [t.goal, t.transfer],
      openingTitle: t.headline,
      opening: [t.bridge],
      example: {
        prompt: worked.prompt,
        figure: { kind: "scene", scene: worked.walkthrough },
        steps: worked.explanation,
        answer: String(worked.answer),
      },
      methodTitle: "How to solve it",
      method: t.method,
      formalTitle: "The general rule",
      formal: [t.rule],
      pitfalls: [t.watch, t.limit],
      parentGuide: t.coach,
    });
  }),
  methods: Object.fromEntries(
    tasks.map((t) => [
      t.id,
      {
        goal: t.goal,
        senses: senses[t.id],
        intuition: [t.opening, t.bridge].join("\n\n"),
        method: t.method,
        watch: t.watch,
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
    id: "aqr." + t.id.slice(3),
    domain: "advanced-math" as const,
    summary: t.goal,
  })),
  archetypeLinks: Object.fromEntries(
    tasks.map((t) => [t.id, ["aqr." + t.id.slice(3)]]),
  ),
} satisfies ContentFamily;
