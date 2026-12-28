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
  REWARDS_START,
  settingsShown,
  switchToStore,
  type RewardsStart,
  type StoredSettings,
} from "./settings.js";
import { REWARDS_START_ON_SQL } from "./start-switch.js";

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
  const start = options.rewardsStart ?? REWARDS_START;
  /** What is stored, if anything, and whether starts hold (`starting`:
   * start-switch.ts). */
  const read = async (db: Pick<PoolClient, "query">, account: string) => {
    const row = (
      await db.query<StoredSettings & { starting: boolean }>(
        `SELECT a.starting,s.enabled,s.market_opens,s.market_days,s.practice_answers,s.dials
         FROM (SELECT ${REWARDS_START_ON_SQL} AS starting) a
         LEFT JOIN amp_reward_own_settings s ON s.account_id=$1`,
        [account],
      )
    ).rows[0]!;
    return { row, settings: settingsShown(row, row.starting && start.own) };
  };
  /** The own learner rewards are open to, or a 404. */
  const open = (learnerId: string | null | undefined) => {
    if (!learnerId || !rewardsAvailableForOwn(rewards, learnerId))
      throw new SchoolError(404, "not_found");
    return learnerId;
  };
  /** Every change here takes the account's lock, then the own learner's row,
   * in the order practice does. So the switch and a game saved together wait
   * for each other, and never deadlock. */
  const change = async <T>(
    account: string,
    run: (client: PoolClient) => Promise<T>,
  ) =>
    repository.transaction(account, async (client) => {
      open(
        (await client.query(`${OWN_LEARNER} FOR UPDATE`, [account])).rows[0]
          ?.id,
      );
      return run(client);
    });

  /** Not open, or no own learner: only that, so Settings shows nothing. */
  app.get(OWN, async (request): Promise<RewardClass> => {
    const account = await authenticate(request);
    const learnerId = await ownLearnerOf(pool, account);
    if (!learnerId || !rewardsAvailableForOwn(rewards, learnerId))
      return { available: false };
    return {
      available: true,
      canEdit: true,
      settings: (await read(pool, account)).settings,
      dialDefaults: await dialDefaults(pool, learnerId, []),
      students: [],
    };
  });
  /** One tap turns rewards on or off; the other controls change alone, and
   * leave an unchosen switch unchosen (stored "off" while nothing starts on,
   * as the release before stored it). */
  app.post(OWN, { bodyLimit: 1024 }, async (request) => {
    const account = await authenticate(request);
    return change(account, async (client) => {
      const { row, settings } = await read(client, account);
      const next = applyRewardSettings(settings, request.body);
      await client.query(
        `INSERT INTO amp_reward_own_settings(account_id,enabled,market_opens,market_days,practice_answers,dials)
         VALUES($1,$2,$3,$4,$5,$6)
         ON CONFLICT(account_id) DO UPDATE SET enabled=EXCLUDED.enabled,market_opens=EXCLUDED.market_opens,
           market_days=EXCLUDED.market_days,practice_answers=EXCLUDED.practice_answers,
           dials=EXCLUDED.dials,updated_at=now()`,
        [
          account,
          row.starting ? switchToStore(row, request.body) : next.enabled,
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
    const account = await authenticate(request);
    const learnerId = open(await ownLearnerOf(pool, account));
    const { rows } = await pool.query<{ games: OwnGames }>(
      "SELECT games FROM amp_reward_own_settings WHERE account_id=$1",
      [account],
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
    const account = await authenticate(request);
    return change(account, async (client) => {
      const { id } = shelfGame(request.params);
      const { on } = rewardGameWriteSchema.parse(request.body);
      await client.query(
        `INSERT INTO amp_reward_own_settings AS s(account_id,games)
         VALUES($1,jsonb_build_object($2::text,jsonb_build_object('on',$3::boolean,'since',clock_timestamp())))
         ON CONFLICT(account_id) DO UPDATE SET games=s.games||EXCLUDED.games,updated_at=now()
         WHERE (s.games->$2::text->>'on')::boolean IS DISTINCT FROM $3::boolean`,
        [account, id, on],
      );
      return { id, on };
    });
  });
}
