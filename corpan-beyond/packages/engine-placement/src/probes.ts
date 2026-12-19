/**
 * Plan-driven probes. The merged plan says where placement must look:
 * exposure checks are forced by E8/E5 properties (school English must be
 * detected, never assumed), and E12 lexicon head-starts raise the
 * vocabulary probe's starting band so the floor doesn't waste time.
 */
import type { EvidenceRef } from "@corpan-beyond/schema";
import type { MergedAction, MergedPlan, ShipMode } from "@corpan-beyond/personalization";
import type { PlacementBand } from "./policy.js";

export type ProbeKind = "vocabulary" | "exposure-check" | "feature-pretest";

export interface PlacementProbe {
  id: string;
  kind: ProbeKind;
  /** For feature pretests, the capsule feature being pre-tested. */
  feature?: string;
  startBand: PlacementBand;
  mandatory: boolean;
  /** The plan action that demanded or informed this probe. */
  drivingPropertyId: string;
  donor: string;
  shipMode: ShipMode;
  refs: EvidenceRef[];
}

function isExposureCheck(action: MergedAction): boolean {
  return action.engines.includes("E8") || action.engines.includes("E5");
}

function isLexiconHeadStart(action: MergedAction): boolean {
  return action.kind === "exploit" && action.engines.includes("E12");
}

function isGrammarSignal(action: MergedAction): boolean {
  return action.engines.includes("E10");
}

function strongest(actions: MergedAction[]): MergedAction | undefined {
  return actions.sort(
    (a, b) =>
      b.weight - a.weight ||
      Number(b.memberScoped) - Number(a.memberScoped) ||
      a.propertyId.localeCompare(b.propertyId),
  )[0];
}

export function buildPlacementProbes(plan: MergedPlan): PlacementProbe[] {
  const probes: PlacementProbe[] = [];

  // Vocabulary probe always runs; a lexicon head-start raises its floor.
  const headStart = strongest(plan.actions.filter(isLexiconHeadStart));
  probes.push({
    id: "vocabulary",
    kind: "vocabulary",
    startBand: headStart ? "A2" : "A0",
    mandatory: true,
    drivingPropertyId: headStart?.propertyId ?? "none",
    donor: headStart?.donor ?? plan.target,
    shipMode: headStart?.shipMode ?? "default",
    refs: headStart?.refs ?? [],
  });

  // Exposure checks: every E8/E5 action forces one, by property.
  for (const action of plan.actions.filter(isExposureCheck)) {
    probes.push({
      id: `exposure:${action.propertyId}`,
      kind: "exposure-check",
      startBand: "A1",
      mandatory: true,
      drivingPropertyId: action.propertyId,
      donor: action.donor,
      shipMode: action.shipMode,
      refs: action.refs,
    });
  }

  // Feature pretest: the article module is confirmed, not assumed.
  const grammar = strongest(plan.actions.filter(isGrammarSignal));
  if (grammar) {
    probes.push({
      id: `pretest:${grammar.propertyId}`,
      kind: "feature-pretest",
      feature: "articles",
      startBand: "A1",
      mandatory: false,
      drivingPropertyId: grammar.propertyId,
      donor: grammar.donor,
      shipMode: grammar.shipMode,
      refs: grammar.refs,
    });
  }

  return probes;
}
