import { queryClient, sessionOptions } from "../../lib/query";
import {
  practicePointsReady,
  preloadPracticePoints,
} from "../practice/RewardsSeam";
import type { PracticeScope } from "../practice/practice-settings";
import { rewardsStateOptions } from "./api";

/**
 * What practice's badge paints first, read before practice's first
 * frame (practice/look-first.ts) for a learner with rewards on: the badge's
 * code and the learner's rewards state. Its own chunk.
 */
export async function rewardsBeforePaint(scope: PracticeScope) {
  // The learner's own session: a hand-over asks for the child while the
  // tab is still the parent's (school/join/api.ts).
  const session = scope.token
    ? { accountId: scope.identity, token: scope.token }
    : await queryClient.ensureQueryData(sessionOptions);
  await Promise.all([
    preloadPracticePoints(),
    session && session.accountId === scope.identity
      ? queryClient.ensureQueryData(
          rewardsStateOptions(session, scope.learnerId),
        )
      : null,
  ]);
}

/** Whether both are here: the badge's code, and this learner's rewards. */
export const rewardsInHand = (scope: PracticeScope) =>
  practicePointsReady() &&
  queryClient.getQueryData(
    rewardsStateOptions(
      { accountId: scope.identity, token: scope.token ?? "" },
      scope.learnerId,
    ).queryKey,
  ) !== undefined;
