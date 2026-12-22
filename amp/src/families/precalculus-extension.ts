import { chainLesson } from "../content/chain-lesson-kit";
import { chainFamily, dispatch, numberSurface } from "../math/chain-kit";
import type { TemplateMetadata } from "../math/contracts";
import { curves } from "../math/precalculus-extension-curves";
import { inequalities } from "../math/precalculus-inequalities";
import { inference } from "../math/precalculus-inference";
import { periods } from "../math/precalculus-periods";
import { representations } from "../math/precalculus-representations";
import { models } from "../math/precalculus-extension-models";
import { vectors } from "../math/precalculus-extension-vectors";
import { defineAxis } from "../math/variation/axes";
import type { ContentFamily } from "./registry/types";

export const tasks = [
  ...models,
  ...curves,
  ...vectors,
  ...representations,
  ...inference,
  ...periods,
  ...inequalities,
];

// Avoid the geometry sense of “secant” and “tangent” in trig lessons.
// Secant as a reciprocal is defined in the lesson itself.
const angle = { degree: "degree-angle", degrees: "degree-angle" };
const logarithm = { base: "base-exponent", scale: "scale-axis" };
const senses: Record<string, Record<string, string>> = {
  "pcx-polynomial-signs": { interval: "interval", intervals: "interval" },
  "pcx-rational-signs": { interval: "interval", intervals: "interval" },
  "pcx-tangent": {
    ...angle,
    tangent: "tangent-trig",
    period: "period",
    periods: "period",
  },
  "pcx-reciprocal": angle,
  "pcx-angle-set": { ...angle, tangent: "tangent-trig", period: "period" },
  "pcx-cycle": { period: "period" },
  "pcx-log-fit": logarithm,
  "pcx-exp-roots": { base: "base-exponent" },
  "pcx-quotient-line": { term: "term-expression" },
  "pcx-wave-rates": { interval: "interval", intervals: "interval" },
  "pcx-secant": { interval: "interval" },
  "pcx-polar-distance": { ...angle, distance: "distance" },
  "pcx-log-scale": logarithm,
  "pcx-semilog": logarithm,
  "pcx-identity": {
    identity: "identity-equation",
    term: "term-expression",
    terms: "term-expression",
    product: "product-multiply",
  },
  "pcx-hole": { term: "term-expression", terms: "term-expression" },
  "pcx-velocity": { component: "component", distance: "distance" },
};
const noLinks: Record<string, string[]> = {
  "pcx-reciprocal": ["secant"],
  "pcx-secant": ["secant"],
  "pcx-wave-rates": ["secant"],
  "pcx-transition": ["round", "rounds"],
};

const templates: TemplateMetadata[] = tasks.map((t) => ({
  id: t.id,
  version: 1,
  title: t.title,
  description: t.goal,
  gradeBand: "9–12",
  skillId: t.skill,
  glossarySenses: senses[t.id],
  glossaryNoLink: noLinks[t.id],
  difficultyOffset: t.offset ?? 0,
  ...(t.shown ? { requiredFigureCapability: "scenes-v1" as const } : {}),
}));

const generate = dispatch(
  templates,
  Object.fromEntries(
    tasks.map((t, i) => {
      const generator = chainFamily({
        template: templates[i]!,
        axes: { target: defineAxis("target", t.targets) },
        model: (rng, { target }) => ({
          target,
          instance: t.make(rng, target === t.targets[1]),
        }),
        variant: (m) => m.target,
        render: ({ instance }) => ({
          ...numberSurface({ ...instance, answer: String(instance.answer) }),
          ...(instance.given
            ? { figure: { kind: "scene" as const, scene: instance.given } }
            : {}),
        }),
      });
      return [
        t.id,
        (seed: string) => {
          const { problem, model } = generator.generate(seed);
          problem.walkthrough = model.instance.walkthrough;
          return problem;
        },
      ];
    }),
  ),
);

