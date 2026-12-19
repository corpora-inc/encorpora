/**
 * E3 drill builder. Input: a merged plan (the single place profile × cells
 * meet). Output: drill specs plus the confusable sets the E1 planner needs
 * to keep set-mates out of the same introduction batch.
 *
 * The paired-contrast rule is the pedagogy here: each false-friend item
 * carries the trap and its correct translation together, and the set as a
 * whole is never introduced as a batch of lookalikes [corpus MT§3, T2].
 */
import type {
  MergedFalseFriendSet,
  MergedPlan,
  ShipMode,
} from "@corpan-beyond/personalization";
import type { EvidenceRef, LanguageCode } from "@corpan-beyond/schema";

export type ContrastDrillKind = "false-friend-contrast" | "property-contrast" | "bridge";

export interface ContrastDrill {
  /** Stable id; doubles as the scheduler's card id. */
  id: string;
  kind: ContrastDrillKind;
  /** For false friends: the trap and its correction in one item. */
  prompt: string;
  donor: LanguageCode;
  donorGroup: string;
  weight: number;
  shipMode: ShipMode;
  /** Set id whose members must never share an introduction batch. */
  confusableGroup?: string;
  refs: EvidenceRef[];
}

function falseFriendDrills(set: MergedFalseFriendSet): ContrastDrill[] {
  const group = `ff:${set.donor}:${set.setId}`;
  return set.items.map((item, index) => ({
    id: `${group}:${index + 1}`,
    kind: "false-friend-contrast" as const,
    prompt: item,
    donor: set.donor,
    donorGroup: set.donorGroup,
    weight: set.weight,
    // The paired-contrast format itself is the graded pedagogy; item
    // inventories are lexical facts whose provenance rides in refs.
    shipMode: "default" as const,
    confusableGroup: group,
    refs: set.refs,
  }));
}

/** Deterministic: ordered by weight (desc), then id. */
export function buildContrastDrills(plan: MergedPlan): ContrastDrill[] {
  const drills: ContrastDrill[] = plan.falseFriends.flatMap(falseFriendDrills);
  for (const action of plan.actions) {
    if (!action.engines.includes("E3")) continue;
    drills.push({
      id: `prop:${action.donor}:${action.propertyId}`,
      kind: action.kind === "exploit" ? "bridge" : "property-contrast",
      prompt: action.statement,
      donor: action.donor,
      donorGroup: action.donorGroup,
      weight: action.weight,
      shipMode: action.shipMode,
      refs: action.refs,
    });
  }
  return drills.sort(
    (a, b) => b.weight - a.weight || a.id.localeCompare(b.id),
  );
}

/**
 * Confusable sets for the E1 planner: set id → member drill ids. Only
 * groups with at least two members constrain anything.
 */
export function contrastConfusableSets(
  drills: readonly ContrastDrill[],
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const drill of drills) {
    if (drill.confusableGroup === undefined) continue;
    const members = groups.get(drill.confusableGroup) ?? [];
    members.push(drill.id);
    groups.set(drill.confusableGroup, members);
  }
  return new Map(
    [...groups.entries()]
      .filter(([, members]) => members.length >= 2)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}
