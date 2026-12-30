import { touchDemoOfPersonSql } from "./demo/sql.js";
import type { Pool } from "pg";
import { z } from "zod";
import { ACTIVE_STUDENT, activeToday, hashStudentToken } from "./principal.js";
import {
  helpEventSchema,
  helpEventsCte,
  helpRows,
  isKnownSkill,
  MAX_HELP_EVENTS,
} from "./help-events.js";
import { liveHeartbeatCte } from "./live/events.js";
import {
  ACTIVITY_SURFACES,
  practiceSurfaceSql,
  THINKING_MS,
} from "../learning/practice-time.js";

/** Evidence read model: rollups written by the `amp_attempts` trigger, level
 * days written by `/batches`, and the student heartbeat. Every read takes a
 * roster, so a caller can't ask about a learner it hasn't authorized. */
export type RosterMember = { personId: string; learnerId: string };
export type DateRange = { from: string; to: string };

export const activitySurfaces = ACTIVITY_SURFACES;
/** Longest time one delta can name. A longer stretch comes as several. */
export const HEARTBEAT_DELTA_MAX_MS = 90_000;
/** Longest time one heartbeat can claim, and the slack over wall time: a
 * stretch of thought (`THINKING_MS`, learning/practice-time.ts) and the half
 * minute between heartbeats. Wall time since the last credit is the bound
 * that matters; this one holds when that time is long. */
export const HEARTBEAT_MAX_MS = THINKING_MS + 30_000;
export const HEARTBEAT_SLACK_MS = 5_000;
/** Ten deltas and twenty help events, with room. */
export const HEARTBEAT_BODY_LIMIT = 8192;

export const heartbeatSchema = z.strictObject({
  deltas: z
    .array(
      z.strictObject({
        surface: z.enum(activitySurfaces),
        problemId: z.string().min(1).max(160).optional(),
        /** The lesson's skill when no problem is showing; a skill the
         * catalog doesn't know counts with none. */
        skillId: z.string().min(1).max(100).optional(),
        activeMs: z.number().int().min(0).max(HEARTBEAT_DELTA_MAX_MS),
      }),
    )
    .max(10),
  /** Help opened since the last heartbeat (`help-events.ts`). */
  events: z.array(helpEventSchema).max(MAX_HELP_EVENTS).optional(),
});
/** The deltas as SQL reads them: a skill only when the catalog knows it. */
export const heartbeatDeltas = (
  deltas: z.infer<typeof heartbeatSchema>["deltas"],
) =>
  JSON.stringify(
    deltas.map(({ skillId, ...delta }) =>
      skillId && isKnownSkill(skillId) ? { ...delta, skillId } : delta,
    ),
  );
/** The deltas' skill: the problem's when it is the learner's, else the one
 * the delta names. Shared by the student and adult heartbeats. */
export const CREDITED_SKILL =
  "COALESCE(i.content->'public'->>'skillId',raw.skill_id,'')";

/** The heartbeat's crediting, shared by every heartbeat: one statement,
 * outside the learner lock, whose `live` CTE names the learner it credits
 * (`learner_id`, `timezone`, `previous`: when time was last credited). The
 * deltas' total is scaled down to the time since `previous` plus five
 * seconds, and to `HEARTBEAT_MAX_MS` at most. A problem that isn't this learner's
 * counts toward its surface with no skill. Help events ride along
 * (`helpEventsCte(4)`), and so does a running class session's note of them
 * (`liveHeartbeatCte(4)`). Parameters: $1 deltas, $2 cap, $3 slack, $4 help
 * events, then the `live` CTE's own. */
