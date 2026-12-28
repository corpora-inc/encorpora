import type { PoolClient } from "pg";
import type { GameChoice } from "./games.js";

type Database = Pick<PoolClient, "query">;

/*
 * Rewards for an account learning for itself (docs/rewards.md, "Your own
 * rewards"). A family's and a school's controls are a class's. The adult's own
 * learner (docs/families.md) is in no class, so its controls are the
 * account's one row of `amp_reward_own_settings`, read by the same
 * `RewardStore` as one more vote. The row is the account's: it stays when the
 * learner's data is deleted and practice begins again, and goes with the
 * account.
 */

/** SQL: the account's own learner, never a child or a practice profile. */
export const OWN_LEARNER =
  "SELECT id FROM amp_learners WHERE account_id=$1 AND adult AND NOT simulation AND deleted_at IS NULL";

/** The account's own learner's id; null for one that has none. */
export async function ownLearnerOf(
  db: Database,
  accountId: string,
): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(OWN_LEARNER, [accountId]);
  return rows[0]?.id ?? null;
}

/** What the row keeps about each game: on or off, and since when. */
export type OwnGames = Record<string, { on: boolean; since: string }>;

/** An own learner's choices of games, in the shape a class's have, under the
 * learner's own id (games.ts, `gameAllowedFor`). */
export const ownGameChoices = (
  learnerId: string,
  games: OwnGames | null | undefined,
): GameChoice[] =>
  Object.entries(games ?? {}).map(([gameId, { on, since }]) => ({
    classId: learnerId,
    personId: null,
    gameId,
    allowed: on,
    since: Date.parse(since),
  }));
