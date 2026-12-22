import { procedures } from "../math/discrete-procedures";
import { discreteNoLink, discreteSenses } from "../content/discrete-glossary";
import { forest } from "../math/discrete-forest";
import { chainLesson } from "../content/chain-lesson-kit";
import { chainFamily, dispatch, numberSurface } from "../math/chain-kit";
import { defineAxis } from "../math/variation/axes";
import type { TemplateMetadata } from "../math/contracts";
import type { ContentFamily } from "./registry/types";
import type { DiscreteTask } from "../math/discrete-kit";
import { logic } from "../math/discrete-logic";
import { sets } from "../math/discrete-sets";
import { models } from "../math/discrete-models";
import { networks } from "../math/discrete-networks";
import { decisions } from "../math/discrete-decisions";

export const tasks: DiscreteTask[] = [
  ...forest,
  ...networks,
  ...decisions,
  ...logic,
  ...sets,
  ...models,
  ...procedures,
];
// Relative to the skill. Reading given groups and applying a single
// rule comes before comparing cases or justifying a bound. These are
// editorial estimates for selection, independent of exam emphasis.
const offsets: Readonly<Record<string, number>> = {
  "fd-approval": -1,
  "fd-branch-count": -1,
  "fd-order-choice": 1,
  "fd-set-members": -1,
  "fd-venn-bound": 1,
  "fd-partition-blocks": -1,
  "fd-color-ring": -1,
  "fd-forest-step": 1,
  "fd-bipartite": -1,
  "fd-policy-logic": 1,
  "fd-inference-chain": -1,
  "fd-proof-vocabulary": -1,
  "fd-savings": -1,
  "fd-seat-rows": -1,
};
const templates: TemplateMetadata[] = tasks.map((t) => ({
  id: t.id,
  title: t.title,
  description: t.goal,
  glossarySenses: discreteSenses(t.id),
  glossaryNoLink: discreteNoLink(t.id),
  version: 1,
  gradeBand:
    t.skill === "paired-records"
      ? "3–5"
      : ["fd-approval", "fd-branch-count", "fd-set-members"].includes(t.id) ||
          ([
            "graph-links",
            "graph-components",
            "finite-sets",
            "logic-statements",
          ].includes(t.skill) &&
            t.id !== "fd-policy-logic")
        ? "6–8"
        : "9–12",
  skillId: t.skill,
  difficultyOffset: offsets[t.id] ?? 0,
  ...(t.scene ? { requiredFigureCapability: "scenes-v1" as const } : {}),
}));
const generate = dispatch(
  templates,
  Object.fromEntries(
    tasks.map((t, index) => {
      const generator = chainFamily({
        template: templates[index]!,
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
          if (model.instance.walkthrough)
            problem.walkthrough = model.instance.walkthrough;
          return problem;
        },
      ];
    }),
  ),
);

export const family = {
  id: "discrete-depth",
  practice: { templates, generate, preserveAlgebra: true },
  lessons: tasks.map((t) => {
    // The browser can construct its worked examples without the server seed service.
    let state = 2881;
    const example = t.make((lo, hi) => {
      state = (state * 16807) % 2147483647;
      return lo + (state % (hi - lo + 1));
    }, false);
    return chainLesson({
      senses: discreteSenses(t.id),
      noLink: discreteNoLink(t.id),
      id: t.id,
      title: t.title,
      templateIds: [t.id],
      summary: t.opening,
      objectives: [t.goal, t.reasonGoal],
      openingTitle: t.headline,
      opening: [t.bridge],
      example: {
        prompt: example.prompt,
        // Retain the original ballot, truth table or set diagram when it
        // supplies the givens. The interactive lesson plays the worked steps.
        ...(example.figure
          ? { figure: example.figure }
          : example.walkthrough
            ? { figure: { kind: "scene" as const, scene: example.walkthrough } }
            : {}),
        steps: example.explanation,
        answer: String(example.answer),
      },
      methodTitle: "How to solve it",
      method: t.method,
      formalTitle: "The general rule",
      formal: [t.principle],
      pitfalls: [t.watch, t.secondWatch],
      parentGuide: t.coach,
    });
  }),
  methods: Object.fromEntries(
    tasks.map((t) => [
      t.id,
      {
        senses: discreteSenses(t.id),
        goal: t.goal,
        intuition: [t.opening, t.bridge].join("\n\n"),
        terms: t.terms,
        method: t.method,
        watch: t.watch,
      },
    ]),
  ),
  principles: Object.fromEntries(tasks.map((t) => [t.id, t.principle])),
  facetMappings: templates.map((t) => ({
    templateId: t.id,
    facetId: t.skillId + ".core",
    extent: "partial" as const,
  })),
  archetypes: tasks.map((t) => ({
    id: "discrete." + t.id.slice(3),
    domain: "advanced-math" as const,
    summary: t.goal,
  })),
  archetypeLinks: Object.fromEntries(
    tasks.map((t) => [t.id, ["discrete." + t.id.slice(3)]]),
  ),
} satisfies ContentFamily;
