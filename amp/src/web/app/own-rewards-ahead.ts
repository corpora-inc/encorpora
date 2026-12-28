import type { AuthSession } from "../auth";
import { logAhead } from "../lib/ahead";
import { meOptions, queryClient, sessionOptions } from "../lib/query";

/**
 * Your own rewards before Settings paints, where the account has a practice
 * of its own: decided by `/me`, which every screen reads anyway and which
 * says `rewards: true` only where they are open to that learner. Beside
 * settings-rewards.ts and not in it: the app's entry carries that one, and a
 * Settings page's loader asks for this.
 */
export async function ownRewardsAhead(known?: AuthSession): Promise<void> {
  const session = known ?? (await queryClient.ensureQueryData(sessionOptions));
  if (!session) return;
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

/** Your own games before your levels paint, on the one visit that says they
 * are on (features/me/OwnGamesNews.tsx); asked nothing after it. */
export async function ownGamesAhead(session: AuthSession): Promise<void> {
  const me = await queryClient
    .ensureQueryData(meOptions(session))
    .catch((error: unknown) =>
      logAhead("Your account didn’t load ahead", error),
    );
  const practice = me?.signedIn ? me.adultPractice : undefined;
  if (!practice?.learner || !practice.rewards) return;
  const { gamesTold } = await import("../features/rewards/told");
  if (gamesTold(session.accountId)) return;
  const { OWN_REWARDS, rewardClassOptions, rewardGamesOptions } =
    await import("../features/rewards/api");
  await Promise.all([
    queryClient.ensureQueryData(rewardClassOptions(session, OWN_REWARDS)),
    queryClient.ensureQueryData(rewardGamesOptions(session, OWN_REWARDS)),
  ]).catch((error: unknown) => logAhead("Your games didn’t load ahead", error));
}
