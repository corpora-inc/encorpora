import { practicePath } from "../spaces/identity";
import { returnTarget } from "../../lib/return-to";

/**
 * A market visit's addresses (docs/rewards.md, "A visit"): the hub
 * (`/learners/<learner>/market`), with the studio and the arcade one tap
 * from it, and where practice was before the visit began. Kept free of the
 * games and the catalog, so practice's points badge carries none of them.
 */
export const marketPath = (learnerId: string) =>
  `/learners/${encodeURIComponent(learnerId)}/market`;

/** History state each screen of a visit hands the next: where practice
 * was, so "Back to practice" and time's up return there with the learner's
 * place. Kept in the history entry, so a refresh keeps it. */
export const PRACTICE_FROM = "ampArcadePractice";

/**
 * Where "Back to practice" goes: the practice screen the visit was opened
 * from (its focus included), when that was this learner's practice;
 * otherwise their mixed practice.
 */
export function practiceReturn(opener: unknown, learnerId: string): string {
  const from = returnTarget(opener);
  const own = `/practice/${encodeURIComponent(learnerId)}`;
  return from && (from === own || from.startsWith(`${own}/`))
    ? from
    : practicePath(learnerId);
}

/** The practice return a history entry carries (`PRACTICE_FROM`). */
export function carriedPractice(state: unknown): string | undefined {
  const value =
    state && typeof state === "object"
      ? (state as Record<string, unknown>)[PRACTICE_FROM]
      : undefined;
  return returnTarget(value);
}
