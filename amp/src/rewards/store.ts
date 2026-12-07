import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { ApiError } from "../server/repository.js";
import { studentInClassSql } from "../schools/principal.js";
import {
  rewardsAvailableFor,
  type RewardsAvailability,
} from "./availability.js";
import { catalog, catalogItem, games, slots } from "./catalog.js";
import {
  DEFAULT_REWARD_POLICY,
  itemPrice,
  policyActive,
  policySummary,
  rewardPolicies,
  type RewardPolicy,
} from "./policy.js";
import {
  learnerRewardSettings,
  marketGateOf,
  type MarketGate,
  REWARDS_LEFT_OFF_KEY,
  settingsFromRow,
  type LearnerRewardSettings,
  type SettingsRow,
} from "./settings.js";

type Database = Pick<PoolClient, "query">;

/** Rewards in force for one learner: their classes' controls and their
 * policy. Absent when rewards are off for them. */
export type RewardContext = {
  settings: LearnerRewardSettings;
  policy: RewardPolicy;
};
/** An answer as the earn rules read it. */
export type RewardAnswer = {
  /** The attempt's id, for in-app answers; offline answers have none here. */
  attemptId?: string;
  /** When the server recorded the answer (the outcome's `createdAt`), for
   * the pace floor. Absent: the database's clock now. */
  answeredAt?: string;
  problemId: string;
  skillId?: string;
  correct: boolean;
  help?: readonly string[];
  /** Offline answers were timed on the device, so the pace and accuracy
   * floors (which read the server's own record) do not apply. */
  source: "app" | "offline";
};
export type RewardCredit = {
  earned: number;
  balance: number;
  earnedSinceVisit: number;
  entryThreshold: number;
};

const EARN_REASONS = {
  correct: "correct",
  correctAfterMiss: "correct-after-miss",
  lessonThenCorrect: "lesson-then-correct",
  sessionFinished: "session-finished",
  activeDays: "active-days",
} as const;

/** The policy for a learner: their own latest assignment, else the latest
 * of their classes', else the default. */
export async function learnerPolicy(
  db: Database,
  learnerId: string,
  classIds: readonly string[],
): Promise<RewardPolicy> {
  const row = (
    await db.query(
      `SELECT policy_version FROM amp_reward_policy_assignments
       WHERE learner_id=$1 OR class_id=ANY($2::uuid[])
       ORDER BY (learner_id IS NOT NULL) DESC,assigned_at DESC,id DESC LIMIT 1`,
      [learnerId, classIds],
    )
  ).rows[0] as { policy_version: string } | undefined;
  if (!row) return DEFAULT_REWARD_POLICY;
  const policy = rewardPolicies.get(row.policy_version);
  if (!policy)
    throw new Error(`Unknown reward policy assigned: ${row.policy_version}`);
  return policy;
}

/** Assigns a policy to a learner or a class. Every assignment is kept with
 * its time; the latest is in force. */
export async function assignRewardPolicy(
  db: Database,
  scope: { learnerId: string } | { classId: string },
  version: string,
): Promise<{ id: string; assignedAt: Date }> {
  if (!rewardPolicies.has(version))
    throw new ApiError(400, `Unknown reward policy: ${version}`);
  const row = (
    await db.query(
      `INSERT INTO amp_reward_policy_assignments(id,learner_id,class_id,policy_version)
       VALUES($1,$2,$3,$4) RETURNING id,assigned_at`,
      [
        randomUUID(),
        "learnerId" in scope ? scope.learnerId : null,
        "classId" in scope ? scope.classId : null,
        version,
      ],
    )
  ).rows[0];
  return { id: row.id, assignedAt: row.assigned_at };
}

/**
 * One learner's points, market visits and game time. Every method runs
 * inside a transaction that holds the learner's row lock
 * (`PostgresRepository.transaction`, `OfflineRepository`), so two requests
 * for one learner never interleave: a balance read and the spend that
 * follows it are one step.
 */
