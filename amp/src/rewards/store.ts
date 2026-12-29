import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { ApiError } from "../server/repository.js";
import { studentInClassSql } from "../schools/principal.js";
import { practiceSurfaceSql } from "../learning/practice-time.js";
import {
  rewardsAvailableFor,
  rewardsAvailableForOwn,
  type RewardsAvailability,
} from "./availability.js";
import { catalogItem, slots } from "./catalog.js";
import { GAME_FILES } from "./shelf.js";
import { jsonBytes, SAVE_MAX_BYTES } from "../arcade-kit/contract.ts";
import type { Json } from "../arcade-kit/contract.ts";
import {
  gameAllowedFor,
  gameRate,
  meteredGame,
  meteredGames,
  type GameChoice,
  type MeteredGame,
} from "./games.js";
import {
  charge,
  chargedSeconds,
  endOf,
  holdEndsAt,
  isActivity,
  isGame,
  rateOf,
  standingOf,
  type DayUse,
  type MeterSession,
  type Standing,
} from "./meter.js";
import { ownGameChoices, type OwnGames } from "./own.js";
import {
  DEFAULT_REWARD_POLICY,
  itemPrice,
  pricedCatalog,
  rewardPolicies,
  valuesActive,
  type RewardPolicy,
} from "./policy.js";
import {
  learnerRewardSettings,
  marketGateOf,
  marketScheduleOpen,
  REWARDS_BROUGHT_IN_KEY,
  REWARDS_LEFT_OFF_KEY,
  REWARDS_START,
  settingsInForce,
  type LearnerRewardSettings,
  type MarketGate,
  type RewardsStart,
  type StoredSettings,
} from "./settings.js";
import {
  DEFAULT_VALUES,
  MS_PER_SECOND,
  resolveRewardValues,
  SECONDS_PER_MINUTE,
  termIds,
  type RewardValues,
} from "./variables.js";

import { classSwitchSql } from "./school-switch.js";
import { REWARDS_START_ON_SQL } from "./start-switch.js";

type Database = Pick<PoolClient, "query">;

/** Rewards in force for one learner: their classes' controls (an own
 * learner's are their own), their policy and the values those give. Absent
 * when rewards are off for them. */
export type RewardContext = {
  settings: LearnerRewardSettings;
  /** The classes those controls are from: the ones whose choice of games
   * holds (rewards/games.ts, `gameAllowedFor`). */
  classIds: string[];
  /** Where the learner's own switch counts (own.ts): what they chose about
   * games, under their own id. Null for everyone else. */
  ownGames: GameChoice[] | null;
  policy: RewardPolicy;
  values: RewardValues;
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
  /** The game it was answered over (docs/rewards.md, "A problem inside a
   * game"): a right answer pays `games.secondsPerRightAnswer`, when set. */
  game?: string;
};
/** What an answer paid, in seconds, and the bank after it. */
export type RewardCredit = {
  earned: number;
  balance: number;
  entrySeconds: number;
};

/**
 * SQL: whether rewards could matter to a learner now, for the read of the
 * learner's own row that every practice request makes anyway
 * (`PostgresRepository.transaction`): a class they are enrolled in has its
 * switch on (its own choice, or its school's: `classSwitchSql`), their own
 * switch is on, or a visit is open; and, only for a kind of account that
 * starts on (`RewardsStart`, and only while starts are turned on:
 * start-switch.ts), no one has chosen yet. It is wider than
 * `RewardStore.load` (no dates, no `AMP_REWARDS` list), never narrower: false
 * means rewards are off for them with nothing to close, so a request by a learner with rewards off makes no
 * query about them (docs/rewards.md, "What rewards cost practice"). It is
 * read as the request takes the learner's lock: a switch or a visit another
 * request changes in that moment is the next request's.
 */
export const rewardsPossibleSql = (
  learner: string,
  start: RewardsStart = REWARDS_START,
) =>
  `(EXISTS(SELECT 1 FROM amp_people rp JOIN amp_enrollments re ON re.person_id=rp.id AND re.role='student'
      JOIN amp_classes rc ON rc.id=re.class_id AND rc.archived_at IS NULL JOIN amp_orgs rg ON rg.id=rc.org_id
      LEFT JOIN amp_reward_class_settings rs ON rs.class_id=re.class_id
      WHERE rp.learner_id=${learner} AND COALESCE(${classSwitchSql("rg.path", "rs.enabled")},${REWARDS_START_ON_SQL} AND (${
        start.school ? "rg.kind<>'family'" : "false"
      }${
        start.family
          ? ` OR re.class_id=(SELECT rf.class_id FROM amp_learners rl JOIN amp_families rf ON rf.account_id=rl.account_id
          WHERE rl.id=${learner})
        OR EXISTS(SELECT 1 FROM amp_scope_settings rb WHERE rb.scope_kind='class' AND rb.scope_id=re.class_id
          AND rb."values"->'${REWARDS_BROUGHT_IN_KEY}' ? rp.id::text)`
          : ""
      })))
    OR EXISTS(SELECT 1 FROM amp_learners rl LEFT JOIN amp_reward_own_settings rw ON rw.account_id=rl.account_id
      WHERE rl.id=${learner} AND rl.adult AND NOT rl.simulation AND COALESCE(rw.enabled,${REWARDS_START_ON_SQL} AND ${start.own}))
    OR EXISTS(SELECT 1 FROM amp_reward_sessions ro WHERE ro.learner_id=${learner} AND ro.ended_at IS NULL))`;

/** The policy for a learner: their own latest assignment, else the latest
 * of their classes', else the default. A version this code doesn't know
 * (a rollback, say) is logged and the default holds: a reward fault never
 * stops practice. */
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
  if (policy) return policy;
  console.error("[rewards] unknown policy assigned; the default holds", {
    learnerId,
    version: row.policy_version,
  });
  return DEFAULT_REWARD_POLICY;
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

/** The terms row's id: the policy and every value, hashed. */
export function termsIdOf(version: string, values: RewardValues): string {
  const ordered = termIds.map((id) => [id, values[id]]);
  return createHash("sha256")
    .update(JSON.stringify([version, ordered]))
    .digest("hex");
}
/**
 * What the learner's terms were chosen from: the policy's version and the
 * adults' dials, never the code's defaults. Two releases serving at once
 * (one with a variable the other lacks, or another default) agree on it,
 * so a visit splits for "terms" only when an adult or the policy changed
 * something (docs/rewards.md, "Check-ins"). A policy never changes once
 * published, and dials are read from the database.
 */
export function termsSourceOf(
  context: Pick<RewardContext, "policy" | "settings">,
): string {
  const dials = context.settings.dials
    .map((dials) =>
      JSON.stringify(
        Object.keys(dials)
          .sort()
          .map((id) => [id, dials[id as keyof typeof dials]]),
      ),
    )
    .sort();
  return createHash("sha256")
    .update(JSON.stringify([context.policy.version, dials]))
    .digest("hex");
}
/** The values a terms row holds, by id. */
const termsValues = (values: RewardValues) =>
  Object.fromEntries(termIds.map((id) => [id, values[id]]));

type SessionRow = {
  id: string;
  terms_id: string;
  policy_version: string;
  day: string;
  activity: string;
  active: boolean;
  tab_id: string;
  tab_seq: string;
  tab_since: Date | null;
  last_seen_at: Date;
  last_active_at: Date;
  charged: string;
  active_seconds: string;
  game_seconds: string;
  ran_out_at: Date | null;
  ran_out: "bank" | "daily-limit" | null;
  day_end: Date;
  values: RewardValues;
  problems_asked: number;
  problem_opened_at: Date | null;
  problem_earned_before: number | null;
  terms_source: string | null;
  problem_tab: string | null;
  problems_given_back: number;
  held_seconds: string;
  away_seconds: string;
};
/** An open session as the meter reads it, with what the store needs. */
type OpenSession = MeterSession & {
  id: string;
  termsId: string;
  policyVersion: string;
  day: string;
  dayEnd: number;
  values: RewardValues;
  tabId: string;
  tabSeq: number;
  /** When that tab took the session, by the server's clock; null on a
   * session opened before the server kept it. */
  tabSince: number | null;
  /** Problems a game asked for in this visit (`games.maxProblemsPerSession`). */
  problemsAsked: number;
  /** The seconds earned, ever, when the open problem opened. */
  problemEarnedBefore: number | null;
  /** The tab that opened the problem: the hold is that page's. */
  problemTab: string | null;
  /** Problems closed with no answer that this visit gave back to its cap
   * (`games.unansweredGivenBack`). */
  problemsGivenBack: number;
  /** What the terms were chosen from (`termsSourceOf`); null on a session
   * opened before the server kept it, which never splits for terms. */
  termsSource: string | null;
};
/** A terms row's values over today's defaults: a session opened before a
 * release added a variable reads that variable's default, never nothing. */
export const storedValues = (stored: Partial<RewardValues>): RewardValues => ({
  ...DEFAULT_VALUES,
  ...stored,
});
const sessionOf = (row: SessionRow): OpenSession => ({
  id: row.id,
  termsId: row.terms_id,
  policyVersion: row.policy_version,
  day: row.day,
  dayEnd: row.day_end.getTime(),
  values: storedValues(row.values),
  tabId: row.tab_id,
  tabSeq: Number(row.tab_seq),
  tabSince: row.tab_since?.getTime() ?? null,
  activity: row.activity,
  active: row.active,
  charged: Number(row.charged),
  activeSeconds: Number(row.active_seconds),
  gameSeconds: Number(row.game_seconds),
  lastSeenAt: row.last_seen_at.getTime(),
  lastActiveAt: row.last_active_at.getTime(),
  ranOutAt: row.ran_out_at?.getTime() ?? null,
  ranOut: row.ran_out,
  problemsAsked: row.problems_asked,
  problemOpenedAt: row.problem_opened_at?.getTime() ?? null,
  problemEarnedBefore: row.problem_earned_before,
  problemTab: row.problem_tab,
  problemsGivenBack: row.problems_given_back,
  heldSeconds: Number(row.held_seconds),
  awaySeconds: Number(row.away_seconds),
  termsSource: row.terms_source,
});
type EndReason =
  | "saved"
  | "lapsed"
  | "bank"
  | "daily-limit"
  | "midnight"
  | "rewards-off"
  | "terms";
