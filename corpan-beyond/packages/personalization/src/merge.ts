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

export interface MergedAction {
  kind: "exploit" | "contrast";
  propertyId: string;
  statement: string;
  engines: string[];
  /** The max-weight donor for this property. */
  donor: LanguageCode;
  donorGroup: string;
  weight: number;
  grade: TransferProperty["grade"];
  shipMode: ShipMode;
  refs: EvidenceRef[];
}

export interface MergedPlan {
  target: LanguageCode;
  mergeVersion: string;
  /** Pack versions pinned for the decision trace. */
  cellsUsed: Record<string, string>;
  actions: MergedAction[];
  /** Ids of actions gated behind experiment flags (C / C* grades). */
  experimentFlags: string[];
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
  const cellsUsed: Record<string, string> = {};
  let paceModifier = 1;

  for (const donor of donors) {
    const cell = cellForLanguage(cells, donor.code);
    if (!cell || cell.target !== profile.target) continue;
    cellsUsed[cell.l1] = cell.memberScope;
    if (donor.code === profile.native) paceModifier = cell.paceModifier;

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
  return {
    target: profile.target,
    mergeVersion: config.version,
    cellsUsed,
    actions,
    experimentFlags: actions
      .filter((a) => a.shipMode === "experiment-flag")
      .map((a) => a.propertyId),
    paceModifier,
  };
}
