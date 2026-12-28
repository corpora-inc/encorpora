import type { AuthSession } from "../auth";
import { meOptions, queryClient } from "../lib/query";
import { logAhead } from "../lib/ahead";

/**
 * Settings → Rewards before a Settings screen paints (docs/rewards.md, "The
 * adult's screens"), decided by the class's experience read, which Settings
 * makes anyway: it says `rewards: true` only where rewards are open to the
 * class. There, the section's code and the class's controls load with the
 * page. Anywhere else nothing does: no request, no chunk, and an API that
 * predates rewards (the web tier deployed first) is never asked for them.
 */
export async function rewardsAhead(
  session: AuthSession,
  classId: string,
  /** The class's experience as `preload` gives it: undefined if it failed. */
  experience: Promise<unknown>,
): Promise<void> {
  const read = (await experience) as { rewards?: unknown } | undefined;
  if (read?.rewards !== true) return;
  const { loadRewardClass } = await import("../features/rewards/api");
  await loadRewardClass(session, classId);
}

/**
 * Your own rewards before Settings paints, where the account has a practice
 * of its own: decided by `/me`, which every screen reads anyway and which
 * says `rewards: true` only where they are open to that learner.
 */
export async function ownRewardsAhead(session: AuthSession): Promise<void> {
  const me = await queryClient
    .ensureQueryData(meOptions(session))
    .catch((error: unknown) =>
      logAhead("Your account didn’t load ahead", error),
    );
  const practice = me?.signedIn ? me.adultPractice : undefined;
  if (!practice?.learner || !practice.rewards) return;
  const { loadRewardClass, OWN_REWARDS } =
    await import("../features/rewards/api");
  await loadRewardClass(session, OWN_REWARDS);
}