/** A check-in's word: where the page is, whether the learner is there, and
 * which tab says so: its id, and its count of check-ins (`seq`, rising).
 * `since`: the latest time the page has seen the session taken by a tab
 * (the view's `heldSince`). A word from another tab older than that is a
 * late request from a page that has gone on, or gone: it changes nothing.
 * Absent (a page from before the server kept it): any word may take it. */
export type CheckInWord = {
  activity: string;
  active: boolean;
  tab: string;
  seq: number;
  since?: number;
};

/**
 * A visit opened that no page on screen has checked in to yet: outside the
 * hub, not there. That costs nothing. Never "away in a game", which spends
 * the day's free away time and, past it, the bank (meter.ts `charge`).
 */
const DOOR = { activity: "hub", active: false } as const;

/**
 * One learner's bank, its sessions and their items. Every method runs
 * inside a transaction that holds the learner's row lock
 * (`PostgresRepository.transaction`, `OfflineRepository`), so two requests
 * for one learner never interleave: a balance read and the spend that
 * follows it are one step, and two check-ins never charge the same second.
 */
export class RewardStore {
  private loaded?: Promise<RewardContext | null>;
  /** Known off for this learner: later answers skip the step whole. */
  private off = false;
  private terms = new Map<string, Promise<string>>();
  constructor(
    private readonly db: Database,
    readonly learnerId: string,
    /** Where rewards are offered at all (`AMP_REWARDS`): unset, nowhere, and
     * no method reads the database to say so. Practice passes none either
     * for a learner whose own row said they cannot be on
     * (`rewardsPossibleSql`). */
    private readonly availability: RewardsAvailability | undefined,
    /** Whether each kind of account starts on (settings.ts). */
    private readonly start: RewardsStart = REWARDS_START,
  ) {}

  /** Null when rewards are off for this learner (`learnerRewardSettings`):
   * no class open to rewards turned them on, one turned them off or left
   * them off, or they have no class and no switch of their own that is on.
   * Read once per store. */
  context(): Promise<RewardContext | null> {
    if (!this.availability) return Promise.resolve(null);
    this.loaded ??= this.load(this.availability);
    return this.loaded;
  }
  private async load(
    availability: RewardsAvailability,
  ): Promise<RewardContext | null> {
    // The learner's classes, and for an account's own learner (never a
    // practice profile) the account's own row, stored or not: one read. A
    // class is `family` only for a child the family's own account holds: one
    // from another family, in a tutor's class, has a parent with no switch
    // here, so their class starts off, unless its adult brought them in by
    // name. A school's class reads its switch with its school's and its
    // district's (`classSwitchSql`). `starting`: whether a start holds at all
    // (start-switch.ts).
    const rows = (
      await this.db.query(
        `SELECT ${REWARDS_START_ON_SQL} AS starting,false AS own,c.id::text AS id,c.org_id,o.path::text[] AS path,
           (f.class_id IS NOT NULL OR COALESCE(ss."values"->$3::text ? p.id::text,false)) AS family,
           o.kind<>'family' AS school,${classSwitchSql("o.path", "s.enabled")} AS enabled,
           s.market_opens,s.market_days,s.practice_answers,s.dials,
           COALESCE(ss."values"->$2::text ? p.id::text,false) AS left_off,NULL::jsonb AS games
         FROM amp_people p JOIN amp_enrollments e ON e.person_id=p.id
         JOIN amp_classes c ON c.id=e.class_id AND c.archived_at IS NULL
         JOIN amp_orgs o ON o.id=c.org_id
         LEFT JOIN amp_families f ON f.class_id=c.id
           AND f.account_id=(SELECT h.account_id FROM amp_learners h WHERE h.id=$1)
         LEFT JOIN amp_reward_class_settings s ON s.class_id=c.id
         LEFT JOIN amp_scope_settings ss ON ss.scope_kind='class' AND ss.scope_id=c.id
         WHERE p.learner_id=$1 AND ${studentInClassSql("e", "p", "c", "o")}
         UNION ALL
         SELECT ${REWARDS_START_ON_SQL},true,l.id,NULL,NULL,false,false,
           s.enabled,s.market_opens,s.market_days,s.practice_answers,s.dials,false,s.games
         FROM amp_learners l LEFT JOIN amp_reward_own_settings s ON s.account_id=l.account_id
         WHERE l.id=$1 AND l.adult AND NOT l.simulation`,
        [this.learnerId, REWARDS_LEFT_OFF_KEY, REWARDS_BROUGHT_IN_KEY],
      )
    ).rows as (StoredSettings &
      (
        | { own: false; org_id: string; path: string[] }
        | { own: true; org_id: null; path: null }
      ) & {
        id: string;
        starting: boolean;
        family: boolean;
        school: boolean;
        left_off: boolean;
        games: OwnGames | null;
      })[];
    const votes = rows.map((row) => ({
      row,
      settings: settingsInForce(
        row,
        row.starting &&
          (row.own
            ? this.start.own
            : (row.family && this.start.family) ||
              (row.school && this.start.school)),
      ),
      available: row.own
        ? rewardsAvailableForOwn(availability, row.id)
        : rewardsAvailableFor(availability, {
            classId: row.id,
            orgId: row.org_id,
            path: row.path,
          }),
      leftOff: row.left_off,
    }));
    const settings = learnerRewardSettings(votes);
    if (!settings) {
      this.off = true;
      return null;
    }
    const policy = await learnerPolicy(
      this.db,
      this.learnerId,
      rows.filter((row) => !row.own).map((row) => row.id),
    );
    const values = resolveRewardValues({
      policy: policy.values,
      dials: settings.dials,
    });
    if (!valuesActive(values)) this.off = true;
    const counted = votes
      .filter((vote) => vote.available && vote.settings?.enabled)
      .map((vote) => vote.row);
    const own = counted.find((row) => row.own);
    return {
      settings,
      classIds: counted.filter((row) => !row.own).map((row) => row.id),
      ownGames: own ? ownGameChoices(own.id, own.games) : null,
      policy,
      values,
    };
  }

  /** Whether rewards are on for this learner: what practice reads to show
   * the bank and the market's way in (`practiceState`). Offered nowhere:
   * false, with no query. A fault here is logged and reads as off: rewards
   * never stop practice. */
  async on(): Promise<boolean> {
    if (!this.availability) return false;
    await this.db.query("SAVEPOINT amp_reward_on");
    try {
      // Off, a session still open under them closes here as it would on
      // the market's side: `rewards-off`.
      const context = await this.onOrClose();
      await this.db.query("RELEASE SAVEPOINT amp_reward_on");
      return context !== null && context !== "closed";
    } catch (error) {
      await this.db.query("ROLLBACK TO SAVEPOINT amp_reward_on");
      this.wrote();
      console.error("[rewards] whether rewards are on was not read", {
        learnerId: this.learnerId,
        error: error instanceof Error ? error.message : String(error),
      });
      this.off = true;
      this.loaded = Promise.resolve(null);
      return false;
    }
  }

  /** The terms row for these values, written once. */
  private termsFor(context: Pick<RewardContext, "policy" | "values">) {
    const id = termsIdOf(context.policy.version, context.values);
    let written = this.terms.get(id);
    if (!written) {
      written = this.db
        .query(
          `INSERT INTO amp_reward_terms(id,policy_version,"values") VALUES($1,$2,$3)
           ON CONFLICT(id) DO NOTHING`,
          [
            id,
            context.policy.version,
            JSON.stringify(termsValues(context.values)),
          ],
        )
        .then(() => id);
      this.terms.set(id, written);
    }
    return written;
  }

  /**
   * The ledger's sum, read once per store and again only after this store
   * writes a row (`wrote`). A store lives for one transaction, which holds
   * the learner's lock, and only this store writes the ledger, so nothing
   * else can change the sum under it. A savepoint rolled back forgets it.
   */
  private ledgerSum: number | undefined;
  private async ledger(): Promise<number> {
    this.ledgerSum ??= Number(
      (
        await this.db.query(
          "SELECT COALESCE(sum(amount),0)::int AS sum FROM amp_reward_ledger WHERE learner_id=$1",
          [this.learnerId],
        )
      ).rows[0].sum,
    );
    return this.ledgerSum;
  }
  /** A ledger row was written (or undone): the next read sums again. */
  private wrote() {
    this.ledgerSum = undefined;
  }
  /** The bank: the ledger's sum less what an open session has charged so
   * far, in whole seconds rounded in the child's favor. What every reader
   * sees, and what a purchase checks. */
  async balance(): Promise<number> {
    const open = (
      await this.db.query(
        `SELECT COALESCE((SELECT floor(charged) FROM amp_reward_sessions WHERE learner_id=$1 AND ended_at IS NULL),0)::int AS charged`,
        [this.learnerId],
      )
    ).rows[0];
    return Math.max(0, (await this.ledger()) - Number(open.charged));
  }

