/**
 * The card store the engines leave to the host: card id to FSRS memory
 * state, JSON-safe, persisted by the host. Mastery lives only here, in
 * direct learner evidence; nothing in this module awards it from a
 * prediction.
 */
import {
  createFsrsModel,
  DEFAULT_POLICY,
  type MemoryModel,
  type MemoryState,
  type ReviewPolicyConfig,
} from "@corpan-beyond/engine-fsrs";
import type { ReviewRating } from "@corpan-beyond/schema";

export type CardStore = Readonly<Record<string, MemoryState>>;

export const makeModel = (
  policy: ReviewPolicyConfig = DEFAULT_POLICY,
): MemoryModel =>
  createFsrsModel({
    desiredRetention: policy.desiredRetention,
    maximumIntervalDays: policy.maximumIntervalDays,
  });

/** Due card ids, most overdue first, id as tiebreak (deterministic). */
export const dueCards = (store: CardStore, nowMs: number): string[] =>
  Object.entries(store)
    .filter(([, state]) => state.view.dueMs <= nowMs)
    .sort(
      (a, b) => a[1].view.dueMs - b[1].view.dueMs || a[0].localeCompare(b[0]),
    )
    .map(([id]) => id);

export const introduceCard = (
  model: MemoryModel,
  store: CardStore,
  id: string,
  nowMs: number,
): CardStore =>
  id in store ? store : { ...store, [id]: model.newState(nowMs) };

export interface ReviewedCard {
  store: CardStore;
  intervalDays: number;
  stateBefore: MemoryState;
}

export function reviewCard(
  model: MemoryModel,
  store: CardStore,
  id: string,
  rating: ReviewRating,
  nowMs: number,
): ReviewedCard {
  const stateBefore = store[id] ?? model.newState(nowMs);
  const outcome = model.review(stateBefore, rating, nowMs);
  return {
    store: { ...store, [id]: outcome.state },
    intervalDays: outcome.intervalDays,
    stateBefore,
  };
}
