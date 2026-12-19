/**
 * Perception session builder. Selection is additive (every contrast a
 * learner's E2 properties switch on fires); trials are identification
 * format — hear one word, pick between the pair — built deterministically
 * from (contrast, policy, seed) and resolved against a bank manifest when
 * one exists.
 */
import { mulberry32 } from "@corpan-beyond/engine-fsrs";
import { mayShipAsDefault } from "@corpan-beyond/schema";
import type { MergedAction, MergedPlan, ShipMode } from "@corpan-beyond/personalization";
import type { BankManifest } from "./bank.js";
import type { PerceptionContrast } from "./contrast.js";
import type { PerceptionPolicy } from "./policy.js";

export interface SelectedContrast {
  contrast: PerceptionContrast;
  drivingPropertyId: string;
  donor: string;
  weight: number;
  shipMode: ShipMode;
}

function beats(a: MergedAction, b: MergedAction): boolean {
  if (a.weight !== b.weight) return a.weight > b.weight;
  if (a.memberScoped !== b.memberScoped) return a.memberScoped;
  return a.propertyId.localeCompare(b.propertyId) < 0;
}

/** All contrasts this plan switches on, each with its driving action. */
export function selectContrasts(
  plan: MergedPlan,
  contrasts: readonly PerceptionContrast[],
): SelectedContrast[] {
  const selected: SelectedContrast[] = [];
  for (const contrast of contrasts) {
    if (contrast.target !== plan.target) continue;
    let driver: MergedAction | undefined;
    for (const action of plan.actions) {
      if (!contrast.activatesOn.includes(action.propertyId)) continue;
      if (!driver || beats(action, driver)) driver = action;
    }
    if (!driver) continue;
    selected.push({
      contrast,
      drivingPropertyId: driver.propertyId,
      donor: driver.donor,
      weight: driver.weight,
      shipMode:
        mayShipAsDefault(contrast.grade) && driver.shipMode === "default"
          ? "default"
          : "experiment-flag",
    });
  }
  return selected.sort(
    (a, b) => b.weight - a.weight || a.contrast.id.localeCompare(b.contrast.id),
  );
}

export type TrialAudio =
  | { status: "bank-pending" }
  | { status: "resolved"; bankId: string; talkerId: string; objectKey: string };

export interface PerceptionTrial {
  trialId: string;
  contrastId: string;
  pairIndex: number;
  /** Which side of the pair is played. */
  plays: "a" | "b";
  /** Fixed choice order [pair.a, pair.b]: position never leaks the answer. */
  choices: [string, string];
  correctChoice: 0 | 1;
  /** Deterministic talker slot; a manifest maps slots to real talkers. */
  talkerSlot: number;
  audio: TrialAudio;
}

export interface PerceptionSession {
  contrastId: string;
  policyVersion: string;
  seed: number;
  talkerCount: number;
  shipMode: ShipMode;
  trials: PerceptionTrial[];
}

export interface SessionInput {
  selected: SelectedContrast;
  policy: PerceptionPolicy;
  seed: number;
  /** Current dial position; defaults to the policy's initial value. */
  talkerCount?: number;
  manifest?: BankManifest;
}

export function buildPerceptionSession(input: SessionInput): PerceptionSession {
  const { contrast, shipMode } = input.selected;
  const talkerCount = input.talkerCount ?? input.policy.talkersInitial;
  if (input.manifest && input.manifest.contrastId !== contrast.id) {
    throw new Error(
      `bank "${input.manifest.bankId}" is for "${input.manifest.contrastId}", not "${contrast.id}"`,
    );
  }
  const rand = mulberry32(input.seed);
  const trials: PerceptionTrial[] = [];
  for (let n = 0; n < input.policy.trialsPerSession; n++) {
    const pairIndex = Math.floor(rand() * contrast.pairs.length);
    const pair = contrast.pairs[pairIndex]!;
    const plays: "a" | "b" = rand() < 0.5 ? "a" : "b";
    const talkerSlot = Math.floor(rand() * talkerCount);
    trials.push({
      trialId: `${contrast.id}:${input.seed}:${n + 1}`,
      contrastId: contrast.id,
      pairIndex,
      plays,
      choices: [pair.a, pair.b],
      correctChoice: plays === "a" ? 0 : 1,
      talkerSlot,
      audio: resolveAudio(input.manifest, pairIndex, plays, talkerSlot),
    });
  }
  return {
    contrastId: contrast.id,
    policyVersion: input.policy.version,
    seed: input.seed,
    talkerCount,
    shipMode,
    trials,
  };
}

function resolveAudio(
  manifest: BankManifest | undefined,
  pairIndex: number,
  plays: "a" | "b",
  talkerSlot: number,
): TrialAudio {
  if (!manifest) return { status: "bank-pending" };
  const item = manifest.items.find((i) => i.pairIndex === pairIndex);
  const files = item?.files
    .filter((f) => f.says === plays)
    .sort((x, y) => x.talkerId.localeCompare(y.talkerId));
  if (!files || files.length === 0) return { status: "bank-pending" };
  const file = files[talkerSlot % files.length]!;
  return {
    status: "resolved",
    bankId: manifest.bankId,
    talkerId: file.talkerId,
    objectKey: file.objectKey,
  };
}