const HEARTBEAT_CREDIT = `room AS (
    SELECT LEAST($2::bigint,
      floor(GREATEST(0,extract(epoch FROM now()-previous))*1000)::bigint+$3::bigint) AS ms FROM live
  ), raw AS (
    SELECT d->>'surface' AS surface,d->>'problemId' AS problem_id,d->>'skillId' AS skill_id,(d->>'activeMs')::bigint AS ms
    FROM jsonb_array_elements($1::jsonb) d
  ), scale AS (
    SELECT LEAST(1,room.ms::numeric/NULLIF((SELECT sum(ms) FROM raw),0)) AS factor FROM room
  ), credited AS (
    SELECT raw.surface,${CREDITED_SKILL} AS skill_id,
      floor(raw.ms*COALESCE(scale.factor,1))::bigint AS ms
    FROM raw CROSS JOIN scale CROSS JOIN live
    LEFT JOIN amp_instances i ON i.id=raw.problem_id AND i.learner_id=live.learner_id
  ), written AS (
    INSERT INTO amp_active_days(learner_id,day,surface,skill_id,active_ms)
    SELECT live.learner_id,(now() AT TIME ZONE live.timezone)::date,c.surface,c.skill_id,sum(c.ms)
    FROM credited c CROSS JOIN live WHERE c.ms>0 GROUP BY live.learner_id,live.timezone,c.surface,c.skill_id
    ON CONFLICT(learner_id,day,surface,skill_id) DO UPDATE SET active_ms=amp_active_days.active_ms+EXCLUDED.active_ms
  )`;

/** The heartbeat's first four parameters. */
const heartbeatParams = (body: unknown) => {
  const { deltas, events } = heartbeatSchema.parse(body);
  return [
    heartbeatDeltas(deltas),
    HEARTBEAT_MAX_MS,
    HEARTBEAT_SLACK_MS,
    helpRows(events),
  ];
};

/** Credits a student's heartbeat to the student's clock: when this sign-in
 * was last seen or, if later, when another of their sign-ins was last
 * credited (`credited_at`), so two devices at once are never credited the
 * same minute twice. Another sign-in that is only open, sending requests and
 * no active time, takes nothing from this one: being seen is not credit.
 * One student's heartbeats take turns (a lock on the
 * student, held to the commit), so two that arrive together cannot both read
 * the clock before either moves it: the second reads what the first wrote.
 * Returns false when the token isn't a live student's. */