  /**
   * Credits an answer under the learner's values, in the caller's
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
      this.wrote();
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
    if (!context || !valuesActive(context.values)) return null;
    const { values } = context;
    let earned = 0;
    // Offline problems have their own ids; keep them apart from the app's.
    const source =
      answer.source === "offline"
        ? `offline:${answer.problemId}`
        : answer.problemId;
    if (answer.correct) {
      const rate =
        answer.source === "app" && answer.attemptId
          ? await this.integrityRate(values, {
              ...answer,
              attemptId: answer.attemptId,
            })
          : 1;
      const pay = (seconds: number) => Math.floor(seconds * rate);
      if (values["earn.basis"] === "right-answers")
        earned += await this.pay(
          context,
          "correct",
          source,
          pay(
            (answer.game !== undefined
              ? values["games.secondsPerRightAnswer"]
              : null) ?? values["earn.secondsPerRightAnswer"],
          ),
        );
      if (
        values["earn.retryBonusSeconds"] > 0 &&
        answer.skillId &&
        (await this.previousMissed(answer.skillId, answer.attemptId))
      )
        earned += await this.pay(
          context,
          "correct-after-miss",
          source,
          pay(values["earn.retryBonusSeconds"]),
        );
    }
    if (values["earn.basis"] === "active-time")
      earned += await this.payActiveTime(context, answer);
    return {
      earned,
      balance: await this.balance(),
      entrySeconds: values["bank.entrySeconds"],
    };
  }
  /** What the bank can still take under `bank.maxSeconds`. */
  private async room(values: RewardValues): Promise<number> {
    const max = values["bank.maxSeconds"];
    return max === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, max - (await this.balance()));
  }
  /** One earned row, once per (reason, source), within the bank's room.
   * Returns what it paid. */
  private async pay(
    context: RewardContext,
    reason: "correct" | "correct-after-miss" | "game-award",
    sourceId: string,
    seconds: number,
  ): Promise<number> {
    const amount = Math.min(seconds, await this.room(context.values));
    if (amount <= 0) return 0;
    const inserted = await this.db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(learner_id,reason,source_id) DO NOTHING`,
      [
        randomUUID(),
        this.learnerId,
        amount,
        reason,
        sourceId,
        context.policy.version,
        await this.termsFor(context),
      ],
    );
    this.wrote();
    return inserted.rowCount ? amount : 0;
  }
  /**
   * Earning by active practice time (docs/rewards.md, "Earning by active
   * time"). The minutes are the whole minutes of active practice the
   * learner's own record holds for today and yesterday (their days, the
   * measure the time reports use: practice time, learning/practice-time.ts,
   * in `amp_active_days`, credited by the page's heartbeat), less those
   * already counted. They are paid only as far as
   * answers carry them (`carriedSeconds`, in whole minutes rounded up at
   * each payment); while the guessing floor trips, what is paid is times
   * `integrity.accuracyMultiplier`, as a right answer's pay is. Minutes the
   * answers do not carry are counted and never paid: time with no answers
   * earns nothing, then or later. One row per day and count reached
   * (`<day>#<minutes>`), so a retry pays nothing twice; minutes counted
   * while the bank was full pay 0 and are not paid later either.
   */
  private async payActiveTime(
    context: RewardContext,
    answer: RewardAnswer,
  ): Promise<number> {
    const { values } = context;
    const { day: today } = await this.clock();
    const days = (
      await this.db.query(
        `SELECT to_char(a.day,'YYYY-MM-DD') AS day,
           floor(sum(a.active_ms)/$3::numeric/$4::numeric)::int AS minutes,
           COALESCE((SELECT max(reverse(split_part(reverse(r.source_id),'#',1))::int) FROM amp_reward_ledger r
             WHERE r.learner_id=$1 AND r.reason='active-time'
               AND split_part(r.source_id,'#',1)=to_char(a.day,'YYYY-MM-DD')),0) AS paid
         FROM amp_active_days a
         WHERE a.learner_id=$1 AND ${practiceSurfaceSql("a.surface")} AND a.day>=$2::date-1
         GROUP BY a.day ORDER BY a.day`,
        [this.learnerId, today, MS_PER_SECOND, SECONDS_PER_MINUTE],
      )
    ).rows as { day: string; minutes: number; paid: number }[];
    const fresh = days.filter(({ minutes, paid }) => minutes > paid);
    if (fresh.length === 0) return 0;
    // Whole minutes, rounded up: the child's way.
    let carried = Math.ceil(
      Math.floor(await this.carriedSeconds(values, today)) / SECONDS_PER_MINUTE,
    );
    const rate =
      answer.source === "app" &&
      answer.attemptId &&
      (await this.guessing(values, answer.attemptId))
        ? values["integrity.accuracyMultiplier"]
        : 1;
    let earned = 0;
    for (const { day, minutes, paid } of fresh) {
      const paying = Math.min(minutes - paid, carried);
      carried -= paying;
      const amount = Math.min(
        Math.floor(paying * values["earn.secondsPerActiveMinute"] * rate),
        await this.room(values),
      );
      const inserted = await this.db.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
         VALUES($1,$2,$3,'active-time',$4,$5,$6) ON CONFLICT(learner_id,reason,source_id) DO NOTHING`,
        [
          randomUUID(),
          this.learnerId,
          amount,
          `${day}#${minutes}`,
          context.policy.version,
          await this.termsFor(context),
        ],
      );
      this.wrote();
      if (inserted.rowCount) earned += amount;
    }
    return earned;
  }
  /**
   * The seconds of practice the answers since minutes were last counted
   * (this one included; from the start of yesterday, the learner's day)
   * carry: each, the time since the answer before it (the first, since its
   * problem was served), at most `integrity.activeMinutesPerAnswer`. One at
   * a guess's pace (`integrity.paceSeconds` from its problem or the answer
   * before it, the floors' own measure) carries `integrity.paceMultiplier`
   * of that. A pile of quick answers carries only the seconds they took, so
   * it never pays for idle time after it. The day's start is worked out
   * once, so the read is a range of `amp_attempts_recent_idx`.
   */
  private async carriedSeconds(
    values: RewardValues,
    today: string,
  ): Promise<number> {
    return Number(
      (
        await this.db.query(
          `SELECT COALESCE(sum(
               CASE WHEN $3::float8<=0 OR pace IS NULL OR pace>=$3::float8 THEN 1 ELSE $4::float8 END
               *LEAST($5::float8,COALESCE(since,$5::float8))),0)::float8 AS carried
           FROM (SELECT a.created_at,
               EXTRACT(EPOCH FROM a.created_at-GREATEST(i.created_at,lag(a.created_at) OVER answers))::float8 AS pace,
               EXTRACT(EPOCH FROM a.created_at-COALESCE(lag(a.created_at) OVER answers,i.created_at))::float8 AS since
             FROM amp_attempts a LEFT JOIN amp_instances i ON i.id=a.problem_id
             WHERE a.learner_id=$1
               AND a.created_at>=(($2::date-1)::timestamp AT TIME ZONE amp_learner_zone($1))
             WINDOW answers AS (ORDER BY a.created_at,a.id)) paced
           WHERE created_at>COALESCE((SELECT max(created_at) FROM amp_reward_ledger
             WHERE learner_id=$1 AND reason='active-time'),'-infinity'::timestamptz)`,
          [
            this.learnerId,
            today,
            values["integrity.paceSeconds"],
            values["integrity.paceMultiplier"],
            values["integrity.activeMinutesPerAnswer"] * SECONDS_PER_MINUTE,
          ],
        )
      ).rows[0].carried,
    );
  }
  /** The product of the floors that trip for this answer (1: none). */
  private async integrityRate(
    values: RewardValues,
    answer: RewardAnswer & { attemptId: string },
  ): Promise<number> {
    const { attemptId, problemId } = answer;
    let rate = 1;
    const paceSeconds = values["integrity.paceSeconds"];
    const paceMultiplier = values["integrity.paceMultiplier"];
    if (paceSeconds > 0 && paceMultiplier < 1) {
      // From serving (or the last answer, if later) to this answer.
      const seconds = (
        await this.db.query(
          `SELECT EXTRACT(EPOCH FROM COALESCE($4::timestamptz,clock_timestamp())-GREATEST(
             (SELECT created_at FROM amp_instances WHERE id=$2 AND learner_id=$1),
             (SELECT max(created_at) FROM amp_attempts WHERE learner_id=$1 AND id<>$3)))::float8 AS seconds`,
          [this.learnerId, problemId, attemptId, answer.answeredAt ?? null],
        )
      ).rows[0].seconds as number | null;
      if (seconds !== null && seconds < paceSeconds) rate *= paceMultiplier;
    }
    if (await this.guessing(values, attemptId))
      rate *= values["integrity.accuracyMultiplier"];
    return rate;
  }
  /**
   * The combined floor: among the learner's last `integrity.accuracyWindow`
   * answers (but `attemptId`), fewer than `integrity.accuracyMinShare` were
   * right or careful. A miss is careful unless it came at a guess's pace
   * (`integrity.paceSeconds` from its problem or the answer before it, the
   * pace floor's measure). A slow, struggling child is never here; a child
   * tapping fast through misses is.
   */
  private async guessing(values: RewardValues, attemptId?: string) {
    const window = values["integrity.accuracyWindow"];
    const minShare = values["integrity.accuracyMinShare"];
    const paceSeconds = values["integrity.paceSeconds"];
    if (minShare <= 0 || paceSeconds <= 0) return false;
    if (values["integrity.accuracyMultiplier"] >= 1) return false;
    const recent = (
      await this.db.query(
        `SELECT correct,seconds FROM (
           SELECT r.id,r.created_at,r.correct,
             EXTRACT(EPOCH FROM r.created_at-GREATEST(r.served,lag(r.created_at) OVER (ORDER BY r.created_at,r.id)))::float8 AS seconds
           FROM (SELECT a.id,a.created_at,(a.outcome->>'correct')::boolean AS correct,i.created_at AS served
             FROM amp_attempts a LEFT JOIN amp_instances i ON i.id=a.problem_id
             WHERE a.learner_id=$1 AND a.id<>COALESCE($2,'')
             ORDER BY a.created_at DESC,a.id DESC LIMIT $3+1) r) paced
         ORDER BY created_at DESC,id DESC LIMIT $3`,
        [this.learnerId, attemptId ?? null, window],
      )
    ).rows as { correct: boolean; seconds: number | null }[];
    if (recent.length < window) return false;
    const careful = recent.filter(
      (row) =>
        row.correct || row.seconds === null || row.seconds >= paceSeconds,
    ).length;
    return careful / recent.length < minShare;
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

  /** The server's clock and the learner's own day. */
  private async clock() {
    const row = (
      await this.db.query(
        `SELECT clock_timestamp() AS now,to_char(d,'YYYY-MM-DD') AS day,EXTRACT(DOW FROM d)::int AS weekday
         FROM (SELECT (clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date AS d) today`,
        [this.learnerId],
      )
    ).rows[0] as { now: Date; day: string; weekday: number };
    return { now: row.now.getTime(), day: row.day, weekday: row.weekday };
  }
  /** Answers in the learner's day `day` (`clock().day`), for a market that
   * opens after practice. The day's start and end are worked out once, in
   * the learner's zone, so the count is a range read of
   * `amp_attempts_recent_idx` (learner, time), never every answer they
   * ever gave. */
  private async answersOn(day: string): Promise<number> {
    return (
      await this.db.query(
        `SELECT count(*)::int AS answers FROM amp_attempts WHERE learner_id=$1
           AND created_at>=($2::date::timestamp AT TIME ZONE amp_learner_zone($1))
           AND created_at<(($2::date+1)::timestamp AT TIME ZONE amp_learner_zone($1))`,
        [this.learnerId, day],
      )
    ).rows[0].answers as number;
  }
  /** What the learner's sessions of `day` but `except` used, in one read:
   * the whole seconds they charged, the seconds problems held their meter
   * and their free away time in games (meter.ts, `DayUse`). */
  private async dayUse(day: string, except?: string): Promise<DayUse> {
    const row = (
      await this.db.query(
        `SELECT COALESCE(sum(floor(charged)),0)::int AS spent,COALESCE(sum(held_seconds),0)::float8 AS held,
           COALESCE(sum(away_seconds),0)::float8 AS away FROM amp_reward_sessions
         WHERE learner_id=$1 AND day=$2::date AND id<>COALESCE($3::uuid,'00000000-0000-0000-0000-000000000000')`,
        [this.learnerId, day, except ?? null],
      )
    ).rows[0];
    return {
      spentToday: Number(row.spent),
      heldToday: Number(row.held),
      awayToday: Number(row.away),
    };
  }
  /** Whole seconds the learner's sessions of `day` charged, but `except`. */
  private async spentOn(day: string, except?: string): Promise<number> {
    return (await this.dayUse(day, except)).spentToday;
  }

  /** Rewards in force, or a refusal the client can act on. */
  private async required(): Promise<RewardContext> {
    const context = await this.context();
    if (!context || !valuesActive(context.values))
      throw new ApiError(409, "rewards-off");
    return context;
  }

  /** The open session as stored, or none. */
  private async openRow(): Promise<OpenSession | null> {
    const row = (
      await this.db.query(
        `SELECT s.id,s.terms_id,s.policy_version,to_char(s.day,'YYYY-MM-DD') AS day,s.activity,s.active,
           s.tab_id,s.tab_seq,s.tab_since,s.last_seen_at,s.last_active_at,s.charged,s.active_seconds,s.game_seconds,s.ran_out_at,s.ran_out,s.problems_asked,s.problem_opened_at,s.problem_earned_before,
           s.terms_source,s.problem_tab,s.problems_given_back,s.held_seconds,s.away_seconds,
           ((s.day+1)::timestamp AT TIME ZONE amp_learner_zone($1)) AS day_end,t."values"
         FROM amp_reward_sessions s JOIN amp_reward_terms t ON t.id=s.terms_id
         WHERE s.learner_id=$1 AND s.ended_at IS NULL`,
        [this.learnerId],
      )
    ).rows[0] as SessionRow | undefined;
    return row ? sessionOf(row) : null;
  }
  /** Writes the meter's fields of an open session. */
  private async persist(session: OpenSession): Promise<void> {
    await this.db.query(
      `UPDATE amp_reward_sessions SET activity=$2,active=$3,last_seen_at=$4,charged=$5,
         active_seconds=$6,game_seconds=$7,ran_out_at=$8,ran_out=$9,tab_id=$10,tab_seq=$11,last_active_at=$12,
         problems_asked=$13,problem_opened_at=$14,problem_earned_before=$15,tab_since=$16,
         problem_tab=$17,problems_given_back=$18,held_seconds=$19,away_seconds=$20 WHERE id=$1`,
      [
        session.id,
        session.activity,
        session.active,
        new Date(session.lastSeenAt),
        session.charged,
        session.activeSeconds,
        session.gameSeconds,
        session.ranOutAt === null ? null : new Date(session.ranOutAt),
        session.ranOut,
        session.tabId,
        session.tabSeq,
        new Date(session.lastActiveAt),
        session.problemsAsked,
        session.problemOpenedAt == null
          ? null
          : new Date(session.problemOpenedAt),
        session.problemOpenedAt == null ? null : session.problemEarnedBefore,
        session.tabSince === null ? null : new Date(session.tabSince),
        session.problemOpenedAt == null ? null : session.problemTab,
        session.problemsGivenBack,
        session.heldSeconds ?? 0,
        session.awaySeconds ?? 0,
      ],
    );
  }
  /** Closes a session at `at`, writing its one ledger row: what it charged,
   * in whole seconds. */
  private async close(
    session: OpenSession,
    at: number,
    reason: EndReason,
  ): Promise<void> {
    await this.persist(session);
    const spent = chargedSeconds(session);
    let ledgerId: string | null = null;
    if (spent > 0) {
      ledgerId = randomUUID();
      await this.db.query(
        `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
         VALUES($1,$2,$3,'market',$4,$5,$6)`,
        [
          ledgerId,
          this.learnerId,
          -spent,
          session.id,
          session.policyVersion,
          session.termsId,
        ],
      );
      this.wrote();
    }
    await this.db.query(
      `UPDATE amp_reward_sessions SET ended_at=GREATEST(started_at,$2::timestamptz),end_reason=$3,ledger_id=$4 WHERE id=$1`,
      [session.id, new Date(at), reason, ledgerId],
    );
  }
  /** The open session at `now`, closing it first if it is over: gone past
   * resuming, or out of time. */
  private async settle(
    now: number,
  ): Promise<{ session: OpenSession; standing: Standing } | null> {
    const session = await this.openRow();
    if (!session) return null;
    const standing = standingOf(session, now, session.values);
    if (standing !== "over") return { session, standing };
    const ended = await this.chargedToEnd(session, now);
    await this.close(
      ended,
      endOf(ended, ended.values),
      ended.ranOut ?? "lapsed",
    );
    return null;
  }
  /**
   * A session charged to where it ends if it closes at `now`: to now, or,
   * gone past resuming with no word, to `session.resumeSeconds` after the
   * last one, at what the page said last (meter.ts); out of time, nothing
   * more.
   */
  private async chargedToEnd(
    session: OpenSession,
    now: number,
  ): Promise<OpenSession> {
    if (session.ranOutAt !== null) return session;
    const until = Math.min(
      session.lastSeenAt +
        session.values["session.resumeSeconds"] * MS_PER_SECOND,
      now,
      session.dayEnd,
    );
    return {
      ...session,
      ...charge(session, until, {
        values: session.values,
        ledger: await this.ledger(),
        ...(await this.dayUse(session.day, session.id)),
      }),
    };
  }
  /** Opens a session for `day`, from `at`. */
  private async insertSession(
    context: RewardContext,
    input: {
      day: string;
      at: number;
      activity: string;
      active: boolean;
      tab: string;
      seq: number;
      /** When the tab took it: `at` unless the visit goes on in the same
       * tab (split at midnight or by an adult's change). */
      tabSince?: number | null;
      /** A visit split at midnight or by an adult's change goes on with its
       * problems: the count, and one still open. */
      problems?: Pick<
        OpenSession,
        | "problemsAsked"
        | "problemOpenedAt"
        | "problemEarnedBefore"
        | "problemTab"
        | "problemsGivenBack"
      >;
    },
  ): Promise<OpenSession> {
    const id = randomUUID();
    const termsId = await this.termsFor(context);
    await this.db.query(
      `INSERT INTO amp_reward_sessions(id,learner_id,terms_id,policy_version,day,started_at,activity,active,last_seen_at,last_active_at,tab_id,tab_seq,problems_asked,problem_opened_at,problem_earned_before,tab_since,terms_source,problem_tab,problems_given_back)
       VALUES($1,$2,$3,$4,$5::date,$6,$7,$8,$6,$6,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        id,
        this.learnerId,
        termsId,
        context.policy.version,
        input.day,
        new Date(input.at),
        input.activity,
        input.active,
        input.tab,
        input.seq,
        input.problems?.problemsAsked ?? 0,
        input.problems?.problemOpenedAt == null
          ? null
          : new Date(input.problems.problemOpenedAt),
        input.problems?.problemOpenedAt == null
          ? null
          : input.problems.problemEarnedBefore,
        input.tabSince === null ? null : new Date(input.tabSince ?? input.at),
        termsSourceOf(context),
        input.problems?.problemOpenedAt == null
          ? null
          : input.problems.problemTab,
        input.problems?.problemsGivenBack ?? 0,
      ],
    );
    return (await this.openRow())!;
  }
  /**
   * Charges a running session up to `now`. Past midnight in the learner's
   * zone, the time before it is the old day's: that session closes at
   * midnight and the next goes on, with no entry minimum, if the class's
   * schedule opens the market on the new day (its days, the practice it
   * asks first); otherwise the session ends at midnight. Out of time, a
   * session in the hub or the studio closes then; a game's round has its
   * grace. Returns the session still open, if any.
   */
  private async advance(
    context: RewardContext,
    session: OpenSession,
    now: number,
    clock: { day: string; weekday: number },
  ): Promise<OpenSession | null> {
    let open = session;
    if (now > open.dayEnd) {
      const before = charge(open, open.dayEnd, {
        values: open.values,
        ledger: await this.ledger(),
        ...(await this.dayUse(open.day, open.id)),
      });
      if (before.ranOutAt !== null) {
        const over = { ...open, ...before };
        await this.close(over, endOf(over, over.values), over.ranOut!);
        return null;
      }
      await this.close({ ...open, ...before }, open.dayEnd, "midnight");
      if (!(await this.scheduleOpen(context, clock))) return null;
      const next = await this.insertSession(context, {
        day: clock.day,
        at: open.dayEnd,
        activity: open.activity,
        active: open.active,
        tab: open.tabId,
        seq: open.tabSeq,
        tabSince: open.tabSince,
        problems: open,
      });
      // Midnight is no word from the learner: the time they were last
      // there carries over.
      open = {
        ...next,
        lastActiveAt: Math.min(next.lastActiveAt, before.lastActiveAt),
      };
    }
    const after: OpenSession = {
      ...open,
      ...charge(open, now, {
        values: open.values,
        ledger: await this.ledger(),
        ...(await this.dayUse(open.day, open.id)),
      }),
    };
    if (
      after.ranOutAt !== null &&
      standingOf(after, now, after.values) === "over"
    ) {
      await this.close(after, endOf(after, after.values), after.ranOut!);
      return null;
    }
    return after;
  }

  /** Whether the class's schedule opens the market today: its days, and the
   * practice it asks first. Not the entry minimum. */
  private async scheduleOpen(
    context: RewardContext,
    clock: { day: string; weekday: number },
  ): Promise<boolean> {
    const needsAnswers = context.settings.schedules.some(
      (rule) => rule.marketOpens === "after-practice",
    );
    return marketScheduleOpen(context.settings, {
      weekday: clock.weekday,
      answers: needsAnswers ? await this.answersOn(clock.day) : 0,
    });
  }

  /** Whether a session could start now, and if not, why. `balance`: the
   * bank, when the caller has read it already. */
  private async gate(
    context: RewardContext,
    clock: { day: string; weekday: number },
    balance?: number,
  ): Promise<MarketGate> {
    const needsAnswers = context.settings.schedules.some(
      (rule) => rule.marketOpens === "after-practice",
    );
    return marketGateOf({
      settings: context.settings,
      today: {
        weekday: clock.weekday,
        answers: needsAnswers ? await this.answersOn(clock.day) : 0,
      },
      balance: balance ?? (await this.balance()),
      entrySeconds: context.values["bank.entrySeconds"],
      spentToday: await this.spentOn(clock.day),
      dailyLimit: context.values["limit.dailySeconds"],
    });
  }

  /** What a screen needs of an open session, by the server's clock. */
  private async sessionView(
    session: OpenSession,
    standing: Standing,
    now: number,
  ) {
    const limit = session.values["limit.dailySeconds"];
    const day = await this.dayUse(session.day, session.id);
    const spent = day.spentToday;
    const holdEnds = this.holding(session, now, day.heldToday ?? 0);
    const grace = isGame(session.activity)
      ? session.values["round.graceSeconds"]
      : 0;
    return {
      id: session.id,
      activity: session.activity,
      active: session.active,
      standing,
      /** Bank seconds spent per second here, while the learner is here. */
      rate: rateOf(session.activity, session.values) ?? 0,
      /** Seconds the day's limit has left, or null with no limit. */
      limitLeftSeconds:
        limit === null
          ? null
          : Math.max(0, Math.floor(limit - spent - session.charged)),
      /** Out of time: which ran out, and the round's grace left. */
      ranOut: session.ranOut,
      graceSeconds:
        session.ranOutAt === null
          ? null
          : Math.max(
              0,
              Math.ceil(
                (session.ranOutAt + grace * MS_PER_SECOND - now) /
                  MS_PER_SECOND,
              ),
            ),
      checkInSeconds: session.values["session.checkInSeconds"],
      /** When the tab that holds the session took it, by the server's
       * clock (ms): a page's words carry the latest it has seen (`since`).
       * Null on a session opened before the server kept it. */
      heldSince: session.tabSince,
      /** A problem open over the game: the seconds from now it still holds
       * the meter stopped (meter.ts, `holdEndsAt`). Null: none holds it. */
      problemHoldSeconds:
        holdEnds === null ? null : Math.floor((holdEnds - now) / MS_PER_SECOND),
    };
  }
  /** How the learner's latest session ended, if it ended within the resume
   * window: what a screen says when its session is gone. A bank that ran
   * out is old news once practice has added time since the session's own
   * ledger row (written when it closed; `ended_at` is when time ran out,
   * which can be earlier), or since it ended, when it charged nothing and
   * wrote no row. */
  private async lastEnded(context: RewardContext) {
    const row = (
      await this.db.query(
        `SELECT s.end_reason FROM amp_reward_sessions s WHERE s.learner_id=$1 AND s.ended_at IS NOT NULL
           AND s.ended_at>clock_timestamp()-make_interval(secs=>$2)
           AND NOT (s.end_reason='bank' AND EXISTS (
             SELECT 1 FROM amp_reward_ledger l WHERE l.learner_id=s.learner_id AND l.amount>0
               AND l.created_at>COALESCE((SELECT spent.created_at FROM amp_reward_ledger spent WHERE spent.id=s.ledger_id),s.ended_at)))
         ORDER BY s.ended_at DESC LIMIT 1`,
        [this.learnerId, context.values["session.resumeSeconds"]],
      )
    ).rows[0] as { end_reason: EndReason } | undefined;
    return row?.end_reason ?? null;
  }

  /** Everything a learner's screen shows. Off: `{ enabled: false }`. */
  async state() {
    const context = await this.onOrClose();
    if (context === null || context === "closed")
      return { enabled: false as const };
    const { values } = context;
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    const balance = await this.balance();
    const market: MarketGate = open
      ? { open: true, reason: null }
      : await this.gate(context, clock, balance);
    const limit = values["limit.dailySeconds"];
    return {
      enabled: true as const,
      policy: context.policy.version,
      balance,
      display: {
        unit: values["display.unit"],
        pointsPerSecond: values["display.pointsPerSecond"],
      },
      // The words the page shows, where an experiment may choose them.
      copy: { backToPractice: values["copy.backToPractice"] },
      earn: {
        basis: values["earn.basis"],
        secondsPerRightAnswer: values["earn.secondsPerRightAnswer"],
        secondsPerActiveMinute: values["earn.secondsPerActiveMinute"],
      },
      entrySeconds: values["bank.entrySeconds"],
      market,
      session: open
        ? await this.sessionView(open.session, open.standing, clock.now)
        : null,
      ended: open ? null : await this.lastEnded(context),
      today: {
        spentSeconds: await this.spentOn(clock.day),
        limitSeconds: limit,
      },
      inventory: await this.inventory(),
      equipped: await this.equipped(),
    };
  }
  /** The items with their prices in seconds, and the games the server
   * meters with their rates, under this learner's values. */
  async catalog() {
    const context = await this.required();
    const { values } = context;
    return {
      items: pricedCatalog(values),
      games: (await this.allowedGames(context)).map((game) => ({
        id: game.id,
        kind: game.kind,
        rate: gameRate(game, values),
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

  /** An activity the server meters, or a refusal. Whether this learner may
   * go into a game is asked where they would (`enter`). */
  private activity(activity: string, values: RewardValues): string {
    if (isActivity(activity) && rateOf(activity, values) !== undefined)
      return activity;
    if (isActivity(activity) && isGame(activity))
      throw new ApiError(404, "game-not-found");
    throw new ApiError(400, "activity-unknown");
  }
  /** Going into a place: a game only when this learner's adults have it on.
   * Never asked of a visit already there, so a game turned off while a
   * child plays it runs to the end of that visit. */
  private async enter(context: RewardContext, activity: string) {
    if (
      isGame(activity) &&
      !(await this.gameOn(context, activity.slice("game:".length)))
    )
      throw new ApiError(404, "game-not-found");
  }

  /** Rewards in force; or, off, `"closed"` after closing the session open
   * under them (charged to now under its own terms, ending `rewards-off`),
   * or null with none open. */
  private async onOrClose(): Promise<RewardContext | "closed" | null> {
    const context = await this.context();
    if (context && valuesActive(context.values)) return context;
    // Offered nowhere: no session was ever opened, and no query.
    if (!this.availability) return null;
    const open = await this.openRow();
    if (!open) return null;
    // Charged as it would be had it closed itself, and ended where it
    // ends, but for why: rewards were turned off.
    const ended = await this.chargedToEnd(open, (await this.clock()).now);
    await this.close(ended, endOf(ended, ended.values), "rewards-off");
    return "closed";
  }
  /** Rewards in force, or while they are off: the session just closed
   * under them (a write, so an answer, not a refusal that would undo it),
   * else a refusal. */
  private async onOrOff() {
    const context = await this.onOrClose();
    if (context === null) throw new ApiError(409, "rewards-off");
    if (context !== "closed") return context;
    return {
      session: null,
      ended: "rewards-off" as const,
      balance: await this.balance(),
    };
  }

  /**
   * Opens the market for the learner, or goes on with the session already
   * open (another tab, a refresh, a return within the resume window): an
   * accident never costs the entry minimum again. The tab that opens it
   * holds it. A place that spends time opens only on a bank with time in
   * it, whatever the entry minimum.
   *
   * Opening it is not being there: the page that asked may never show it (the
   * person goes elsewhere first), and then no word would ever stop the meter.
   * So nothing is charged until a page on screen checks in that the learner
   * is here, which it does as it mounts. Until then the visit waits at the
   * door (`DOOR`). The answer still says the learner is here, in the place
   * they asked for: that page counts from its first frame.
   */
  async startSession(word: Omit<CheckInWord, "active">) {
    const context = await this.onOrOff();
    if (!("policy" in context)) return context;
    const where = this.activity(word.activity, context.values);
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    if (open)
      return this.checkInWith(
        context,
        open,
        clock,
        { ...word, activity: where, active: true },
        true,
      );
    await this.enter(context, where);
    const balance = await this.balance();
    const gate = await this.gate(context, clock, balance);
    if (!gate.open) throw new ApiError(409, gate.reason);
    if ((rateOf(where, context.values) ?? 0) > 0 && balance < 1)
      throw new ApiError(409, "not-enough-time");
    const session = await this.insertSession(context, {
      ...word,
      day: clock.day,
      at: clock.now,
      ...DOOR,
    });
    return this.view(
      { ...session, activity: where, active: true },
      "running",
      clock.now,
    );
  }
  /** The page's check-in: what it is doing, and whether the learner is
   * there. Charges the time since the last one at what the page said then. */
  async checkIn(word: CheckInWord) {
    const context = await this.onOrOff();
    if (!("policy" in context)) return context;
    const where = this.activity(word.activity, context.values);
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    if (!open) return this.closedView(context);
    return this.checkInWith(context, open, clock, { ...word, activity: where });
  }
  private async checkInWith(
    context: RewardContext,
    open: { session: OpenSession; standing: Standing },
    clock: { now: number; day: string; weekday: number },
    word: CheckInWord,
    /** The market being opened, not a page on screen (`startSession`). */
    opening = false,
  ) {
    const held = open.session;
    // A word from the holding tab older than one already counted: nothing
    // changes. Another tab where the learner is takes the session over,
    // unless its word was said before the last takeover it could have seen
    // (`since`): a late request from a page that has gone on, or gone,
    // never undoes a newer page's word. Another tab, hidden: nothing.
    // And a cheaper place in another tab (the hub beside a game) never
    // takes the session from a page that said the learner is there within
    // the last check-in: two windows never make a game cost the hub's
    // rate. Once that page says the learner left, or goes quiet past one
    // check-in, the other tab takes it.
    const stale =
      held.tabId === word.tab
        ? word.seq <= held.tabSeq
        : !word.active ||
          (word.since !== undefined &&
            held.tabSince !== null &&
            word.since < held.tabSince) ||
          (held.active &&
            clock.now - held.lastSeenAt <=
              held.values["session.checkInSeconds"] * MS_PER_SECOND &&
            (rateOf(word.activity, held.values) ?? 0) <
              (rateOf(held.activity, held.values) ?? 0));
    if (stale)
      return {
        ...(await this.view(held, open.standing, clock.now)),
        counted: false,
      };
    if (word.activity !== held.activity)
      await this.enter(context, word.activity);
    let session: OpenSession | null = held;
    // The time since the last word, at what it said (meter.ts): a gap past
    // the lapse window is charged in full, as it would be had the page
    // checked in.
    if (open.standing === "running" || open.standing === "paused")
      session = await this.advance(context, session, clock.now, clock);
    if (session && session.day !== clock.day) {
      // Back after midnight: yesterday's session ends where it was left,
      // and the next goes on if today's schedule opens the market.
      const before = session;
      await this.close(before, endOf(before, before.values), "midnight");
      session = (await this.scheduleOpen(context, clock))
        ? await this.continued(context, before, word, clock)
        : null;
    }
    if (
      session &&
      session.ranOutAt !== null &&
      standingOf(session, clock.now, session.values) === "over"
    ) {
      await this.close(
        session,
        endOf(session, session.values),
        session.ranOut!,
      );
      session = null;
    }
    if (!session) return this.closedView(context);
    if (
      session.ranOutAt === null &&
      session.termsSource !== null &&
      termsSourceOf(context) !== session.termsSource
    ) {
      // An adult changed something (or the policy did): the time so far
      // stays under the terms it was charged under, and the session goes
      // on under the new ones, with no entry minimum. Another release's
      // defaults are no change (`termsSourceOf`): the session runs to its
      // end on the terms it opened with.
      await this.close(session, session.lastSeenAt, "terms");
      session = await this.continued(context, session, word, clock);
    }
    if (
      word.active &&
      word.activity !== session.activity &&
      session.ranOutAt === null &&
      (rateOf(word.activity, session.values) ?? 0) > 0 &&
      (await this.ledger()) - session.charged < 1
    )
      // An empty bank opens no place that spends time: no round, and no
      // round's grace. The session where the learner is goes on (the
      // refusal undoes nothing it keeps: the next word charges the time).
      throw new ApiError(409, "not-enough-time");
    // A problem's hold is the page's that opened it, while it works the
    // problem: a word that the learner is here, from any page (a second
    // window, a console), or leaving the game, ends it. The page says away
    // while a problem is open, so "here" means someone is playing.
    if (
      session.problemOpenedAt != null &&
      (word.active || word.activity !== session.activity)
    )
      session = await this.endProblem(session);
    // Opened again: the page that is there goes on being where it is, and any
    // other waits at the door. Out of time, a round's grace is its game's.
    const there = session.active && word.tab === session.tabId;
    const place =
      !opening || session.ranOutAt !== null
        ? { activity: word.activity, active: opening ? there : word.active }
        : there
          ? { activity: session.activity, active: true }
          : DOOR;
    const next: OpenSession = {
      ...session,
      ...place,
      tabId: word.tab,
      tabSeq: word.seq,
      // A takeover: from now, a word from a page that has not seen it is
      // older than it.
      tabSince: word.tab === session.tabId ? session.tabSince : clock.now,
      lastSeenAt: Math.max(session.lastSeenAt, clock.now),
      // A word that the learner is here keeps the session alive; one that
      // they are not keeps nothing past the resume window, but while they
      // work a problem this game asked for (the page says away) the visit
      // stays as long as that page checks in. Its time is free only while
      // the problem holds the meter; after that it is away time, then play.
      lastActiveAt:
        word.active ||
        (word.activity === session.activity && session.problemOpenedAt != null)
          ? Math.max(session.lastActiveAt, clock.now)
          : session.lastActiveAt,
    };
    await this.persist(next);
    return this.view(
      { ...next, activity: word.activity, active: word.active },
      standingOf(next, clock.now, next.values),
      clock.now,
    );
  }
  /** The session that goes on from `before` (split at midnight, or by an
   * adult's change) as this word reaches it. A word that the learner is not
   * there keeps the time they were last there. */
  private async continued(
    context: RewardContext,
    before: OpenSession,
    word: CheckInWord,
    clock: { now: number; day: string },
  ): Promise<OpenSession> {
    const next = await this.insertSession(context, {
      ...word,
      day: clock.day,
      at: clock.now,
      ...(word.tab === before.tabId ? { tabSince: before.tabSince } : {}),
      problems: before,
    });
    return word.active
      ? next
      : {
          ...next,
          lastActiveAt: Math.min(next.lastActiveAt, before.lastActiveAt),
        };
  }
  /** A session's answer. It carries the gate as `state()` reads it (open
   * while a visit is open), so a page that puts the answer in its cache
   * never shows a way in the server would refuse: after "Earn more" with
   * the bank below the entry minimum, practice's badge says how far the
   * market is at once. */
  private async view(session: OpenSession, standing: Standing, now: number) {
    return {
      session: await this.sessionView(session, standing, now),
      ended: null,
      balance: await this.balance(),
      market: { open: true, reason: null } as MarketGate,
    };
  }
  private async closedView(context: RewardContext) {
    const balance = await this.balance();
    return {
      session: null,
      ended: await this.lastEnded(context),
      balance,
      market: await this.gate(context, await this.clock(), balance),
    };
  }
  /** The way back to practice: the session ends now, charged to this moment, and
   * nothing more is spent. */
  async endSession() {
    const context = await this.onOrOff();
    if (!("policy" in context)) return context;
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    if (open) {
      const session = await this.chargedNow(context, open, clock);
      if (session)
        await this.close(
          session,
          session.ranOutAt === null
            ? clock.now
            : endOf(session, session.values),
          session.ranOut ?? "saved",
        );
    }
    return this.closedView(context);
  }
  /** The open session, or a refusal: the studio's steps need one. */
  private async sessionNeeded() {
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    if (!open) throw new ApiError(409, "session-needed");
    return open.session;
  }
  /**
   * What a spend may use: the open session charged to this moment first
   * (and saved: the next check-in starts from here), so a price is never
   * paid from seconds the meter is about to take. Every spend, an avatar's
   * and a game's, reads the bank here.
   */
  private async spendable(context: RewardContext) {
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    if (!open) throw new ApiError(409, "session-needed");
    const session = await this.chargedNow(context, open, clock);
    if (!session) throw new ApiError(409, "session-needed");
    await this.persist(session);
    return {
      session,
      balance: Math.max(0, (await this.ledger()) - chargedSeconds(session)),
    };
  }
  /** The open session charged to now (`advance`), running or paused: a
   * gap is charged before anything moves `lastSeenAt` on. In its grace,
   * as it stands. */
  private async chargedNow(
    context: RewardContext,
    open: { session: OpenSession; standing: Standing },
    clock: { now: number; day: string; weekday: number },
  ): Promise<OpenSession | null> {
    return open.standing === "running" || open.standing === "paused"
      ? this.advance(context, open.session, clock.now, clock)
      : open.session;
  }

  /** Buys an item with banked seconds: price and balance checked here,
   * against what the open session has charged, and ledger and inventory
   * written together. A retry with the same request id returns the same
   * purchase. */
  async purchase(requestId: string, itemId: string) {
    const prior = await this.spent(requestId);
    if (prior) {
      const owned = (
        await this.db.query(
          "SELECT item_id FROM amp_reward_inventory WHERE purchase_id=$1",
          [prior.id],
        )
      ).rows[0];
      if (owned?.item_id !== itemId) throw new ApiError(409, "request-reused");
      return { itemId, price: -prior.amount, balance: await this.balance() };
    }
    const context = await this.required();
    const item = catalogItem(itemId);
    if (!item) throw new ApiError(404, "item-not-found");
    const { balance } = await this.spendable(context);
    if (item.basePrice === 0 || (await this.owns(itemId)))
      throw new ApiError(409, "already-owned");
    const price = itemPrice(item, context.values);
    if (balance < price) throw new ApiError(409, "not-enough-time");
    const id = randomUUID();
    await this.db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,'purchase',$4,$5,$6)`,
      [
        id,
        this.learnerId,
        -price,
        requestId,
        context.policy.version,
        await this.termsFor(context),
      ],
    );
    this.wrote();
    await this.db.query(
      "INSERT INTO amp_reward_inventory(learner_id,item_id,purchase_id) VALUES($1,$2,$3)",
      [this.learnerId, itemId, id],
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
  private async spent(requestId: string) {
    return (
      await this.db.query(
        "SELECT id,amount FROM amp_reward_ledger WHERE learner_id=$1 AND reason='purchase' AND source_id=$2",
        [this.learnerId, requestId],
      )
    ).rows[0] as { id: string; amount: number } | undefined;
  }

  /** Puts an owned (or starter) item on, or takes a slot's item off. */
  async equip(slot: string, itemId: string | null) {
    await this.required();
    if (!(slots as readonly string[]).includes(slot))
      throw new ApiError(404, "slot-not-found");
    await this.sessionNeeded();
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

  // ─── Games (docs/rewards.md, "Games") ─────────────────────────────────────

  /** What this learner's adults chose about games, for their classes and
   * for them. Read once per store and only by a request about games:
   * practice, an answer and a check-in that stays where it is never do. An
   * own learner's choices came with their controls (`ownGames`). */
  private chosen?: Promise<GameChoice[]>;
  private choices(context: RewardContext): Promise<GameChoice[]> {
    this.chosen ??= this.classChoices(context).then((choices) => [
      ...choices,
      ...(context.ownGames ?? []),
    ]);
    return this.chosen;
  }
  private async classChoices(context: RewardContext): Promise<GameChoice[]> {
    if (!context.classIds.length) return [];
    return this.db
      .query(
        `SELECT g.class_id,g.person_id,g.game_id,g.allowed,g.updated_at FROM amp_reward_game_choices g
         WHERE g.class_id=ANY($1::uuid[])
           AND (g.person_id IS NULL OR g.person_id=(SELECT p.id FROM amp_people p WHERE p.learner_id=$2))`,
        [context.classIds, this.learnerId],
      )
      .then(({ rows }) =>
        rows.map((row) => ({
          classId: row.class_id as string,
          personId: row.person_id as string | null,
          gameId: row.game_id as string,
          allowed: row.allowed as boolean,
          since: (row.updated_at as Date).getTime(),
        })),
      );
  }
  /** Whether this learner's adults have the game on (`gameAllowedFor`). */
  private async gameOn(context: RewardContext, gameId: string) {
    return gameAllowedFor(
      {
        classIds: context.ownGames
          ? [...context.classIds, this.learnerId]
          : context.classIds,
        choices: await this.choices(context),
      },
      gameId,
    );
  }
  /** The games on for this learner. */
  private async allowedGames(context: RewardContext): Promise<MeteredGame[]> {
    const games: MeteredGame[] = [];
    for (const game of meteredGames())
      if (await this.gameOn(context, game.id)) games.push(game);
    return games;
  }
  /** A game on the shelf, or `404 game-not-found`. */
  private onShelf(gameId: string) {
    const game = meteredGame(gameId);
    if (!game?.shelved) throw new ApiError(404, "game-not-found");
    return { ...game, shelved: game.shelved };
  }
  /** Whether the learner's visit is in this game now: one gone past
   * resuming is over, and closes here. */
  private async playing(gameId: string) {
    const open = await this.settle((await this.clock()).now);
    return open?.session.activity === `game:${gameId}`;
  }
  /** A game on the shelf this learner may play: on for them, or turned off
   * while they are in it, to the end of that visit (`lastSave`: and just
   * after, `turnedOffThisVisit`). Else `404 game-not-found`, as for a game
   * that isn't there. */
  private async shelved(
    context: RewardContext,
    gameId: string,
    lastSave = false,
  ) {
    const game = this.onShelf(gameId);
    if (
      (await this.gameOn(context, gameId)) ||
      (await this.playing(gameId)) ||
      (lastSave && (await this.turnedOffThisVisit(context, gameId)))
    )
      return game;
    throw new ApiError(404, "game-not-found");
  }
  /**
   * Whether a game that is off for this learner was turned off during the
   * visit still open (settled: `playing` closed one that was over), or just
   * ended (`session.resumeSeconds`): its page sends a last save as it
   * closes, and the next screen's word can land first. That save is kept.
   */
  private async turnedOffThisVisit(context: RewardContext, gameId: string) {
    const offs = (await this.choices(context)).filter(
      (choice) => choice.gameId === gameId && !choice.allowed,
    );
    if (offs.length === 0) return false;
    return (
      await this.db.query(
        `SELECT EXISTS(SELECT 1 FROM amp_reward_sessions WHERE learner_id=$1 AND started_at<=$2
           AND COALESCE(ended_at,clock_timestamp())>clock_timestamp()-make_interval(secs=>$3)) AS during`,
        [
          this.learnerId,
          new Date(Math.min(...offs.map((choice) => choice.since))),
          context.values["session.resumeSeconds"],
        ],
      )
    ).rows[0].during as boolean;
  }
  /** The open session, in this game: what a spend, an award and a problem
   * need. */
  private async inGame(gameId: string) {
    const session = await this.sessionNeeded();
    if (session.activity !== `game:${gameId}`)
      throw new ApiError(409, "game-not-running");
    return session;
  }
  /** The skus of this game on record as bought, each once. */
  private async owned(gameId: string): Promise<string[]> {
    return (
      await this.db.query(
        "SELECT sku FROM amp_game_purchases WHERE learner_id=$1 AND game_id=$2 ORDER BY acquired_at,sku",
        [this.learnerId, gameId],
      )
    ).rows.map((row) => row.sku as string);
  }
  /** Problems a game may still ask for in the open visit: the adult's
   * switch, and the visit's cap less those asked; and whether one holds
   * the meter now (`holding`). `open`: the session, when the caller has
   * read it already. */
  private async problemsLeft(
    values: RewardValues,
    now: number,
    open?: OpenSession | null,
  ) {
    const session = open === undefined ? await this.openRow() : open;
    const cap = values["games.maxProblemsPerSession"] as number;
    return {
      enabled: values["games.problemsAllowed"],
      cap: Math.max(0, cap - (session?.problemsAsked ?? 0)),
      open:
        !!session &&
        session.problemOpenedAt != null &&
        this.holding(
          session,
          now,
          (await this.dayUse(session.day, session.id)).heldToday ?? 0,
        ) !== null,
    };
  }
  /**
   * When the open problem stops holding the meter, if it holds it at
   * `now`: opened by the page that holds the visit, in the game it was
   * asked in, and within its time (meter.ts, `holdEndsAt`). Otherwise
   * null: a problem left open by a page that closed, or whose time is up,
   * no longer refuses the game's next ask.
   */
  private holding(
    session: OpenSession,
    now: number,
    heldToday: number,
  ): number | null {
    if (session.problemOpenedAt == null) return null;
    if (session.problemTab !== null && session.problemTab !== session.tabId)
      return null;
    const ends = holdEndsAt(session, session.values, heldToday);
    return ends !== null && now < ends ? ends : null;
  }
  /** Whether a problem was answered in this game since `since`: the
   * server's record of attempts, never the page's word. */
  private async answeredSince(gameId: string, since: number) {
    return !!(
      await this.db.query(
        `SELECT 1 FROM amp_attempts WHERE learner_id=$1 AND created_at>=$2
           AND outcome->'context'->>'kind'='game' AND outcome->'context'->>'gameId'=$3 LIMIT 1`,
        [this.learnerId, new Date(since), gameId],
      )
    ).rowCount;
  }
  /**
   * Ends the open problem (closed, taken over, left, or replaced once its
   * time is up). Only an answered problem counts toward the visit's cap,
   * and a visit gives back at most `games.unansweredGivenBack` with no
   * answer: a child may decline one now and then without losing their
   * count, and opening and closing problems never pays for play.
   */
  private async endProblem(session: OpenSession): Promise<OpenSession> {
    if (session.problemOpenedAt == null) return session;
    const answered = await this.answeredSince(
      session.activity.slice("game:".length),
      session.problemOpenedAt,
    );
    const giveBack =
      !answered &&
      session.problemsGivenBack < session.values["games.unansweredGivenBack"];
    return {
      ...session,
      problemsAsked: giveBack
        ? Math.max(0, session.problemsAsked - 1)
        : session.problemsAsked,
      problemsGivenBack: session.problemsGivenBack + (giveBack ? 1 : 0),
      problemOpenedAt: null,
      problemEarnedBefore: null,
      problemTab: null,
    };
  }

  /** Every second the learner has earned, ever: what a problem compares. */
  private async earned(): Promise<number> {
    return (
      await this.db.query(
        "SELECT COALESCE(sum(amount),0)::int AS earned FROM amp_reward_ledger WHERE learner_id=$1 AND amount>0",
        [this.learnerId],
      )
    ).rows[0].earned as number;
  }

  /** The arcade's shelf for this learner: each game as its card shows it,
   * by its manifest's name and picture. */
  async arcade() {
    const context = await this.required();
    const { values } = context;
    return {
      games: (await this.allowedGames(context)).flatMap((game) => {
        if (!game.shelved) return [];
        const { manifest, hash } = game.shelved;
        return [
          {
            id: game.id,
            title: manifest.title,
            pitch: manifest.pitch.child,
            image: `${GAME_FILES}/${game.id}/${hash}/${manifest.media.image}`,
            orientation: manifest.orientation,
            kind: game.kind,
            rate: gameRate(game, values),
          },
        ];
      }),
    };
  }

  /** One game as its page starts it: the manifest as the server validated
   * it, where its files are, its rate, what the learner owns in it, the
   * round's grace and the problems left in this visit. */
  async game(gameId: string) {
    const context = await this.required();
    const { values } = context;
    const game = await this.shelved(context, gameId);
    return {
      id: game.id,
      manifest: game.shelved.manifest,
      entry: `${GAME_FILES}/${game.shelved.entry}`,
      rate: gameRate(game, values),
      graceSeconds: values["round.graceSeconds"],
      owned: await this.owned(gameId),
      problems: await this.problemsLeft(values, (await this.clock()).now),
      /** Seconds with no input before the page asks whether the learner is
       * still playing (the kit's idle allowance; the manifest may ask for
       * longer). */
      idleSeconds: values["games.idleSeconds"],
    };
  }

  /**
   * Buys one of a game's skus with banked time, as the avatar's items are
   * bought: the price from the game's manifest on the shelf (seconds,
   * never from the page), the bank checked against the open session's
   * charge under the learner's lock, the ledger row and the ownership row
   * written together. The request id makes a retry return the same
   * purchase. A refusal is the kit's own code: `insufficient`, or
   * `unavailable` for a sku already owned.
   */
  async spendInGame(input: { gameId: string; requestId: string; sku: string }) {
    const prior = (
      await this.db.query(
        `SELECT p.game_id,p.sku FROM amp_reward_ledger l LEFT JOIN amp_game_purchases p ON p.purchase_id=l.id
         WHERE l.learner_id=$1 AND l.reason='game-purchase' AND l.source_id=$2`,
        [this.learnerId, input.requestId],
      )
    ).rows[0] as { game_id: string | null; sku: string | null } | undefined;
    if (prior) {
      if (prior.game_id !== input.gameId || prior.sku !== input.sku)
        throw new ApiError(409, "request-reused");
      return {
        ok: true as const,
        balance: await this.balance(),
        owned: await this.owned(input.gameId),
      };
    }
    const context = await this.required();
    const game = await this.shelved(context, input.gameId);
    const skus = game.shelved.manifest.skus;
    const declared = Object.hasOwn(skus, input.sku)
      ? skus[input.sku]
      : undefined;
    if (!declared) throw new ApiError(404, "sku-not-found");
    await this.inGame(input.gameId);
    if ((await this.owned(input.gameId)).includes(input.sku))
      return { ok: false as const, code: "unavailable" as const };
    const { balance } = await this.spendable(context);
    if (balance < declared.price)
      return { ok: false as const, code: "insufficient" as const };
    const id = randomUUID();
    await this.db.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,'game-purchase',$4,$5,$6)`,
      [
        id,
        this.learnerId,
        -declared.price,
        input.requestId,
        context.policy.version,
        await this.termsFor(context),
      ],
    );
    this.wrote();
    await this.db.query(
      `INSERT INTO amp_game_purchases(learner_id,game_id,sku,purchase_id,day)
       VALUES($1,$2,$3,$4,(clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date)`,
      [this.learnerId, input.gameId, input.sku, id],
    );
    return {
      ok: true as const,
      balance: await this.balance(),
      owned: await this.owned(input.gameId),
    };
  }

  /**
   * A game's award, while that game is the session's activity: the amount
   * and the repeat rule from the game's manifest (never from the page),
   * paid at most once per child (`once`), per learner day (`daily`) or per
   * visit (`session`), and never past `games.dailyAwardSeconds` across the
   * learner's day: an award that would pass it is refused whole
   * (`capped`), as is one the bank's cap leaves no room for.
   */
  async creditGameAward(input: { gameId: string; award: string }) {
    const context = await this.required();
    const game = await this.shelved(context, input.gameId);
    const awards = game.shelved.manifest.awards;
    const declared = Object.hasOwn(awards, input.award)
      ? awards[input.award]
      : undefined;
    if (!declared) throw new ApiError(404, "award-not-found");
    const session = await this.inGame(input.gameId);
    const clock = await this.clock();
    const name = `${input.gameId}:${input.award}`;
    const source =
      declared.repeat === "once"
        ? name
        : declared.repeat === "daily"
          ? `${name}:${clock.day}`
          : `${name}:${session.id}`;
    const paid = (
      await this.db.query(
        `SELECT EXISTS(SELECT 1 FROM amp_reward_ledger WHERE learner_id=$1 AND reason='game-award' AND source_id=$2) AS repeat,
           (SELECT COALESCE(sum(amount),0)::int FROM amp_reward_ledger
             WHERE learner_id=$1 AND reason='game-award' AND day=$3::date) AS today`,
        [this.learnerId, source, clock.day],
      )
    ).rows[0] as { repeat: boolean; today: number };
    if (paid.repeat) return { ok: false as const, code: "repeat" as const };
    if (
      paid.today + declared.amount >
      context.values["games.dailyAwardSeconds"]
    )
      return { ok: false as const, code: "capped" as const };
    const seconds = await this.pay(
      context,
      "game-award",
      source,
      declared.amount,
    );
    if (seconds === 0) return { ok: false as const, code: "capped" as const };
    return { ok: true as const, seconds, balance: await this.balance() };
  }

  /** A game that keeps saves, or `404 saves-off`. */
  private async saving(gameId: string, storing = false) {
    const context = await this.required();
    const game = await this.shelved(context, gameId, storing);
    if (!game.shelved.manifest.saves) throw new ApiError(404, "saves-off");
  }
  private async saveRow(gameId: string) {
    const row = (
      await this.db.query(
        "SELECT data,revision FROM amp_game_saves WHERE learner_id=$1 AND game_id=$2",
        [this.learnerId, gameId],
      )
    ).rows[0] as { data: Json; revision: number } | undefined;
    return row ? { data: row.data, revision: row.revision } : null;
  }
  /** The learner's save for this game, or null. */
  async gameSave(gameId: string) {
    await this.saving(gameId);
    return { save: await this.saveRow(gameId) };
  }
  /**
   * Stores the learner's save for this game over revision `base` (0 for
   * none): plain JSON of at most the kit's `SAVE_MAX_BYTES`. Another device
   * that stored first made `base` stale: refused with the newer save, for
   * the game to merge or adopt.
   */
  async storeGameSave(input: { gameId: string; data: unknown; base: number }) {
    await this.saving(input.gameId, true);
    const bytes = jsonBytes(input.data);
    // Postgres keeps no NUL in a string; the kit's plain JSON may hold one.
    if (bytes === null || JSON.stringify(input.data).includes("\\u0000"))
      throw new ApiError(400, "save-not-json");
    if (bytes > SAVE_MAX_BYTES)
      return { ok: false as const, code: "too-large" as const };
    const current = await this.saveRow(input.gameId);
    if (current && current.revision !== input.base)
      return { ok: false as const, code: "stale" as const, save: current };
    const revision = (current?.revision ?? 0) + 1;
    await this.db.query(
      `INSERT INTO amp_game_saves(learner_id,game_id,revision,data,bytes,day)
       VALUES($1,$2,$3,$4,$5,(clock_timestamp() AT TIME ZONE amp_learner_zone($1))::date)
       ON CONFLICT(learner_id,game_id) DO UPDATE SET revision=EXCLUDED.revision,data=EXCLUDED.data,
         bytes=EXCLUDED.bytes,day=EXCLUDED.day,updated_at=clock_timestamp()`,
      [
        this.learnerId,
        input.gameId,
        revision,
        JSON.stringify(input.data),
        bytes,
      ],
    );
    return { ok: true as const, revision };
  }

  /**
   * A game asks for a problem: the adult's switch (`games.problemsAllowed`)
   * and the visit's cap (`games.maxProblemsPerSession`) are checked here,
   * one problem at a time. The session is charged to now (a gap included),
   * and from here the meter stops (`holdEndsAt`) while the page that asked
   * works the problem and checks in away, so the visit neither spends nor
   * lapses. The hold is that page's: `word` names its tab (and its place
   * in the tab's order, so a word it made before the ask never ends the
   * hold). A page from before the server kept it sends none: the holding
   * tab's. Refused: `unavailable`, and the game plays on without one.
   */
  async openGameProblem(gameId: string, word?: { tab: string; seq: number }) {
    const context = await this.required();
    await this.shelved(context, gameId);
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    if (!open || open.session.activity !== `game:${gameId}`) {
      const left = await this.problemsLeft(context.values, clock.now, null);
      if (!left.enabled || left.cap === 0)
        return { ok: false as const, code: "unavailable" as const };
      throw new ApiError(409, "game-not-running");
    }
    const left = await this.problemsLeft(
      context.values,
      clock.now,
      open.session,
    );
    if (
      !left.enabled ||
      left.cap === 0 ||
      left.open ||
      (word !== undefined && word.tab !== open.session.tabId)
    )
      return { ok: false as const, code: "unavailable" as const };
    let session = await this.chargedNow(context, open, clock);
    if (!session || session.ranOutAt !== null)
      return { ok: false as const, code: "unavailable" as const };
    // One left behind whose time is up ends first, as a close would.
    session = await this.endProblem(session);
    const next: OpenSession = {
      ...session,
      lastSeenAt: Math.max(session.lastSeenAt, clock.now),
      tabSeq: word ? Math.max(session.tabSeq, word.seq) : session.tabSeq,
      problemsAsked: session.problemsAsked + 1,
      problemOpenedAt: Math.max(session.lastSeenAt, clock.now),
      problemEarnedBefore: await this.earned(),
      problemTab: session.tabId,
    };
    await this.persist(next);
    return {
      ok: true as const,
      /** The visit the problem belongs to: what the page names when it
       * asks practice for the problem (rewards/game-problems.ts). */
      sessionId: next.id,
      problems: await this.problemsLeft(context.values, clock.now, next),
      /** The session as the page shows it, the meter now held. */
      view: await this.view(
        next,
        standingOf(next, clock.now, next.values),
        clock.now,
      ),
    };
  }
  /**
   * Whether this game has a problem open now in this visit: opened by
   * `openGameProblem` (which holds the adult's switch, the visit's cap and
   * one at a time), in the open session, while that session is in the game.
   * Practice serves a problem for a game only then (`arcadeProblemGate`).
   */
  async gameProblemOpen(gameId: string, sessionId: string) {
    if (!(await this.context())) return false;
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    return (
      !!open &&
      open.session.id === sessionId &&
      open.session.activity === `game:${gameId}` &&
      this.holding(
        open.session,
        clock.now,
        (await this.dayUse(open.session.day, open.session.id)).heldToday ?? 0,
      ) !== null
    );
  }
  /**
   * The problem is done (answered, declined, or not there to show): the
   * session is charged to now (a gap included) and the meter runs again
   * from here. Answers the seconds practice added while it was open, which
   * the game is told; nothing here pays. Only an answered problem counts
   * toward the visit's cap, and only so many unanswered ones are given back
   * (`endProblem`).
   */
  async closeGameProblem(gameId: string) {
    const context = await this.required();
    // On the shelf is enough: closing one opens nothing.
    this.onShelf(gameId);
    const clock = await this.clock();
    const open = await this.settle(clock.now);
    const before = open?.session.problemEarnedBefore ?? null;
    if (
      !open ||
      before === null ||
      open.session.problemOpenedAt == null ||
      open.session.activity !== `game:${gameId}`
    )
      return {
        secondsAdded: 0,
        balance: await this.balance(),
        problems: await this.problemsLeft(
          context.values,
          clock.now,
          open?.session ?? null,
        ),
        view: open
          ? await this.view(open.session, open.standing, clock.now)
          : await this.closedView(context),
      };
    const session = await this.chargedNow(context, open, clock);
    const next: OpenSession | null = session
      ? {
          ...(await this.endProblem(session)),
          lastSeenAt: Math.max(session.lastSeenAt, clock.now),
        }
      : null;
    if (next) await this.persist(next);
    return {
      secondsAdded: Math.max(0, (await this.earned()) - before),
      balance: await this.balance(),
      problems: await this.problemsLeft(context.values, clock.now, next),
      /** The session as the page shows it, the meter running again. */
      view: next
        ? await this.view(
            next,
            standingOf(next, clock.now, next.values),
            clock.now,
          )
        : await this.closedView(context),
    };
  }
}
