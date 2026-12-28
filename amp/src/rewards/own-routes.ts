import type { FastifyInstance } from "fastify";
import type { Pool, PoolClient } from "pg";
import type { FamilyRepository } from "../family/repository.js";
import { SchoolError } from "../schools/contracts.js";
import type { Authenticator } from "../server/auth.js";
import {
  rewardsAvailableForOwn,
  type RewardsAvailability,
} from "./availability.js";
import { rewardGameWriteSchema, type RewardClass } from "./class-contracts.js";
import { dialDefaults, shelfFor, shelfGame } from "./class-routes.js";
import {
  OWN_LEARNER,
  ownGameChoices,
  ownLearnerOf,
  type OwnGames,
} from "./own.js";
import { GAME_FILES } from "./shelf.js";
import {
  applyRewardSettings,
  DEFAULT_REWARD_SETTINGS,
  REWARDS_START,
  settingsInForce,
  type RewardSettings,
  type RewardsStart,
  type StoredSettings,
} from "./settings.js";

const OWN = "/api/v1/me/rewards";

/**
 * An account's rewards for its own learner (docs/rewards.md, "Your own
 * rewards"): the controls a class's adults have (class-routes.ts), at an
 * address of the account's own and in the same shapes, with no students and
 * no one to leave off. Only the signed-in account reaches them, and only for
 * the learner it is; a student's session never signs in here.
 */
export function registerOwnRewardRoutes(
  app: FastifyInstance,
  options: {
    pool: Pool;
    repository: Pick<FamilyRepository, "transaction">;
    authenticate: Authenticator;
    rewards?: RewardsAvailability;
    rewardsStart?: RewardsStart;
  },
) {
  const { pool, repository, authenticate, rewards } = options;
  const startsOn = (options.rewardsStart ?? REWARDS_START).own;
  const settingsOf = async (
    db: Pick<PoolClient, "query">,
    learnerId: string,
  ): Promise<RewardSettings> =>
    settingsInForce(
      (
        await db.query<StoredSettings>(
          "SELECT enabled,market_opens,market_days,practice_answers,dials FROM amp_reward_own_settings WHERE learner_id=$1",
          [learnerId],
        )
      ).rows[0],
      startsOn,
    ) ?? { ...DEFAULT_REWARD_SETTINGS };
  /** The own learner rewards are open to, or a 404. */
  const open = (learnerId: string | null | undefined) => {
    if (!learnerId || !rewardsAvailableForOwn(rewards, learnerId))
      throw new SchoolError(404, "not_found");
    return learnerId;
  };

  /** Not open, or no own learner: only that, so Settings shows nothing. */
  app.get(OWN, async (request): Promise<RewardClass> => {
    const learnerId = await ownLearnerOf(pool, await authenticate(request));
    if (!learnerId || !rewardsAvailableForOwn(rewards, learnerId))
      return { available: false };
    return {
      available: true,
      canEdit: true,
      settings: await settingsOf(pool, learnerId),
      dialDefaults: await dialDefaults(pool, learnerId, []),
      students: [],
    };
  });
  /** One tap turns rewards on or off; the other controls change alone. */
  app.post(OWN, { bodyLimit: 1024 }, async (request) => {
    const account = await authenticate(request);
    return repository.transaction(account, async (client) => {
      const learnerId = open(
        (await client.query(`${OWN_LEARNER} FOR UPDATE`, [account])).rows[0]
          ?.id,
      );
      const next = applyRewardSettings(
        await settingsOf(client, learnerId),
        request.body,
      );
      await client.query(
        `INSERT INTO amp_reward_own_settings(learner_id,enabled,market_opens,market_days,practice_answers,dials)
         VALUES($1,$2,$3,$4,$5,$6)
         ON CONFLICT(learner_id) DO UPDATE SET enabled=EXCLUDED.enabled,market_opens=EXCLUDED.market_opens,
           market_days=EXCLUDED.market_days,practice_answers=EXCLUDED.practice_answers,
           dials=EXCLUDED.dials,updated_at=now()`,
        [
          learnerId,
          next.enabled,
          next.marketOpens,
          next.marketDays,
          next.practiceAnswers,
          JSON.stringify(next.dials),
        ],
      );
      return { settings: next };
    });
  });
  /** Every game on the shelf, with what they chose. No shelf: none. */
  app.get(`${OWN}/games`, async (request) => {
    const learnerId = open(
      await ownLearnerOf(pool, await authenticate(request)),
    );
    const { rows } = await pool.query<{ games: OwnGames }>(
      "SELECT games FROM amp_reward_own_settings WHERE learner_id=$1",
      [learnerId],
    );
    return shelfFor(ownGameChoices(learnerId, rows[0]?.games), learnerId);
  });
  /** One game's files, to try it with nothing earned, spent or saved. */
  app.get(`${OWN}/games/:game`, async (request) => {
    open(await ownLearnerOf(pool, await authenticate(request)));
    const game = shelfGame(request.params);
    return { manifest: game.manifest, entry: `${GAME_FILES}/${game.entry}` };
  });
  /** Turns one game on or off. Off, a visit in it goes on to its end, as for
   * a class (store.ts, `shelved`). It says nothing about the switch: a row
   * made here leaves that unchosen. */
  app.post(`${OWN}/games/:game`, { bodyLimit: 256 }, async (request) => {
    const learnerId = open(
      await ownLearnerOf(pool, await authenticate(request)),
    );
    const { id } = shelfGame(request.params);
    const { on } = rewardGameWriteSchema.parse(request.body);
    await pool.query(
      `INSERT INTO amp_reward_own_settings AS s(learner_id,games)
       VALUES($1,jsonb_build_object($2::text,jsonb_build_object('on',$3::boolean,'since',clock_timestamp())))
       ON CONFLICT(learner_id) DO UPDATE SET games=s.games||EXCLUDED.games,updated_at=now()
       WHERE (s.games->$2::text->>'on')::boolean IS DISTINCT FROM $3::boolean`,
      [learnerId, id, on],
    );
    return { id, on };
  });
}
