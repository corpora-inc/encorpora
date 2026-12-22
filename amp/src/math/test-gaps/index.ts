import type { GeneratedProblem, TemplateMetadata } from "../contracts";
import { extendProblem } from "../clause-kit";
import { forcingLegacySurfaces } from "../number-domain-axes";
import type { TestGapEntry } from "./kit";
import { algebraTasks } from "./algebra";
import { curveTasks } from "./curves";
import { displayTasks } from "./displays";
import { growthTasks } from "./growth";
import { inequalityTasks } from "./inequality";
import { motionRuleTasks } from "./motion-rules";
import { planeTasks } from "./plane";
import { quadraticTasks } from "./quadratics";
import { relationshipTasks } from "./relationships";
import { scaleTasks } from "./scales";
import { scatterTasks } from "./scatter";
import { summaryTasks } from "./summaries";
import { surfaceTasks } from "./surface";
import { twoLetterTasks } from "./two-letters";

/** Every type that gained tasks from the released tests. */
export const testGapEntries: Readonly<Record<string, TestGapEntry>> = {
  ...surfaceTasks,
  ...inequalityTasks,
  ...growthTasks,
  ...motionRuleTasks,
  ...twoLetterTasks,
  ...scatterTasks,
  ...displayTasks,
  ...curveTasks,
  ...scaleTasks,
  ...quadraticTasks,
  ...summaryTasks,
  ...relationshipTasks,
  ...algebraTasks,
  ...planeTasks,
};

/** The catalog entry before these tasks: what the earlier layers version by. */
export function beforeTestGapMetadata<T extends TemplateMetadata | undefined>(
  meta: T,
): T {
  const e = meta && testGapEntries[meta.id];
  return e ? { ...meta, version: e.since - 1 } : meta;
}

export function withTestGapMetadata(meta: TemplateMetadata): TemplateMetadata {
  const e = testGapEntries[meta.id];
  if (!e) return meta;
  if (meta.version !== e.since - 1)
    throw new Error(`${meta.id}: tasks since ${e.since}, not ${meta.version}`);
  return {
    ...meta,
    version: e.since,
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    // Every task's format is needed for admission (clientCanDraw).
    requiredResponseCapabilities: [
      ...new Set([
        ...(meta.requiredResponseCapabilities ?? []),
        ...(meta.requiredResponseCapability
          ? [meta.requiredResponseCapability]
          : []),
        ...e.capabilities,
      ]),
    ],
    ...(!meta.requiredResponseCapability || e.numeric
      ? { hasNumericVariants: true as const }
      : {}),
  };
}

export function testGapProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
): GeneratedProblem | null {
  const e = testGapEntries[meta.id];
  if (!e || forcingLegacySurfaces() || (force && !e.tasks.includes(force)))
    return null;
  return extendProblem(
    meta,
    seed,
    {
      since: e.since,
      variants: e.tasks,
      capability: undefined,
      build: e.build,
    },
    force,
  );
}
