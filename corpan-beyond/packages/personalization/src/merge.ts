/**
 * The personalization merge: learner profile + transfer cells → one merged
 * engine configuration. Implements the corpus merge rule
 * `w(k, property) = proximity × proficiency × recency` with two Phase 1
 * honesty constraints:
 *
 * - Proximity data per (pair, property) does not exist yet, so proximity is
 *   1 for every donor and the weight is carried by profile-side factors.
 *   The factor tables are versioned policy constants, not evidence claims;
 *   telemetry recalibrates them.
 * - Direct learner evidence is NOT produced here. Everything this module
 *   emits is an inferred prior, and each action carries its evidence grade
 *   and a shipMode: grades that may not ship as defaults become experiment
 *   flags (the evidence law).
 */
import {
  mayShipAsDefault,
  type CefrLevel,
  type EvidenceRef,
  type LanguageCode,
  type LearnerProfile,
  type Recency,
  type TransferCell,
  type TransferProperty,
} from "@corpan-beyond/schema";

export interface MergeConfig {
  version: string;
  proficiencyWeight: Record<CefrLevel, number>;
  recencyWeight: Record<Recency, number>;
  /** Floor applied to heritage languages for sound/lexicon properties
   * (engines E2/E3): heritage languages are high-weight donors for
   * phonology and high-frequency vocabulary even at low measured
   * proficiency [corpus MT§6]. */
  heritagePhonologyLexiconFloor: number;
  /** Donors below this weight contribute nothing (noise floor). */
  minWeight: number;
}

export const DEFAULT_MERGE_CONFIG: MergeConfig = {
  version: "0.1.0",
  proficiencyWeight: { A0: 0.1, A1: 0.2, A2: 0.35, B1: 0.5, B2: 0.7, C1: 0.85, C2: 1 },
  recencyWeight: { active: 1, recent: 0.7, dormant: 0.4 },
  heritagePhonologyLexiconFloor: 0.8,
  minWeight: 0.15,
};

export type ShipMode = "default" | "experiment-flag";

/** A served experiment flag paired with the donor cell that raised it, so
 * the governance audit can match a registered experiment cell-exactly
 * instead of falling back to flag-id-only matching. */
export interface ServedExperimentFlag {
  flagId: string;
  /** The donor cell's key (its l1). */
  cell: string;
}

export interface MergedAction {
  kind: "exploit" | "contrast";
  propertyId: string;
  statement: string;
  engines: string[];
  /** The max-weight donor for this property. */
  donor: LanguageCode;
  donorGroup: string;
  /** True when the source property named this donor explicitly; a scoped
   * finding outranks a group default at equal weight (specificity law). */
  memberScoped: boolean;
  weight: number;
  grade: TransferProperty["grade"];
  shipMode: ShipMode;
  refs: EvidenceRef[];
}

/** A false-friend inventory a donor language brings to this learner. */
export interface MergedFalseFriendSet {
  setId: string;
  donor: LanguageCode;
  donorGroup: string;
  weight: number;
  /** Each item pairs the trap with its correct translation. */
  items: string[];
  refs: EvidenceRef[];
  note?: string;
}

export interface MergedPlan {
  target: LanguageCode;
  mergeVersion: string;
  /** Pack versions pinned for the decision trace. */
  cellsUsed: Record<string, string>;
  actions: MergedAction[];
  /** Scoped false-friend inventories from every donor above the noise
   * floor; strong languages intrude most, so weight follows the donor. */
  falseFriends: MergedFalseFriendSet[];
  /** Actions gated behind experiment flags (C / C* grades), each paired
   * with the donor cell that raised it. */
  experimentFlags: ServedExperimentFlag[];
  /** From the native language's cell; expectation copy only, never gating. */
  paceModifier: number;
}

const HERITAGE_ENGINES = new Set(["E2", "E3"]);

function donorWeight(
  config: MergeConfig,
  proficiency: CefrLevel,
  recency: Recency,
  heritage: boolean,
  engines: string[],
): number {
  const base =
    config.proficiencyWeight[proficiency] * config.recencyWeight[recency];
  if (heritage && engines.some((e) => HERITAGE_ENGINES.has(e))) {
    return Math.max(base, config.heritagePhonologyLexiconFloor);
  }
  return base;
}