export class RewardStore {
  private loaded?: Promise<RewardContext | null>;
  /** Known off for this learner: later answers skip the step whole. */
  private off = false;
  constructor(
    private readonly db: Database,
    readonly learnerId: string,
    /** Where rewards are offered at all (`AMP_REWARDS`): unset, nowhere, and
     * no method reads the database to say so. */
    private readonly availability: RewardsAvailability | undefined,
  ) {}

  /** Null when rewards are off for this learner (`learnerRewardSettings`):
   * no class open to rewards turned them on, one turned them off or left
   * them off, or they have no class. Read once per store. */
  context(): Promise<RewardContext | null> {
    if (!this.availability) return Promise.resolve(null);
    this.loaded ??= this.load(this.availability);
    return this.loaded;
  }
  private async load(
    availability: RewardsAvailability,
  ): Promise<RewardContext | null> {
    const rows = (
      await this.db.query(
        `SELECT c.id AS class_id,c.org_id,o.path::text[] AS path,
           s.enabled,s.market_opens,s.market_days,s.practice_answers,s.daily_play_minutes,
           COALESCE(ss."values"->$2::text ? p.id::text,false) AS left_off
         FROM amp_people p JOIN amp_enrollments e ON e.person_id=p.id
         JOIN amp_classes c ON c.id=e.class_id AND c.archived_at IS NULL
         JOIN amp_orgs o ON o.id=c.org_id
         LEFT JOIN amp_reward_class_settings s ON s.class_id=c.id
         LEFT JOIN amp_scope_settings ss ON ss.scope_kind='class' AND ss.scope_id=c.id
         WHERE p.learner_id=$1 AND ${studentInClassSql("e", "p", "c", "o")}`,
        [this.learnerId, REWARDS_LEFT_OFF_KEY],
      )
    ).rows as (Partial<SettingsRow> & {
      class_id: string;
      org_id: string;
      path: string[];
      left_off: boolean;
    })[];
    const settings = learnerRewardSettings(
      rows.map((row) => ({
        settings:
          row.enabled == null ? null : settingsFromRow(row as SettingsRow),
        available: rewardsAvailableFor(availability, {
          classId: row.class_id,
          orgId: row.org_id,
          path: row.path,
        }),
        leftOff: row.left_off,
      })),
    );
    if (!settings) {
      this.off = true;
      return null;
    }
    const policy = await learnerPolicy(
      this.db,
      this.learnerId,
      rows.map((row) => row.class_id),
    );
    if (!policyActive(policy)) this.off = true;
    return { settings, policy };
  }

  /** Whether rewards are on for this learner: what practice reads to show
   * the points and the market's way in (`practiceState`). Offered nowhere:
   * false, with no query. */
  async on(): Promise<boolean> {
    const context = await this.context();
    return !!context && policyActive(context.policy);
  }

  async balance(): Promise<number> {
    return Number(
      (
        await this.db.query(
          "SELECT COALESCE(sum(amount),0)::int AS balance FROM amp_reward_ledger WHERE learner_id=$1",
          [this.learnerId],
        )
      ).rows[0].balance,
    );
  }
  /** Points earned since the last visit began (all of them before the
   * first): what opens the market. Spending never lowers it. */
  async earnedSinceVisit(): Promise<number> {
    return Number(
      (
        await this.db.query(
          `SELECT COALESCE(sum(amount),0)::int AS earned FROM amp_reward_ledger
           WHERE learner_id=$1 AND amount>0 AND created_at>=COALESCE(
             (SELECT max(started_at) FROM amp_market_visits WHERE learner_id=$1),'-infinity')`,
          [this.learnerId],
        )
      ).rows[0].earned,
    );
  }

