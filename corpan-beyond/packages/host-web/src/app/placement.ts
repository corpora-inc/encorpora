/**
 * Placement flow: the engine owns routing, probes, the staircase and the
 * savings credit; the host owns the banded items (content.ts) and this
 * loop around them. Savings credit seeds memory state at the policy's
 * graded seed rating; it is labeled in the UI with its grade and is not
 * mastery, per the evidence law.
 */
import {
  buildPlacementProbes,
  walkStaircase,
  creditPlacedItems,
  DEFAULT_PLACEMENT_POLICY,
  PLACEMENT_BANDS,
  type PlacementBand,
  type PlacementPolicy,
  type PlacementProbe,
  type StaircaseResult,
} from "@corpan-beyond/engine-placement";
import type { MemoryModel } from "@corpan-beyond/engine-fsrs";
import type { MergedPlan } from "@corpan-beyond/personalization/browser";
import { PLACEMENT_ITEMS, type PlacementItem } from "./content.js";
import type { CardStore } from "./cards.js";

export interface PlacementState {
  probe: PlacementProbe;
  answers: boolean[];
  askedIds: string[];
  correctIds: string[];
  result: StaircaseResult;
  done: boolean;
}

const FALLBACK_PROBE: PlacementProbe = {
  id: "default-vocabulary",
  kind: "vocabulary",
  startBand: "A2",
  mandatory: true,
  drivingPropertyId: "host-default",
  donor: "host",
  shipMode: "default",
  refs: [],
};

export function startPlacement(
  plan: MergedPlan,
  policy: PlacementPolicy = DEFAULT_PLACEMENT_POLICY,
): PlacementState {
  const probes = buildPlacementProbes(plan);
  const probe =
    probes.find((p) => p.mandatory && p.kind === "vocabulary") ??
    probes.find((p) => p.kind === "vocabulary") ??
    probes[0] ??
    FALLBACK_PROBE;
  return {
    probe,
    answers: [],
    askedIds: [],
    correctIds: [],
    result: walkStaircase(probe.startBand, [], policy),
    done: false,
  };
}

export const currentBand = (state: PlacementState): PlacementBand => {
  const index = state.result.path.at(-1);
  return (
    (index === undefined ? undefined : PLACEMENT_BANDS[index]) ??
    state.probe.startBand
  );
};

/** The next unasked item, nearest to the wanted band. */
export function nextItem(
  state: PlacementState,
  items: readonly PlacementItem[] = PLACEMENT_ITEMS,
): PlacementItem | undefined {
  const band = currentBand(state);
  const wanted = PLACEMENT_BANDS.indexOf(band);
  const unasked = items.filter((item) => !state.askedIds.includes(item.id));
  return unasked
    .slice()
    .sort(
      (a, b) =>
        Math.abs(PLACEMENT_BANDS.indexOf(a.band) - wanted) -
          Math.abs(PLACEMENT_BANDS.indexOf(b.band) - wanted) ||
        a.id.localeCompare(b.id),
    )
    .at(0);
}

export function answerItem(
  state: PlacementState,
  item: PlacementItem,
  correct: boolean,
  policy: PlacementPolicy = DEFAULT_PLACEMENT_POLICY,
): PlacementState {
  const answers = [...state.answers, correct];
  const result = walkStaircase(state.probe.startBand, answers, policy);
  return {
    ...state,
    answers,
    askedIds: [...state.askedIds, item.id],
    correctIds: correct ? [...state.correctIds, item.id] : state.correctIds,
    result,
    done: result.converged || answers.length >= policy.maxProbeAnswers,
  };
}

export interface PlacementOutcome {
  band: PlacementBand;
  converged: boolean;
  creditedIds: string[];
  seedGrade: string;
  store: CardStore;
}

/** Credit the items the learner proved: graded seed states, not mastery. */
export function finishPlacement(
  state: PlacementState,
  model: MemoryModel,
  store: CardStore,
  nowMs: number,
  policy: PlacementPolicy = DEFAULT_PLACEMENT_POLICY,
): PlacementOutcome {
  const cardIds = state.correctIds.map((id) => `place:${id}`);
  const credits = creditPlacedItems(model, policy, cardIds, nowMs);
  const next: Record<string, (typeof credits)[number]["state"]> = {
    ...store,
  };
  for (const credit of credits) {
    next[credit.itemId] = credit.state;
  }
  return {
    band: state.result.band,
    converged: state.result.converged,
    creditedIds: cardIds,
    seedGrade: policy.savingsSeed.grade,
    store: next,
  };
}
