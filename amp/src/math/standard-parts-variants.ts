import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import type { ClauseBuilder } from "./clause-kit";
import { countRearranged } from "./count-rearranged-set";
import { describeMeasurement } from "./describe-data-measurement";
import { random } from "./distribution-practice";
import { fractionModelReason } from "./fraction-equivalence-model-reason";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { chooseAxes, defineAxis } from "./variation/axes";
import { rationalLocation } from "./rational-location-choice";

type Entry = {
  since: number;
  tasks: readonly string[];
  response: NonNullable<TemplateMetadata["requiredResponseCapability"]>;
  build: ClauseBuilder;
};
export const standardParts: Record<string, Entry> = {
  "count-objects": {
    since: 3,
    tasks: ["rearranged-total", "recount-order"],
    response: "single-choice-v1",
    build: countRearranged,
  },
  "fraction-equivalence-choice": {
    since: 2,
    tasks: ["strip-equality-reason", "line-equality-reason"],
    response: "single-choice-v1",
    build: fractionModelReason,
  },
  "point-on-signed-grid": {
    since: 2,
    tasks: ["rational-horizontal", "rational-vertical", "rational-pair"],
    response: "figure-choice-v1",
    build: rationalLocation,
  },
  "statistical-question-distribution-answer": {
    since: 2,
    tasks: ["measurement-description"],
    response: "single-choice-v1",
    build: describeMeasurement,
  },
};

export function withStandardPartsMetadata(
  meta: TemplateMetadata,
): TemplateMetadata {
  const entry = standardParts[meta.id];
  if (!entry) return meta;
  return {
    ...meta,
    version: Math.max(meta.version, entry.since),
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    // Typed-entry templates retain admission for clients with no optional
    // responses. The task declaration above and generateProblemFor enforce
    // the added response; a client without it receives the legacy surface.
    ...(meta.requiredResponseCapability
      ? {
          requiredResponseCapabilities: [
            ...new Set([
              ...(meta.requiredResponseCapabilities ?? []),
              meta.requiredResponseCapability,
              entry.response,
            ]),
          ],
          // A fallback admits by its response and its figure format
          // (clientCanDraw). A template with no figure is admitted by its
          // required responses alone.
          ...(meta.fallbackCapabilities
            ? { fallbackCapabilities: meta.fallbackCapabilities }
            : meta.requiredFigureCapability
              ? {
                  fallbackCapabilities: {
                    response: meta.requiredResponseCapability,
                    figure: meta.requiredFigureCapability,
                  },
                }
              : {}),
        }
      : { hasNumericVariants: true as const }),
    description: `${meta.description} Also practices ${entry.tasks.join(", ").replaceAll("-", " ")}.`,
  };
}

export function standardPartsProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
): GeneratedProblem | null {
  const entry = standardParts[meta.id];
  if (!entry || forcingLegacySurfaces()) return null;
  const axis = defineAxis("task", ["legacy", ...entry.tasks], {
    legacy: "legacy",
    silentLegacy: true,
    since: entry.since,
    weights: [entry.tasks.length, ...entry.tasks.map(() => 1)],
    needs: Object.fromEntries(
      entry.tasks.map((t) => [t, "scenes-v1" as const]),
    ),
  });
  const task = force ?? chooseAxes(meta.id, seed, { task: axis }).task;
  if (task === "legacy") return null;
  if (!entry.tasks.includes(task)) throw new Error(`Unknown task ${task}`);
  const surface = entry.build(random(`${meta.id}:task:${task}`, seed), task);
  const { prompt, response, figure, ...privateFields } = surface;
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
    ...privateFields,
    ...(response.kind === "figure-choice"
      ? {
          walkthrough: response.options.find((o) => o.id === surface.answer)!
            .scene,
        }
      : {}),
    // `clause` also selects the existing task-specific lesson-method path.
    variant: { id: task, axes: { task, clause: task } },
  };
}
