/**
 * Savings credit: items the learner proves at placement enter the E1
 * scheduler as relearned material — one simulated review at the policy's
 * seed rating — never as new cards. "A placement that relearns rather
 * than retests" [MT§6].
 */
import type { MemoryModel, MemoryState } from "@corpan-beyond/engine-fsrs";
import type { PlacementPolicy } from "./policy.js";

export interface SavingsCredit {
  itemId: string;
  state: MemoryState;
  intervalDays: number;
}

/** Seed one proven item. */
export function seedKnownState(
  model: MemoryModel,
  policy: PlacementPolicy,
  nowMs: number,
): { state: MemoryState; intervalDays: number } {
  const fresh = model.newState(nowMs);
  const reviewed = model.review(fresh, policy.savingsSeed.value.seedRating, nowMs);
  return { state: reviewed.state, intervalDays: reviewed.intervalDays };
}

/** Seed every item the placement proved, deterministically. */
export function creditPlacedItems(
  model: MemoryModel,
  policy: PlacementPolicy,
  itemIds: readonly string[],
  nowMs: number,
): SavingsCredit[] {
  return itemIds.map((itemId) => {
    const seeded = seedKnownState(model, policy, nowMs);
    return { itemId, state: seeded.state, intervalDays: seeded.intervalDays };
  });
}
