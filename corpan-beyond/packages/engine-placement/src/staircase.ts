/**
 * Deterministic staircase: step up on correct, down on incorrect, clamped
 * to the band ladder; converged once enough answers exist and the walk is
 * oscillating around a boundary rather than still travelling.
 */
import { PLACEMENT_BANDS, type PlacementBand, type PlacementPolicy } from "./policy.js";

export interface StaircaseResult {
  band: PlacementBand;
  converged: boolean;
  /** Band index visited after each answer, for the decision trace. */
  path: number[];
}

export function walkStaircase(
  startBand: PlacementBand,
  answers: readonly boolean[],
  policy: PlacementPolicy,
): StaircaseResult {
  let index = PLACEMENT_BANDS.indexOf(startBand);
  const path: number[] = [];
  const steps: number[] = [];
  for (const correct of answers.slice(0, policy.maxProbeAnswers)) {
    const step = correct ? 1 : -1;
    index = Math.min(PLACEMENT_BANDS.length - 1, Math.max(0, index + step));
    steps.push(step);
    path.push(index);
  }
  // Converged: enough answers, and the last two steps reversed direction
  // (the walk is bouncing on a boundary, not still travelling).
  const n = steps.length;
  const converged =
    n >= policy.minProbeAnswers && n >= 2 && steps[n - 1] !== steps[n - 2];
  // Place at the lower edge of the oscillation: the band the learner holds.
  const band = converged
    ? PLACEMENT_BANDS[Math.min(path[n - 1]!, path[n - 2]!)]!
    : PLACEMENT_BANDS[index]!;
  return { band, converged, path };
}
