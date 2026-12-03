import type { Checkpoint } from "../../../learning/checkpoints";

/**
 * The child's view's one place beside "Show a grown-up", on the first
 * result and at each checkpoint (`at`): for a way to reach the grown-up
 * who isn't in the room. Nothing yet; whatever fills it sits in the
 * actions row after "Show a grown-up", and must collect nothing from the
 * child and show no price.
 */
export function GrownUpSlot(_: { learnerId: string; at?: Checkpoint }) {
  return null;
}
