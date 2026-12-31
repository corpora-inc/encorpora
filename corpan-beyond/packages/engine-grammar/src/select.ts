/**
 * Capsule selection: which variant of each capsule this learner gets, and
 * why. Deterministic, pure, and traceable — the driving action is named in
 * the output so a decision trace can point at it.
 */
import { mayShipAsDefault, type EvidenceGrade, type EvidenceRef, type LanguageCode } from "@corpan-beyond/schema";
import type { MergedAction, MergedPlan, ShipMode } from "@corpan-beyond/personalization";
import type { CapsuleVariant, GrammarCapsule } from "./capsule.js";

export interface CapsulePlan {
  capsuleId: string;
  feature: string;
  capsuleVersion: string;
  variantId: string;
  summary: string;
  /** The winning variant's own evidence grade, for honest display. */
  variantGrade: EvidenceGrade;
  /** The action that switched this variant on. */
  drivingPropertyId: string;
  donor: LanguageCode;
  weight: number;
  /** Experiment-flagged when the variant grade or the driving action is
   * below the default bar — nothing ships silently on weak evidence. */
  shipMode: ShipMode;
  refs: EvidenceRef[];
  reExposure?: {
    policy: string;
    drivingPropertyId: string;
    refs: EvidenceRef[];
  };
}

interface Candidate {
  variant: CapsuleVariant;
  variantIndex: number;
  action: MergedAction;
}

/** Heaviest action wins; at equal weight a member-scoped finding outranks
 * a group default; remaining ties fall to variant file order, then id. */
function beats(a: Candidate, b: Candidate): boolean {
  if (a.action.weight !== b.action.weight) return a.action.weight > b.action.weight;
  if (a.action.memberScoped !== b.action.memberScoped) return a.action.memberScoped;
  if (a.variantIndex !== b.variantIndex) return a.variantIndex < b.variantIndex;
  return a.action.propertyId.localeCompare(b.action.propertyId) < 0;
}

export function selectCapsules(
  plan: MergedPlan,
  capsules: readonly GrammarCapsule[],
): CapsulePlan[] {
  const result: CapsulePlan[] = [];
  for (const capsule of capsules) {
    if (capsule.target !== plan.target) continue;

    let best: Candidate | undefined;
    for (const [variantIndex, variant] of capsule.variants.entries()) {
      for (const action of plan.actions) {
        if (!variant.activatesOn.includes(action.propertyId)) continue;
        const candidate: Candidate = { variant, variantIndex, action };
        if (!best || beats(candidate, best)) best = candidate;
      }
    }
    if (!best) continue;

    const shipMode: ShipMode =
      mayShipAsDefault(best.variant.grade) && best.action.shipMode === "default"
        ? "default"
        : "experiment-flag";

    const decayDriver = capsule.reExposure
      ? plan.actions.find((a) => capsule.reExposure!.activatesOn.includes(a.propertyId))
      : undefined;

    result.push({
      capsuleId: capsule.id,
      feature: capsule.feature,
      capsuleVersion: capsule.version,
      variantId: best.variant.id,
      summary: best.variant.summary,
      variantGrade: best.variant.grade,
      drivingPropertyId: best.action.propertyId,
      donor: best.action.donor,
      weight: best.action.weight,
      shipMode,
      refs: best.variant.refs,
      ...(decayDriver && capsule.reExposure
        ? {
            reExposure: {
              policy: capsule.reExposure.policy,
              drivingPropertyId: decayDriver.propertyId,
              refs: capsule.reExposure.refs,
            },
          }
        : {}),
    });
  }
  return result.sort((a, b) => a.capsuleId.localeCompare(b.capsuleId));
}
