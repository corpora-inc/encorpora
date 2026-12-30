import type { StandingCurve } from "../../../../schools/standing-contracts";

/** Most of a group's levels are still the starting guess: counts of them
 * would say something nobody has shown. */
export const early = (curve: StandingCurve) =>
  curve.n > 0 && curve.settling > curve.n / 2;

/** Whole students behind, at and ahead of their own grade: each estimate
 * counts where its chances fall, so the counts are expected ones, rounded so
 * none is lost. Of the students whose level is found, where the server says
 * who they are (`known`); an older server's counts are over everyone, the
 * starting guesses too, and `found` is null: never called known. */
export function splitOf(curve: StandingCurve) {
  const { n, behind, within, ahead } = curve.known ?? curve;
  const exact = [behind, within, ahead];
  const whole = exact.map(Math.floor);
  let left = n - whole.reduce((sum, value) => sum + value, 0);
  const order = [0, 1, 2].sort(
    (a, b) => exact[b]! - whole[b]! - (exact[a]! - whole[a]!),
  );
  for (const index of order) {
    if (left <= 0) break;
    whole[index]! += 1;
    left -= 1;
  }
  return {
    behind: whole[0]!,
    within: whole[1]!,
    ahead: whole[2]!,
    found: curve.known ? n : null,
    /** The rest of the group: too early to know. */
    unknown: curve.n - n,
  };
}
