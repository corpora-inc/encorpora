import { createHash } from "node:crypto";
import type { FigureCapability, GeneratedProblem, TemplateMetadata } from "./contracts";
import { distributionSummary } from "./distribution-summary-pair";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { prismBaseArea } from "./prism-base-area";
import { random, type Random } from "./distribution-practice";
import { ratioTablePlot } from "./ratio-table-plot";
import { rigidMotionAngle } from "./rigid-motion-angle";
import { chooseAxes, defineAxis } from "./variation/axes";

type Surface = {
  prompt: string;
  response: GeneratedProblem["public"]["response"];
  answer: string;
  hint: string;
  explanation: string[];
  figure?: GeneratedProblem["public"]["figure"];
  choiceFeedback?: Record<string, string>;
  workGrading?: GeneratedProblem["workGrading"];
  pointGrading?: GeneratedProblem["pointGrading"];
};

type Entry = {
  since: number;
  tasks: Readonly<Record<string, { figure?: FigureCapability }>>;
  build: (r: Random, task: string) => Surface;
};

/** Lettered parts of standards already linked to these templates.
 * Each task is drawn on its own axis, at `since`, so older versions reprint. */
export const letteredParts: Record<string, Entry> = {
  "prism-volume-edges": {
    since: 2,
    tasks: {
      "base-area-volume": { figure: "scenes-v1" },
      "base-area-height": { figure: "scenes-v1" },
    },
    build: (r, task) => {
      const built = prismBaseArea(r, task);
      return built;
    },
  },
  "ratio-table-missing": {
    since: 2,
    tasks: {
      "plot-table-pairs": { figure: "scenes-v1" },
      "compare-two-tables": { figure: "scenes-v1" },
    },
    build: (r, task) => ratioTablePlot(r, task),
  },
  "rigid-motion-measure-verify": {
    since: 2,
    tasks: { "nonright-angle-measure": { figure: "scenes-v1" } },
    build: (r, task) => rigidMotionAngle(r, task),
  },
  "typical-value-choice": {
    since: 2,
    tasks: { "center-spread-reason": { figure: "scenes-v1" } },
    build: (r, task) => distributionSummary(r, task),
  },
};

export function withLetteredPartMetadata(meta: TemplateMetadata): TemplateMetadata {
  const entry = letteredParts[meta.id];
  if (!entry) return meta;
  return {
    ...meta,
    version: Math.max(meta.version, entry.since),
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    // A fallback admits by its response and its figure format
    // (clientCanDraw); a template with no figure keeps its own admission.
    ...(meta.requiredResponseCapability
      ? meta.fallbackCapabilities
        ? { fallbackCapabilities: meta.fallbackCapabilities }
        : meta.requiredFigureCapability
          ? {
              fallbackCapabilities: {
                response: meta.requiredResponseCapability,
                figure: meta.requiredFigureCapability,
              },
            }
          : {}
      : { hasNumericVariants: true as const }),
    description: `${meta.description} Also practices ${Object.keys(entry.tasks).join(", ").replaceAll("-", " ")}.`,
  };
}

export function letteredPartProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
): GeneratedProblem | null {
  const entry = letteredParts[meta.id];
  if (!entry || forcingLegacySurfaces()) return null;
  const names = Object.keys(entry.tasks);
  const axis = defineAxis("task", ["legacy", ...names], {
    legacy: "legacy",
    silentLegacy: true,
    since: entry.since,
    weights: [names.length, ...names.map(() => 1)],
    needs: Object.fromEntries(
      names.flatMap((name) => {
        const figure = entry.tasks[name]?.figure;
        return figure ? [[name, figure] as const] : [];
      }),
    ),
  });
  const task = force ?? chooseAxes(meta.id, seed, { task: axis }).task;
  if (task === "legacy") return null;
  if (!entry.tasks[task]) throw new Error(`Unknown task ${task}`);
  const surface = entry.build(random(`${meta.id}:task:${task}`, seed), task);
  const {
    prompt,
    response,
    figure,
    answer,
    explanation,
    hint,
    choiceFeedback,
    workGrading,
    pointGrading,
  } = surface;
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([meta.id, entry.since, seed]))
        .digest("hex"),
      templateId: meta.id,
      templateVersion: entry.since,
      seed,
      skillId: meta.skillId,
      prompt,
      response,
      ...(figure ? { figure } : {}),
    },
    answer,
    explanation,
    hint,
    ...(choiceFeedback ? { choiceFeedback } : {}),
    ...(workGrading ? { workGrading } : {}),
    ...(pointGrading ? { pointGrading } : {}),
    variant: { id: task, axes: { task, clause: task } },
  };
}