export async function recordHeartbeat(
  pool: Pool,
  token: string,
  body: unknown,
): Promise<boolean> {
  const params = heartbeatParams(body);
  if (!/^st_[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const hash = hashStudentToken(token);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `SELECT pg_advisory_xact_lock(hashtextextended('student-clock:'||s.person_id::text,0))
       FROM amp_student_sessions s WHERE s.token_hash=$1`,
      [hash],
    );
    const { rows } = await client.query(
      `WITH live AS (
         SELECT s.id,s.person_id,p.learner_id,p.timezone,
           GREATEST(s.last_seen_at,(SELECT max(o.credited_at) FROM amp_student_sessions o
             WHERE o.person_id=s.person_id AND o.id<>s.id)) AS previous
         FROM amp_student_sessions s
         JOIN amp_people p ON p.id=s.person_id
         JOIN amp_learners l ON l.id=p.learner_id AND l.deleted_at IS NULL
         WHERE s.token_hash=$5 AND s.revoked_at IS NULL AND s.expires_at>now()
           AND p.deleted_at IS NULL AND ${ACTIVE_STUDENT}
         FOR UPDATE OF s
       ), ${HEARTBEAT_CREDIT}, touched AS (
         UPDATE amp_student_sessions s SET last_seen_at=now(),credited_at=now() FROM live WHERE s.id=live.id
       ), demo_seen AS (
         ${touchDemoOfPersonSql("(SELECT person_id FROM live)")}
       ), ${helpEventsCte(4)}, ${liveHeartbeatCte(4)}
       SELECT count(*)::int AS live FROM live`,
      [...params, hash],
    );
    await client.query("COMMIT");
    return rows[0].live === 1;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Credits a heartbeat sent on an account's own sign-in to a learner who is
 * the one signed in: the account's adult, a practice profile of theirs, a
 * live trial's learner. Each has a clock (`amp_learner_activity`); a
 * learner's first heartbeat starts it a full heartbeat back, so it can claim
 * what any later one can.
 *
 * A child's time and help are never written here. An adult's sign-in is the
 * adult: a parent reading a child's page, Pathways, a lesson or a film with
 * that child chosen is not the child. A child's own come on the child's own
 * sign-in (`recordHeartbeat`), which a hand-over ("Practice" on a parent's
 * device) also is. So a heartbeat naming one of the account's children is
 * answered and nothing is written: an older client that still sends it
 * can't change a child's record.
 *
 * False when the account has no such learner. The caller has checked
 * consent. */
export async function recordLearnerActivity(
  pool: Pool,
  accountId: string,
  learnerId: string,
  body: unknown,
): Promise<boolean> {
  const params = heartbeatParams(body);
  /** Learner `$<id>` of account `$<account>`, live. */
  const theirs = (id: number, account: number) =>
    `l.id=$${id} AND l.account_id=$${account} AND l.deleted_at IS NULL
     AND (l.account_id NOT LIKE 'trial:%' OR EXISTS (SELECT 1 FROM amp_trials t
       WHERE t.learner_id=l.id AND t.adopted_at IS NULL AND t.expires_at>now()))`;
  const [mine] = (
    await pool.query<{ own: boolean }>(
      `WITH mine AS (
         -- Their own: the adult or a practice profile of theirs (adult
         -- learners both), or a trial's learner, who has no adult's sign-in.
         SELECT l.id,(l.adult OR l.account_id LIKE 'trial:%') AS own
         FROM amp_learners l WHERE ${theirs(1, 2)}
       ), started AS (
         INSERT INTO amp_learner_activity(learner_id,seen_at)
         SELECT id,now()-make_interval(secs=>$3/1000.0) FROM mine WHERE own
         ON CONFLICT(learner_id) DO NOTHING
       )
       SELECT own FROM mine`,
      [learnerId, accountId, HEARTBEAT_MAX_MS],
    )
  ).rows;
  if (!mine) return false;
  if (!mine.own) return true;
  const { rows } = await pool.query(
    `WITH live AS (
       SELECT l.id AS learner_id,amp_learner_zone(l.id) AS timezone,a.seen_at AS previous
       FROM amp_learners l JOIN amp_learner_activity a ON a.learner_id=l.id
       WHERE ${theirs(5, 6)}
       FOR UPDATE OF a
     ), ${HEARTBEAT_CREDIT}, touched AS (
       UPDATE amp_learner_activity a SET seen_at=now() FROM live WHERE a.learner_id=live.learner_id
     ), ${helpEventsCte(4)}, ${liveHeartbeatCte(4)}
     SELECT count(*)::int AS live FROM live`,
    [...params, learnerId, accountId],
  );
  return rows[0].live === 1;
}

export const dateSchema = z.iso.date();
export const rangeSchema = z
  .strictObject({ from: dateSchema, to: dateSchema })
  .refine(
    ({ from, to }) =>
      from <= to && Date.parse(to) - Date.parse(from) <= 400 * 86_400_000,
    "range",
  );
export const levelsQuerySchema = z.strictObject({ on: dateSchema.optional() });

/** Active students enrolled in a class today who still have a learner. */
export async function classRoster(
  pool: Pool,
  classId: string,
): Promise<RosterMember[]> {
  return (
    await pool.query(
      `SELECT p.id AS "personId",p.learner_id AS "learnerId"
       FROM amp_enrollments e
       JOIN amp_classes c ON c.id=e.class_id JOIN amp_orgs o ON o.id=c.org_id
       JOIN amp_people p ON p.id=e.person_id AND p.deleted_at IS NULL AND p.learner_id IS NOT NULL
       WHERE e.class_id=$1 AND e.role='student' AND ${activeToday("e", "o")}
       ORDER BY p.id`,
      [classId],
    )
  ).rows;
}
export async function studentRoster(
  pool: Pool,
  personId: string,
): Promise<RosterMember[]> {
  return (
    await pool.query(
      `SELECT id AS "personId",learner_id AS "learnerId" FROM amp_people
       WHERE id=$1 AND deleted_at IS NULL AND learner_id IS NOT NULL`,
      [personId],
    )
  ).rows;
}

/** Skill rollup rows and practice-time rows as one stream of facts. Active
 * time is practice time only (learning/practice-time.ts): time in a game,
 * the market or any other screen is not in these sums. */
const FACTS = `(
  SELECT learner_id,day,skill_id,attempts,correct,independent,assisted,review,review_independent,0::bigint AS active_ms
  FROM amp_skill_days WHERE learner_id=ANY($1::text[]) AND day BETWEEN $2::date AND $3::date
  UNION ALL
  SELECT learner_id,day,skill_id,0,0,0,0,0,0,active_ms
  FROM amp_active_days WHERE learner_id=ANY($1::text[]) AND day BETWEEN $2::date AND $3::date
    AND ${practiceSurfaceSql("surface")}
) f`;
const SUMS = `sum(f.attempts)::int AS problems,sum(f.correct)::int AS correct,sum(f.independent)::int AS independent,
  sum(f.assisted)::int AS assisted,sum(f.review)::int AS review,sum(f.review_independent)::int AS "reviewIndependent",
  round(sum(f.active_ms)/60000.0,1)::float8 AS "activeMinutes"`;
const ROSTER = "unnest($4::uuid[],$1::text[]) AS r(person_id,learner_id)";
const args = (roster: RosterMember[], { from, to }: DateRange) => [
  roster.map((m) => m.learnerId),
  from,
  to,
  roster.map((m) => m.personId),
];

export type ActivityTotals = {
  personId: string;
  problems: number;
  correct: number;
  independent: number;
  assisted: number;
  review: number;
  reviewIndependent: number;
  activeMinutes: number;
  daysActive: number;
  lastActive: string | null;
  /** Days with any activity, ever. */
  daysEver?: number;
};
/** Per-student totals over the range; students with no activity read zero.
 * `lastActive` and `daysEver` read every day, in or out of the range. */
export async function totals(
  pool: Pool,
  roster: RosterMember[],
  range: DateRange,
): Promise<ActivityTotals[]> {
  if (!roster.length) return [];
  return (
    await pool.query(
      `WITH sums AS (
         SELECT f.learner_id,${SUMS},count(DISTINCT f.day)::int AS days
         FROM ${FACTS} GROUP BY f.learner_id
       ), last AS (
         SELECT learner_id,max(day)::text AS last_day,count(DISTINCT day)::int AS days_ever FROM (
           SELECT learner_id,day FROM amp_skill_days WHERE learner_id=ANY($1::text[])
           UNION ALL SELECT learner_id,day FROM amp_active_days WHERE learner_id=ANY($1::text[])
             AND ${practiceSurfaceSql("surface")}
         ) d GROUP BY learner_id
       )
       SELECT r.person_id AS "personId",COALESCE(s.problems,0) AS problems,COALESCE(s.correct,0) AS correct,
         COALESCE(s.independent,0) AS independent,COALESCE(s.assisted,0) AS assisted,COALESCE(s.review,0) AS review,
         COALESCE(s."reviewIndependent",0) AS "reviewIndependent",COALESCE(s."activeMinutes",0) AS "activeMinutes",
         COALESCE(s.days,0) AS "daysActive",last.last_day AS "lastActive",
         COALESCE(last.days_ever,0) AS "daysEver"
       FROM ${ROSTER}
       LEFT JOIN sums s ON s.learner_id=r.learner_id LEFT JOIN last ON last.learner_id=r.learner_id
       ORDER BY r.person_id`,
      args(roster, range),
    )
  ).rows;
}

/** SQL: whether a learner has ever worked, an answer or practice time on
 * record. `learner` is an internal column name, never request input. */
export const hasWorkedSql = (learner: string) =>
  `(EXISTS(SELECT 1 FROM amp_skill_days w WHERE w.learner_id=${learner} AND w.attempts>0)
    OR EXISTS(SELECT 1 FROM amp_active_days w WHERE w.learner_id=${learner} AND w.active_ms>0
      AND ${practiceSurfaceSql("w.surface")}))`;
/** Which of these learners have ever worked (`hasWorkedSql`). */
export async function haveWorked(
  pool: Pool,
  learnerIds: readonly string[],
): Promise<Set<string>> {
  if (!learnerIds.length) return new Set();
  const { rows } = await pool.query(
    `SELECT r.id FROM unnest($1::text[]) AS r(id) WHERE ${hasWorkedSql("r.id")}`,
    [learnerIds],
  );
  return new Set(rows.map((row) => row.id as string));
}

export type ActivityDay = Omit<
  ActivityTotals,
  "daysActive" | "lastActive" | "daysEver"
> & {
  day: string;
};
export async function perDay(
  pool: Pool,
  roster: RosterMember[],
  range: DateRange,
): Promise<ActivityDay[]> {
  if (!roster.length) return [];
  return (
    await pool.query(
      `SELECT r.person_id AS "personId",f.day::text AS day,${SUMS}
       FROM ${FACTS} JOIN ${ROSTER} ON r.learner_id=f.learner_id
       GROUP BY r.person_id,f.day ORDER BY r.person_id,f.day`,
      args(roster, range),
    )
  ).rows;
}

export type ActivitySkill = Omit<ActivityDay, "day"> & { skillId: string };
/** Practice time with no skill (a lesson's page) reads under skill `""`. */
export async function perSkill(
  pool: Pool,
  roster: RosterMember[],
  range: DateRange,
): Promise<ActivitySkill[]> {
  if (!roster.length) return [];
  return (
    await pool.query(
      `SELECT r.person_id AS "personId",f.skill_id AS "skillId",${SUMS}
       FROM ${FACTS} JOIN ${ROSTER} ON r.learner_id=f.learner_id
       GROUP BY r.person_id,f.skill_id ORDER BY r.person_id,f.skill_id`,
      args(roster, range),
    )
  ).rows;
}

export type LevelEstimate = {
  level: number;
  sd: number;
  answered: number;
  independent: number;
  low?: number;
  high?: number;
};
export type LevelDay = {
  personId: string;
  day: string;
  policyVersion: string;
  overall: LevelEstimate;
  strands: Record<string, LevelEstimate>;
};
/** Each rostered student's level on the latest day at or before `on`, or the
 * latest stored when `on` is omitted. A day stored before any answer (a
 * batch served, nothing answered yet) is not a level: it is skipped, so a
 * student with no answers is absent, as one with none stored is (Q-201).
 * A practice-level reset starts the level again: the days before the last
 * reset by then are history, not where the learner is, so until they
 * answer again they are absent too (server/practice-settings.ts). */
export async function levels(
  pool: Pool,
  roster: RosterMember[],
  on?: string,
): Promise<LevelDay[]> {
  if (!roster.length) return [];
  const rows = (
    await pool.query(
      `SELECT r.person_id AS "personId",d.day::text AS day,
         d.policy_version AS "policyVersion",d.frontier
       FROM unnest($3::uuid[],$1::text[]) AS r(person_id,learner_id)
       CROSS JOIN LATERAL (SELECT day,policy_version,frontier FROM amp_level_days
         WHERE learner_id=r.learner_id AND ($2::date IS NULL OR day<=$2::date)
           AND (overall_answered IS NULL OR overall_answered>0)
           AND day>=COALESCE((SELECT max((c.created_at AT TIME ZONE amp_learner_zone(c.learner_id))::date)
             FROM amp_practice_changes c WHERE c.learner_id=r.learner_id AND c.change->>'kind'='reset'
               AND ($2::date IS NULL OR (c.created_at AT TIME ZONE amp_learner_zone(c.learner_id))::date<=$2::date)),
             '-infinity'::date)
         ORDER BY day DESC LIMIT 1) d
       ORDER BY r.person_id`,
      [
        roster.map((m) => m.learnerId),
        on ?? null,
        roster.map((m) => m.personId),
      ],
    )
  ).rows;
  return rows.map(({ frontier, ...rest }) => ({
    ...rest,
    overall: frontier.overall,
    strands: frontier.strands,
  }));
}
