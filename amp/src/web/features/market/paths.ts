import { practicePath } from "../spaces/identity";
import { returnTarget } from "../../lib/return-to";

/**
 * The market's addresses (docs/rewards.md, "The market"): the hub
 * (`/learners/<learner>/market`), with the studio and the arcade one tap
 * from it, and where practice was before the market opened. Kept free of
 * the catalog, so practice's badge carries none of it.
 */
export const marketPath = (learnerId: string) =>
  `/learners/${encodeURIComponent(learnerId)}/market`;

/** The arcade (`/learners/<learner>/arcade`) and a game under it
 * (`…/arcade/<game>`): each screen has its own address. */
export const arcadePath = (learnerId: string) =>
  `/learners/${encodeURIComponent(learnerId)}/arcade`;
export const gamePath = (learnerId: string, gameId: string) =>
  `${arcadePath(learnerId)}/${encodeURIComponent(gameId)}`;

/** History state each screen of the market hands the next: where practice
 * was, so "Save my time" and time's up return there with the learner's
 * place. Kept in the history entry, so a refresh keeps it. */
export const PRACTICE_FROM = "ampArcadePractice";

/**
 * Where "Save my time" goes: the practice screen the market was opened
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