  /**
   * Credits an answer under the learner's policy, in the caller's
   * transaction. Rewards offered nowhere (`AMP_REWARDS` unset): no database
   * work at all. Off for this learner: their controls are read once per
   * store and nothing is written. A failure here is logged and undone to a
   * savepoint, so a reward fault never costs a child their answer.
   */
  async creditAnswer(answer: RewardAnswer): Promise<RewardCredit | null> {
    if (!this.availability || this.off) return null;
    await this.db.query("SAVEPOINT amp_reward_credit");
    try {
      const credit = await this.credit(answer);
      await this.db.query("RELEASE SAVEPOINT amp_reward_credit");
      return credit;
    } catch (error) {
      await this.db.query("ROLLBACK TO SAVEPOINT amp_reward_credit");
      console.error("[rewards] answer not credited", {
        learnerId: this.learnerId,
        problemId: answer.problemId,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }
  private async credit(answer: RewardAnswer): Promise<RewardCredit | null> {
    const context = await this.context();
    if (!context || !policyActive(context.policy)) return null;
    const { policy } = context;
    const { earn } = policy;
    let earned = 0;
    // Offline problems have their own ids; keep them apart from the app's.
    const source =
      answer.source === "offline"
        ? `offline:${answer.problemId}`
        : answer.problemId;
    if (answer.correct) {
      const rate =
        answer.source === "app" && answer.attemptId
          ? await this.integrityRate(policy, {
              ...answer,
              attemptId: answer.attemptId,
            })
          : 1;
      const pay = (points: number) => Math.floor(points * rate);
      earned += await this.pay(
        EARN_REASONS.correct,
        source,
        pay(earn.correct),
        policy,
      );
      if (
        earn.correctAfterMiss > 0 &&
        answer.skillId &&
        (await this.previousMissed(answer.skillId, answer.attemptId))
      )
        earned += await this.pay(
          EARN_REASONS.correctAfterMiss,
          source,
          pay(earn.correctAfterMiss),
          policy,
        );
      if (
        earn.lessonThenCorrect > 0 &&
        answer.help?.some((kind) => kind === "lesson" || kind === "video")
      )
        earned += await this.pay(
          EARN_REASONS.lessonThenCorrect,
          source,
          pay(earn.lessonThenCorrect),
          policy,
        );
    }
    if (earn.sessionFinished.points > 0) {
      const today = await this.today();
      if (today.answers >= earn.sessionFinished.answers)
        earned += await this.pay(
          EARN_REASONS.sessionFinished,
          today.day,
          earn.sessionFinished.points,
          policy,
        );
    }
    if (earn.activeDays.points > 0) {
      const week = (
        await this.db.query(
          `SELECT to_char(date_trunc('week',now() AT TIME ZONE amp_learner_zone($1)),'YYYY-MM-DD') AS week,
             count(DISTINCT (created_at AT TIME ZONE amp_learner_zone($1))::date)::int AS days
           FROM amp_attempts WHERE learner_id=$1
             AND created_at AT TIME ZONE amp_learner_zone($1)>=date_trunc('week',now() AT TIME ZONE amp_learner_zone($1))`,
          [this.learnerId],
        )
      ).rows[0] as { week: string; days: number };
      if (week.days >= earn.activeDays.days)
        earned += await this.pay(
          EARN_REASONS.activeDays,
          week.week,
          earn.activeDays.points,
          policy,
        );
    }
    return {
      earned,
      balance: await this.balance(),
      earnedSinceVisit: await this.earnedSinceVisit(),
      entryThreshold: policy.market.entryThreshold,
    };
  }
  /** One ledger row, once per (reason, source). Returns what it paid. */
  private async pay(
    reason: string,
    sourceId: string,
    amount: number,
    policy: RewardPolicy,
  ): Promise<number> {
    if (amount <= 0) return 0;
    const inserted = await this.db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
       VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(learner_id,reason,source_id) DO NOTHING`,
      [randomUUID(), this.learnerId, amount, reason, sourceId, policy.version],
    );
    return inserted.rowCount ? amount : 0;
  }
  /** The product of the floors that trip for this answer (1: none). */
  private async integrityRate(
    policy: RewardPolicy,
    answer: RewardAnswer & { attemptId: string },
  ): Promise<number> {
    const { attemptId, problemId } = answer;
    const { pace, accuracy } = policy.integrity;
    let rate = 1;
    if (pace.seconds > 0 && pace.multiplier < 1) {
      // From serving (or the last answer, if later) to this answer.
      const seconds = (
        await this.db.query(
          `SELECT EXTRACT(EPOCH FROM COALESCE($4::timestamptz,clock_timestamp())-GREATEST(
             (SELECT created_at FROM amp_instances WHERE id=$2 AND learner_id=$1),
             (SELECT max(created_at) FROM amp_attempts WHERE learner_id=$1 AND id<>$3)))::float8 AS seconds`,
          [this.learnerId, problemId, attemptId, answer.answeredAt ?? null],
        )
      ).rows[0].seconds as number | null;
      if (seconds !== null && seconds < pace.seconds) rate *= pace.multiplier;
    }
    if (accuracy.minCorrectShare > 0 && accuracy.multiplier < 1) {
      const recent = (
        await this.db.query(
          `SELECT (outcome->>'correct')::boolean AS correct FROM amp_attempts
           WHERE learner_id=$1 AND id<>$2 ORDER BY created_at DESC,id DESC LIMIT $3`,
          [this.learnerId, attemptId, accuracy.window],
        )
      ).rows as { correct: boolean }[];
      if (
        recent.length >= accuracy.window &&
        recent.filter((row) => row.correct).length / recent.length <
          accuracy.minCorrectShare
      )
        rate *= accuracy.multiplier;
    }
    return rate;
  }
  private async previousMissed(skillId: string, attemptId?: string) {
    const row = (
      await this.db.query(
        `SELECT (outcome->>'correct')::boolean AS correct FROM amp_attempts
         WHERE learner_id=$1 AND outcome->>'skillId'=$2 AND id<>COALESCE($3,'')
         ORDER BY created_at DESC,id DESC LIMIT 1`,
        [this.learnerId, skillId, attemptId ?? null],
      )
    ).rows[0] as { correct: boolean } | undefined;
    return row?.correct === false;
  }
  /** The learner's own day: its date, weekday and answers so far. */
  private async today() {
    return (
      await this.db.query(
        `SELECT to_char(d,'YYYY-MM-DD') AS day,EXTRACT(DOW FROM d)::int AS weekday,
           (SELECT count(*)::int FROM amp_attempts WHERE learner_id=$1
              AND (created_at AT TIME ZONE amp_learner_zone($1))::date=d) AS answers
         FROM (SELECT (now() AT TIME ZONE amp_learner_zone($1))::date AS d) today`,
        [this.learnerId],
      )
    ).rows[0] as { day: string; weekday: number; answers: number };
  }

  /** Rewards in force, or a refusal the client can act on. */
  private async required(): Promise<RewardContext> {
    const context = await this.context();
    if (!context || !policyActive(context.policy))
      throw new ApiError(409, "rewards-off");
    return context;
  }
  private async marketContext(): Promise<RewardContext> {
    const context = await this.required();
    if (!context.policy.market.enabled) throw new ApiError(409, "market-off");
    return context;
  }

  /** The open visit, closing it first if its clock ran out. */
  private async openVisit() {
    await this.db.query(
      `UPDATE amp_game_sessions SET ended_at=ends_at
       WHERE learner_id=$1 AND ended_at IS NULL AND ends_at<=clock_timestamp()`,
      [this.learnerId],
    );
    await this.db.query(
      `UPDATE amp_market_visits SET ended_at=ends_at
       WHERE learner_id=$1 AND ended_at IS NULL AND ends_at<=clock_timestamp()`,
      [this.learnerId],
    );
    return (
      await this.db.query(
        `SELECT id,started_at,ends_at,
           GREATEST(0,ceil(EXTRACT(EPOCH FROM ends_at-clock_timestamp())))::int AS remaining
         FROM amp_market_visits WHERE learner_id=$1 AND ended_at IS NULL`,
        [this.learnerId],
      )
    ).rows[0] as
      | { id: string; started_at: Date; ends_at: Date; remaining: number }
      | undefined;
  }
  private async openGame() {
    return (
      await this.db.query(
        `SELECT id,game_id,minutes,started_at,ends_at,
           GREATEST(0,ceil(EXTRACT(EPOCH FROM ends_at-clock_timestamp())))::int AS remaining
         FROM amp_game_sessions WHERE learner_id=$1 AND ended_at IS NULL`,
        [this.learnerId],
      )
    ).rows[0] as
      | {
          id: string;
          game_id: string;
          minutes: number;
          started_at: Date;
          ends_at: Date;
          remaining: number;
        }
      | undefined;
  }
  private async minutesPlayedToday(): Promise<number> {
    return Number(
      (
        await this.db.query(
          `SELECT COALESCE(sum(minutes),0)::int AS minutes FROM amp_game_sessions
           WHERE learner_id=$1 AND day=(now() AT TIME ZONE amp_learner_zone($1))::date`,
          [this.learnerId],
        )
      ).rows[0].minutes,
    );
  }
  private playCap(context: RewardContext) {
    const cap = context.settings.dailyPlayMinutes;
    return cap === null
      ? context.policy.games.dailyCapMinutes
      : Math.min(cap, context.policy.games.dailyCapMinutes);
  }
  /** Whether a visit could start now, and if not, why. */
  private async marketGate(
    context: RewardContext,
    earnedSinceVisit: number,
  ): Promise<MarketGate> {
    if (!context.policy.market.enabled)
      return { open: false, reason: "market-off" };
    return marketGateOf({
      marketEnabled: true,
      entryThreshold: context.policy.market.entryThreshold,
      settings: context.settings,
      today: await this.today(),
      earnedSinceVisit,
    });
  }

  /** Everything a learner's screen shows. Off: `{ enabled: false }`. */
  async state() {
    const context = await this.context();
    if (!context || !policyActive(context.policy))
      return { enabled: false as const };
    const visit = await this.openVisit();
    const game = visit ? await this.openGame() : undefined;
    const earnedSinceVisit = await this.earnedSinceVisit();
    const gate: MarketGate = visit
      ? { open: true, reason: null }
      : await this.marketGate(context, earnedSinceVisit);
    return {
      enabled: true as const,
      policy: policySummary(context.policy),
      balance: await this.balance(),
      earnedSinceVisit,
      entryThreshold: context.policy.market.entryThreshold,
      market: gate,
      visit: visit ? visitView(visit) : null,
      game: game ? gameView(game) : null,
      play: {
        minutesToday: await this.minutesPlayedToday(),
        capMinutes: this.playCap(context),
      },
      inventory: await this.inventory(),
      equipped: await this.equipped(),
    };
  }
  /** The items and their prices under this learner's policy. */
  async catalog() {
    const { policy } = await this.marketContext();
    return {
      items: catalog.map((item) => ({
        ...item,
        price: itemPrice(item, policy),
        starter: item.basePrice === 0,
      })),
      games: games.map((id) => ({
        id,
        pointsPerMinute: policy.games.pointsPerMinute,
      })),
    };
  }
  async inventory(): Promise<string[]> {
    return (
      await this.db.query(
        "SELECT item_id FROM amp_reward_inventory WHERE learner_id=$1 ORDER BY acquired_at,item_id",
        [this.learnerId],
      )
    ).rows.map((row) => row.item_id as string);
  }
  async equipped(): Promise<Record<string, string>> {
    return Object.fromEntries(
      (
        await this.db.query(
          "SELECT slot,item_id FROM amp_reward_equipped WHERE learner_id=$1 ORDER BY slot",
          [this.learnerId],
        )
      ).rows.map((row) => [row.slot, row.item_id]),
    );
  }

  /** The visit and any game in it, with seconds left by the server's clock. */
  async visitState() {
    await this.required();
    const visit = await this.openVisit();
    const game = visit ? await this.openGame() : undefined;
    return {
      visit: visit ? visitView(visit) : null,
      game: game ? gameView(game) : null,
    };
  }
  /** Opens the market for one visit, or returns the visit already open. */
  async startVisit() {
    const context = await this.marketContext();
    const open = await this.openVisit();
    if (open) return { visit: visitView(open) };
    const gate = await this.marketGate(context, await this.earnedSinceVisit());
    if (!gate.open) throw new ApiError(409, gate.reason!);
    const visit = (
      await this.db.query(
        `INSERT INTO amp_market_visits(id,learner_id,policy_version,started_at,ends_at)
         VALUES($1,$2,$3,clock_timestamp(),clock_timestamp()+make_interval(mins=>$4))
         RETURNING id,started_at,ends_at,($4*60)::int AS remaining`,
        [
          randomUUID(),
          this.learnerId,
          context.policy.version,
          context.policy.market.visitMinutes,
        ],
      )
    ).rows[0];
    return { visit: visitView(visit) };
  }
  /** Ends the visit and any game in it now. */
  async endVisit() {
    await this.required();
    await this.db.query(
      "UPDATE amp_game_sessions SET ended_at=LEAST(clock_timestamp(),ends_at) WHERE learner_id=$1 AND ended_at IS NULL",
      [this.learnerId],
    );
    await this.db.query(
      "UPDATE amp_market_visits SET ended_at=LEAST(clock_timestamp(),ends_at) WHERE learner_id=$1 AND ended_at IS NULL",
      [this.learnerId],
    );
    return { visit: null, game: null };
  }
  private async visitNeeded() {
    const visit = await this.openVisit();
    if (!visit) throw new ApiError(409, "visit-needed");
    return visit;
  }

  /** Buys an item: price and balance checked here, ledger and inventory
   * written together. A retry with the same request id returns the same
   * purchase. */
  async purchase(requestId: string, itemId: string) {
    const prior = await this.spent("purchase", requestId);
    if (prior) {
      const owned = (
        await this.db.query(
          "SELECT item_id FROM amp_reward_inventory WHERE purchase_id=$1",
          [prior.id],
        )
      ).rows[0];
      if (owned?.item_id !== itemId) throw new ApiError(409, "request-reused");
      return {
        itemId,
        price: -prior.amount,
        balance: await this.balance(),
      };
    }
    const { policy } = await this.marketContext();
    const item = catalogItem(itemId);
    if (!item) throw new ApiError(404, "item-not-found");
    await this.visitNeeded();
    if (item.basePrice === 0 || (await this.owns(itemId)))
      throw new ApiError(409, "already-owned");
    const price = itemPrice(item, policy);
    if ((await this.balance()) < price)
      throw new ApiError(409, "not-enough-points");
    const ledgerId = await this.spend("purchase", requestId, price, policy);
    await this.db.query(
      "INSERT INTO amp_reward_inventory(learner_id,item_id,purchase_id) VALUES($1,$2,$3)",
      [this.learnerId, itemId, ledgerId],
    );
    return { itemId, price, balance: await this.balance() };
  }
  private async owns(itemId: string) {
    return !!(
      await this.db.query(
        "SELECT 1 FROM amp_reward_inventory WHERE learner_id=$1 AND item_id=$2",
        [this.learnerId, itemId],
      )
    ).rowCount;
  }
  private async spent(reason: "purchase" | "game-time", requestId: string) {
    return (
      await this.db.query(
        "SELECT id,amount FROM amp_reward_ledger WHERE learner_id=$1 AND reason=$2 AND source_id=$3",
        [this.learnerId, reason, requestId],
      )
    ).rows[0] as { id: string; amount: number } | undefined;
  }
  private async spend(
    reason: "purchase" | "game-time",
    requestId: string,
    cost: number,
    policy: RewardPolicy,
  ): Promise<string> {
    const id = randomUUID();
    await this.db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [id, this.learnerId, -cost, reason, requestId, policy.version],
    );
    return id;
  }

  /** Puts an owned (or starter) item on, or takes a slot's item off. */
  async equip(slot: string, itemId: string | null) {
    await this.marketContext();
    if (!(slots as readonly string[]).includes(slot))
      throw new ApiError(404, "slot-not-found");
    await this.visitNeeded();
    if (itemId === null)
      await this.db.query(
        "DELETE FROM amp_reward_equipped WHERE learner_id=$1 AND slot=$2",
        [this.learnerId, slot],
      );
    else {
      const item = catalogItem(itemId);
      if (!item || item.slot !== slot)
        throw new ApiError(404, "item-not-found");
      if (item.basePrice > 0 && !(await this.owns(itemId)))
        throw new ApiError(409, "not-owned");
      await this.db.query(
        `INSERT INTO amp_reward_equipped(learner_id,slot,item_id) VALUES($1,$2,$3)
         ON CONFLICT(learner_id,slot) DO UPDATE SET item_id=EXCLUDED.item_id,updated_at=clock_timestamp()`,
        [this.learnerId, slot, itemId],
      );
    }
    return { equipped: await this.equipped() };
  }

  /** Buys `minutes` of a game inside the open visit: no longer than the
   * visit has left, within the day's cap, paid now. A retry with the same
   * request id returns the same session. */
  async startGame(requestId: string, gameId: string, minutes: number) {
    const prior = await this.spent("game-time", requestId);
    if (prior) {
      const session = (
        await this.db.query(
          `SELECT id,game_id,minutes,started_at,ends_at,
             GREATEST(0,ceil(EXTRACT(EPOCH FROM COALESCE(ended_at,ends_at)-clock_timestamp())))::int AS remaining
           FROM amp_game_sessions WHERE purchase_id=$1`,
          [prior.id],
        )
      ).rows[0];
      if (session?.game_id !== gameId || session.minutes !== minutes)
        throw new ApiError(409, "request-reused");
      return { game: gameView(session), balance: await this.balance() };
    }
    const context = await this.marketContext();
    if (!games.includes(gameId)) throw new ApiError(404, "game-not-found");
    const visit = await this.visitNeeded();
    if (await this.openGame()) throw new ApiError(409, "game-running");
    if (minutes * 60 > visit.remaining)
      throw new ApiError(409, "visit-too-short");
    if ((await this.minutesPlayedToday()) + minutes > this.playCap(context))
      throw new ApiError(409, "daily-cap");
    const cost = minutes * context.policy.games.pointsPerMinute;
    if ((await this.balance()) < cost)
      throw new ApiError(409, "not-enough-points");
    const ledgerId = await this.spend(
      "game-time",
      requestId,
      cost,
      context.policy,
    );
    const session = (
      await this.db.query(
        `INSERT INTO amp_game_sessions(id,learner_id,visit_id,purchase_id,game_id,minutes,day,started_at,ends_at)
         VALUES($1,$2,$3,$4,$5,$6,(now() AT TIME ZONE amp_learner_zone($2))::date,clock_timestamp(),clock_timestamp()+make_interval(mins=>$6))
         RETURNING id,game_id,minutes,started_at,ends_at,($6*60)::int AS remaining`,
        [randomUUID(), this.learnerId, visit.id, ledgerId, gameId, minutes],
      )
    ).rows[0];
    return { game: gameView(session), balance: await this.balance() };
  }
  /** Ends the running game now. Minutes bought stay spent. */
  async endGame() {
    await this.required();
    await this.db.query(
      "UPDATE amp_game_sessions SET ended_at=LEAST(clock_timestamp(),ends_at) WHERE learner_id=$1 AND ended_at IS NULL",
      [this.learnerId],
    );
    return { game: null };
  }
}

function visitView(visit: {
  id: string;
  started_at: Date;
  ends_at: Date;
  remaining: number;
}) {
  return {
    id: visit.id,
    startedAt: visit.started_at.toISOString(),
    endsAt: visit.ends_at.toISOString(),
    remainingSeconds: visit.remaining,
  };
}
function gameView(game: {
  id: string;
  game_id: string;
  minutes: number;
  started_at: Date;
  ends_at: Date;
  remaining: number;
}) {
  return {
    id: game.id,
    gameId: game.game_id,
    minutes: game.minutes,
    startedAt: game.started_at.toISOString(),
    endsAt: game.ends_at.toISOString(),
    remainingSeconds: game.remaining,
  };
}