export const family = {
  id: "precalculus-extension",
  practice: { templates, generate, preserveAlgebra: true },
  lessons: tasks.map((t) => {
    // Reference lessons are built in the browser too. Keep each example
    // reproducible without importing the server's random seed service.
    let state = 2881;
    const example = t.make((lo, hi) => {
      state = (state * 16807) % 2147483647;
      return lo + (state % (hi - lo + 1));
    }, false);
    return chainLesson({
      id: t.id,
      title: t.title,
      templateIds: [t.id],
      summary: t.summary,
      senses: senses[t.id],
      noLink: noLinks[t.id],
      objectives: [t.goal, t.reasoning],
      openingTitle: t.question,
      opening: [t.intuition],
      example: {
        prompt: example.prompt,
        figure: { kind: "scene", scene: example.given ?? example.walkthrough },
        steps: example.explanation,
        answer: String(example.answer),
      },
      methodTitle: "How to solve it",
      method: t.method,
      formalTitle: "The general rule",
      formal: [t.rule],
      pitfalls: [t.watch, t.contrast],
      parentGuide: t.coach,
    });
  }),
  methods: Object.fromEntries(
    tasks.map((t) => [
      t.id,
      {
        goal: t.goal,
        senses: senses[t.id],
        noLink: noLinks[t.id],
        intuition: [t.summary, t.intuition].join("\n\n"),
        method: t.method,
        watch: t.watch,
      },
    ]),
  ),
  principles: Object.fromEntries(tasks.map((t) => [t.id, t.rule])),
  facetMappings: templates.map((t) => ({
    templateId: t.id,
    facetId:
      t.id === "pcx-identity"
        ? "trigonometric-identities.HSF.TF.C.8"
        : t.skillId + ".core",
    extent: "partial" as const,
  })),
  connections: [
    {
      from: "pcx-secant-estimates",
      to: "pcx-model-constraints",
      kind: "application",
      explanation:
        "A straight estimate can miss a curved trend. Comparing the miss at successive times tests whether a forecast is drifting away from the measurements.",
      templateIds: ["pcx-secant", "pcx-drift"],
    },
    {
      from: "pcx-model-constraints",
      to: "model-validation",
      kind: "application",
      explanation:
        "A physical limit gives a first test of a forecast. Residuals compare predictions with actual measurements throughout the proposed interval.",
      templateIds: ["pcx-constraint", "model-residual-conclusion"],
    },
    {
      from: "pcx-periodic-motion",
      to: "pcx-polar-change",
      kind: "related",
      explanation:
        "A rotating marker has both a height and a distance from the pole. Their rates can differ even on the same arc.",
      templateIds: ["pcx-wave-rates", "pcx-polar-distance"],
    },
    {
      from: "pcx-exponential-fit",
      to: "pcx-log-models",
      kind: "extension",
      explanation:
        "The ratio between two readings gives the growth factor. On a plot of logarithms the same ratio determines the slope between the two points.",
      templateIds: ["pcx-exp-fit", "pcx-semilog"],
    },
    {
      from: "pcx-composed-equations",
      to: "pcx-model-constraints",
      kind: "related",
      explanation:
        "A substituted root must fit the range of the exponential. A model also restricts candidate answers through the meaning of its quantities.",
      templateIds: ["pcx-exp-roots", "pcx-constraint"],
    },
    {
      from: "pcx-rational-asymptotes",
      to: "pcx-secant-estimates",
      kind: "related",
      explanation:
        "A slant asymptote approximates a curve far along its tails. A secant estimates a value between two observations. Subtraction measures the signed error of each line.",
      templateIds: ["pcx-quotient-line", "pcx-secant"],
    },
  ],
  archetypes: [
    {
      id: "trig.quotient-graphs",
      domain: "advanced-math",
      summary:
        "Locate breaks and extrema in quotient and reciprocal trigonometric functions.",
    },
    {
      id: "coordinate.circle-branches",
      domain: "advanced-math",
      summary:
        "Use the appropriate branch of a circle to recover a missing coordinate.",
    },
    {
      id: "parametric.vector-rate",
      domain: "advanced-math",
      summary: "Compute component rates from a time-dependent position vector.",
    },
    {
      id: "matrix.transition",
      domain: "advanced-math",
      summary:
        "Predict state counts by applying simultaneous transitions more than once.",
    },
  ],
  archetypeLinks: Object.fromEntries(tasks.map((t) => [t.id, [t.archetype]])),
} satisfies ContentFamily;
