import type { AuthSession } from "../auth";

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
