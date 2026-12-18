import { queryClient, sessionOptions } from "../../lib/query";
import { preloadPracticePoints } from "../practice/RewardsSeam";
import type { PracticeScope } from "../practice/practice-settings";
import { rewardsStateOptions } from "../games/api";

/**
 * What practice's points badge paints first, read before practice's first
 * frame (practice/look-first.ts) for a learner with rewards on: the badge's
 * code and the learner's rewards state. Its own chunk.
 */
export async function rewardsBeforePaint(scope: PracticeScope) {
  const session = await queryClient.ensureQueryData(sessionOptions);
  await Promise.all([
    preloadPracticePoints(),
    session && session.accountId === scope.identity
      ? queryClient.ensureQueryData(
          rewardsStateOptions(session, scope.learnerId),
        )
      : null,
  ]);
}