interface Donor {
  code: LanguageCode;
  proficiency: CefrLevel;
  recency: Recency;
  heritage: boolean;
}

/** Find the cell whose l1Members contain the donor language. */
export function cellForLanguage(
  cells: readonly TransferCell[],
  code: LanguageCode,
): TransferCell | undefined {
  return cells.find((cell) => cell.l1Members?.includes(code) || cell.l1 === code);
}

export function mergeProfile(
  profile: LearnerProfile,
  cells: readonly TransferCell[],
  config: MergeConfig = DEFAULT_MERGE_CONFIG,
): MergedPlan {
  const donors: Donor[] = [
    { code: profile.native, proficiency: "C2", recency: "active", heritage: false },
    ...profile.known
      .filter((k) => k.code !== profile.target)
      .map((k) => ({
        code: k.code,
        proficiency: k.proficiency,
        recency: k.recency,
        heritage: k.heritage ?? false,
      })),
  ];

  const best = new Map<string, MergedAction>();
  const falseFriends = new Map<string, MergedFalseFriendSet>();
  const cellsUsed: Record<string, string> = {};
  let paceModifier = 1;

  for (const donor of donors) {
    const cell = cellForLanguage(cells, donor.code);
    if (!cell || cell.target !== profile.target) continue;
    cellsUsed[cell.l1] = cell.memberScope;
    if (donor.code === profile.native) paceModifier = cell.paceModifier;

    for (const set of cell.falseFriendSets) {
      // A pair-specific inventory never fires for a sibling language.
      if (set.members && !set.members.includes(donor.code)) continue;
      // False friends are lexicon (E3): heritage floor applies.
      const weight = donorWeight(
        config,
        donor.proficiency,
        donor.recency,
        donor.heritage,
        ["E3"],
      );
      if (weight < config.minWeight) continue;
      const key = `${donor.code}:${set.id}`;
      const existing = falseFriends.get(key);
      if (existing && existing.weight >= weight) continue;
      falseFriends.set(key, {
        setId: set.id,
        donor: donor.code,
        donorGroup: cell.l1,
        weight,
        items: [...set.items],
        refs: set.refs ? [...set.refs] : [],
        ...(set.note !== undefined ? { note: set.note } : {}),
      });
    }

    const properties: Array<[MergedAction["kind"], TransferProperty]> = [
      ...cell.positiveProperties.map(
        (p): ["exploit", TransferProperty] => ["exploit", p],
      ),
      ...cell.negativeProperties.map(
        (p): ["contrast", TransferProperty] => ["contrast", p],
      ),
    ];
    for (const [kind, property] of properties) {
      // Member-scoped findings never fire for a sibling language.
      if (property.members && !property.members.includes(donor.code)) continue;
      const weight = donorWeight(
        config,
        donor.proficiency,
        donor.recency,
        donor.heritage,
        property.engines,
      );
      if (weight < config.minWeight) continue;
      const existing = best.get(property.id);
      if (existing && existing.weight >= weight) continue;
      best.set(property.id, {
        kind,
        propertyId: property.id,
        statement: property.statement,
        engines: property.engines,
        donor: donor.code,
        donorGroup: cell.l1,
        memberScoped: property.members !== undefined,
        weight,
        grade: property.grade,
        shipMode: mayShipAsDefault(property.grade) ? "default" : "experiment-flag",
        refs: property.refs,
      });
    }
  }

  const actions = [...best.values()].sort(
    (a, b) => b.weight - a.weight || a.propertyId.localeCompare(b.propertyId),
  );
  const mergedFalseFriends = [...falseFriends.values()].sort(
    (a, b) =>
      b.weight - a.weight ||
      a.donor.localeCompare(b.donor) ||
      a.setId.localeCompare(b.setId),
  );
  return {
    target: profile.target,
    mergeVersion: config.version,
    cellsUsed,
    actions,
    falseFriends: mergedFalseFriends,
    experimentFlags: actions
      .filter((a) => a.shipMode === "experiment-flag")
      .map((a) => ({ flagId: a.propertyId, cell: a.donorGroup })),
    paceModifier,
  };
}
