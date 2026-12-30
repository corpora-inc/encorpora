import type { Pool } from "pg";
import { FIRST_RESULT_ANSWERS } from "../learning/first-result.js";
import { FREE_ONLINE_PROBLEMS } from "../learning/free-allowance.js";
import {
  DEFAULT_STAGES,
  TEMPLATE_VERSIONS,
  VARIANT_TEMPLATES,
  type FollowupSwitch,
  type TemplateVariant,
} from "./contracts.js";
import {
  LAST_ACTIVITY,
  LEARNER_LAST_STEP,
  PURCHASED,
  STUDY_ONLY,
} from "./audience.js";
import { MAIL_GAP, lastMail } from "./ledger.js";

/*
 * Queues the automatic mail that is due (docs/parent-signup.md, "Automatic
 * mail"). Runs in the follow-up job, a separate pod, before delivery: one
 * bounded statement per stage that is switched on (`followupStages`), no
 * work in a request and no trigger on answers. A stage that is off queues
 * nothing.
 *
 * Every row carries its template version and a `send_by` deadline. The
 * planner only queues a moment that is recent (a welcome ready within 6
 * hours, a nudge due within 3, a first result, a progress note or a
 * finished free start within 24), so turning sending or a stage on never
 * reaches back to accounts from before. Whether a row may go to its
 * account is the worker's question, asked again right before it sends.
 *
 * A row whose person had a message from us inside the window (ledger.ts) is
 * queued to be available when the window has passed; its `send_by` stays the
 * moment's own. The worker holds the rule again under the address's lock.
 */

/** When a row queued for `due` may first be claimed: not before the window
 * after the person's last message. */
const AVAILABLE = (due: string) => `greatest(${due},mail.last_at+${MAIL_GAP})`;

/** A learner whose answers count: the account's own, not a practice profile. */
const REAL_LEARNER = `l.deleted_at IS NULL AND NOT l.simulation`;

/** No more mail to an account whose mail bounced or drew a complaint
 * (readback.ts). */
const DELIVERABLE = (account: string) =>
  `NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox b WHERE b.user_id=${account}
    AND b.delivery_status IN ('bounced','complained'))`;

/** Answers for the first-result note: the first session ends on a result at
 * its `FIRST_RESULT_ANSWERS`th answer (learning/first-result.ts, shared with
 * the web app's result); a session of 5 or more that has gone quiet for 30
 * minutes also counts. */
export const FIRST_RESULT_MIN_ANSWERS = 5;

/** The progress note's moment on the free meter: half the free problems
 * (`FREE_ONLINE_PROBLEMS`, learning/free-allowance.ts). */
export const PROGRESS_STEPS = FREE_ONLINE_PROBLEMS / 2;

/** The steps on learner `l`'s free meter (SQL, one `at` column): answers in
 * the app and skips, never a workbook's results, which spend nothing. The
 * same steps `free_online_used` counts and the checkpoints read
 * (server/repository.ts `checkpoint`). A plain constant, so the source
 * guards read the whole query. */
const METER_STEPS = `(
  SELECT a.created_at AS at FROM amp_attempts a
   WHERE a.learner_id=l.id AND a.outcome->>'evidenceSource' IS DISTINCT FROM 'paper'
  UNION ALL
  SELECT (i.content->>'skippedAt')::timestamptz FROM amp_instances i
   WHERE i.learner_id=l.id AND (i.content->>'skipped')::boolean AND i.content->>'skippedAt' IS NOT NULL)`;

const none = { rowCount: 0 };

/** The variants that may take their stage's place: switched on, and their
 * words approved. Both are asked here, not only when a row sends, so an
 * unapproved variant leaves its stage exactly as it was instead of queuing
 * a row that could only stop. Nothing is read with every variant off. */
async function liveVariants(pool: Pool, stages: readonly FollowupSwitch[]) {
  const on = (Object.keys(VARIANT_TEMPLATES) as TemplateVariant[]).filter(
    (variant) => stages.includes(variant),
  );
  if (!on.length) return new Set<TemplateVariant>();
  const approved = (
    await pool.query<{ template_version: string }>(
      "SELECT template_version FROM amp_mail_template_approvals WHERE template_version=ANY($1::text[])",
      [on.map((variant) => VARIANT_TEMPLATES[variant].version)],
    )
  ).rows.map((row) => row.template_version);
  return new Set(
    on.filter((variant) =>
      approved.includes(VARIANT_TEMPLATES[variant].version),
    ),
  );
}

/** The next-day note's moment: this long after a learner's last answer (or
 * skip) of their first day, the 24 hours from their first answer. */
export const NEXT_DAY_HOURS = 23;
/** Who the next-day note is for: everyone but tutors, teachers and schools,
 * who keep the nudge (SQL, an account id expression). */
const NEXT_DAY_READER = (account: string) =>
  `COALESCE((SELECT f.persona FROM amp_first_runs f WHERE f.account_id=${account}),
     (SELECT m.persona FROM amp_activation_milestones m WHERE m.account_id=${account} AND m.step='persona_chosen'),
     'none') NOT IN ('tutor','teacher','school')`;

/** The next-day note, once per account and in the nudge's row: due
 * `NEXT_DAY_HOURS` after the account's newest step, when the learner who
 * took it is still inside their first day. The moment (`moment_at`) is that
 * step: one after it stops the row. A held-out account is queued the same
 * way and stopped where the note would leave (holdout.ts). */
const planNextDay = (pool: Pool) =>
  pool.query(
    `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,learner_id,available_at,send_by,moment_at)
     SELECT gen_random_uuid(),x.user_id,'nudge',$1,x.learner_id,${AVAILABLE("x.due")},x.due+interval '3 hours',x.last_at
     FROM (
       SELECT p.user_id,p.email,n.learner_id,n.last_at,n.last_at+interval '${NEXT_DAY_HOURS} hours' AS due
       FROM amp_parent_followups p
       JOIN amp_acquisition_contacts c USING(user_id)
       CROSS JOIN LATERAL (
         SELECT l.id AS learner_id,${LEARNER_LAST_STEP("l.id")} AS last_at,
           (SELECT a.created_at FROM amp_attempts a WHERE a.learner_id=l.id ORDER BY a.created_at LIMIT 1) AS first_at
         FROM amp_learners l WHERE l.account_id='amp|'||p.user_id AND ${REAL_LEARNER}
         ORDER BY 2 DESC NULLS LAST LIMIT 1
       ) n
       WHERE p.verified_at IS NOT NULL AND p.unsubscribed_at IS NULL
         AND n.first_at IS NOT NULL AND n.last_at<n.first_at+interval '24 hours'
         AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=p.user_id AND o.stage='nudge')
         AND ${NEXT_DAY_READER("'amp|'||p.user_id")}
         AND ${DELIVERABLE("p.user_id")}
     ) x
     CROSS JOIN LATERAL ${lastMail("x.user_id", "x.email")} mail
     WHERE x.due<=now() AND x.due>now()-interval '3 hours'
     ON CONFLICT (user_id,stage) DO NOTHING`,
    [VARIANT_TEMPLATES.next_day.version],
  );

export async function planFollowups(
  pool: Pool,
  {
    stages = DEFAULT_STAGES,
  }: {
    /** The stages switched on: the job passes `followupStages(env)`. */
    stages?: readonly FollowupSwitch[];
  } = {},
) {
  const on = (stage: FollowupSwitch) => stages.includes(stage);
  const variants = await liveVariants(pool, stages);
  const studyWelcome = variants.has("welcome_study");
  const nextDayNote = variants.has("next_day");
  // Welcome: when the first run is done, or 10 minutes after "What brings you
  // to AMP?" was answered, or 30 minutes after verification for an account
  // that never answered. Never after a welcome of any kind, hand-sent or not.
  const welcome = !on("welcome")
    ? none
    : await pool.query(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by)
     SELECT gen_random_uuid(),p.user_id,'welcome',${studyWelcome ? `CASE WHEN ${STUDY_ONLY("'amp|'||p.user_id")} THEN $2::text ELSE $1::text END` : "$1"},${AVAILABLE("r.ready_at")},r.ready_at+interval '6 hours'
     FROM amp_parent_followups p
     JOIN amp_acquisition_contacts c USING(user_id)
     JOIN amp_auth_users u ON u.id=p.user_id AND u."emailVerified"
     LEFT JOIN amp_first_runs f ON f.account_id='amp|'||p.user_id
     CROSS JOIN LATERAL (SELECT greatest(p.verified_at,
       COALESCE(f.done_at,f.updated_at+interval '10 minutes',p.verified_at+interval '30 minutes')) AS ready_at) r
     CROSS JOIN LATERAL ${lastMail("p.user_id", "p.email")} mail
     WHERE p.verified_at IS NOT NULL AND p.unsubscribed_at IS NULL
       AND r.ready_at<=now() AND r.ready_at>now()-interval '6 hours'
       AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=p.user_id AND o.stage='welcome')
       AND NOT EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE m.user_id=p.user_id AND m.intent_key='welcome')
       AND ${DELIVERABLE("p.user_id")}
     ON CONFLICT (user_id,stage) DO NOTHING`,
        [
          TEMPLATE_VERSIONS.welcome,
          ...(studyWelcome ? [VARIANT_TEMPLATES.welcome_study.version] : []),
        ],
      );
  // Nudge: once, 23 hours after the last answer, or after the automatic
  // welcome when nothing was answered, while the account's learners have
  // fewer answers than a first result.
  const nudge = !on("nudge")
    ? none
    : await pool.query(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by)
     SELECT gen_random_uuid(),x.user_id,'nudge',$1,${AVAILABLE("x.due")},x.due+interval '3 hours'
     FROM (
       SELECT w.user_id,wp.email,greatest(w.accepted_at,COALESCE(a.last_at,w.accepted_at))+interval '23 hours' AS due,
         COALESCE(a.answers,0) AS answers
       FROM amp_parent_followup_outbox w
       JOIN amp_parent_followups wp ON wp.user_id=w.user_id
       LEFT JOIN LATERAL (
         SELECT max(t.created_at) AS last_at,count(*)::int AS answers
         FROM amp_learners l JOIN amp_attempts t ON t.learner_id=l.id
         WHERE l.account_id='amp|'||w.user_id AND ${REAL_LEARNER}
       ) a ON true
       WHERE w.stage='welcome' AND w.accepted_at IS NOT NULL AND w.template_version IS NOT NULL
         AND w.accepted_at>now()-interval '14 days'
         AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=w.user_id AND o.stage IN ('nudge','first_result'))
         AND ${DELIVERABLE("w.user_id")}
     ) x
     CROSS JOIN LATERAL ${lastMail("x.user_id", "x.email")} mail
     WHERE x.answers<$2 AND x.due<=now() AND x.due>now()-interval '3 hours'${nextDayNote ? ` AND (x.answers=0 OR NOT ${NEXT_DAY_READER("'amp|'||x.user_id")})` : ""}
     ON CONFLICT (user_id,stage) DO NOTHING`,
        [TEMPLATE_VERSIONS.nudge, FIRST_RESULT_MIN_ANSWERS],
      );
  const nextDay = nextDayNote ? await planNextDay(pool) : null;
  // First result: the moment a real learner of the account reaches the 8th
  // answer, or 30 quiet minutes after a first session of 5 to 7. Once per
  // account, about the first learner to get there.
  const firstResult = !on("first_result")
    ? none
    : await pool.query(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,learner_id,available_at,send_by)
     SELECT gen_random_uuid(),x.user_id,'first_result',$1,x.learner_id,${AVAILABLE("x.at")},x.at+interval '24 hours'
     FROM (
       SELECT DISTINCT ON (p.user_id) p.user_id,p.email,l.id AS learner_id,s.at
       FROM amp_parent_followups p
       JOIN amp_acquisition_contacts c USING(user_id)
       JOIN amp_learners l ON l.account_id='amp|'||p.user_id AND ${REAL_LEARNER}
       CROSS JOIN LATERAL (
         SELECT CASE
           WHEN count(*)>=$2 THEN (array_agg(t.created_at ORDER BY t.created_at))[$2]
           WHEN count(*)>=$3 AND max(t.created_at)<=now()-interval '30 minutes'
             THEN max(t.created_at)+interval '30 minutes'
         END AS at
         FROM (SELECT created_at FROM amp_attempts a WHERE a.learner_id=l.id ORDER BY created_at LIMIT $2) t
       ) s
       WHERE p.unsubscribed_at IS NULL AND s.at IS NOT NULL
         AND s.at<=now() AND s.at>now()-interval '24 hours'
         AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=p.user_id AND o.stage='first_result')
         AND ${DELIVERABLE("p.user_id")}
       ORDER BY p.user_id,s.at
     ) x
     CROSS JOIN LATERAL ${lastMail("x.user_id", "x.email")} mail
     ON CONFLICT (user_id,stage) DO NOTHING`,
        [
          TEMPLATE_VERSIONS.first_result,
          FIRST_RESULT_ANSWERS,
          FIRST_RESULT_MIN_ANSWERS,
        ],
      );
  // Progress: the moment a real learner of the account's free meter reaches
  // half the free problems (its `PROGRESS_STEPS`th step, with the meter there
  // too). Once per account, about the first learner to get there.
  const progress = !on("progress")
    ? none
    : await pool.query(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,learner_id,available_at,send_by)
     SELECT gen_random_uuid(),x.user_id,'progress',$1,x.learner_id,${AVAILABLE("x.at")},x.at+interval '24 hours'
     FROM (
       SELECT DISTINCT ON (p.user_id) p.user_id,p.email,l.id AS learner_id,s.at
       FROM amp_parent_followups p
       JOIN amp_acquisition_contacts c USING(user_id)
       JOIN amp_learners l ON l.account_id='amp|'||p.user_id AND ${REAL_LEARNER} AND l.free_online_used>=$2
       CROSS JOIN LATERAL (
         SELECT (array_agg(t.at ORDER BY t.at))[$2] AS at
         FROM (SELECT m.at FROM ${METER_STEPS} m ORDER BY m.at LIMIT $2) t
       ) s
       WHERE p.unsubscribed_at IS NULL
         AND s.at IS NOT NULL AND s.at<=now() AND s.at>now()-interval '24 hours'
         AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=p.user_id AND o.stage='progress')
         AND ${DELIVERABLE("p.user_id")}
       ORDER BY p.user_id,s.at
     ) x
     CROSS JOIN LATERAL ${lastMail("x.user_id", "x.email")} mail
     ON CONFLICT (user_id,stage) DO NOTHING`,
        [TEMPLATE_VERSIONS.progress, PROGRESS_STEPS],
      );
  // Free start finished: a real learner of the account has used every free
  // problem (the free meter, `free_online_used`, counts answers in the app
  // and skips; learning/free-allowance.ts). The moment is the last step on
  // the meter: practice pauses there until a plan starts. Never an account
  // with paid or granted access. Once per account, about the first learner.
  const trialEnd = !on("trial_end")
    ? none
    : await pool.query(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,learner_id,available_at,send_by)
     SELECT gen_random_uuid(),x.user_id,'trial_end',$1,x.learner_id,${AVAILABLE("x.at")},x.at+interval '24 hours'
     FROM (
       SELECT DISTINCT ON (p.user_id) p.user_id,p.email,l.id AS learner_id,s.at
       FROM amp_parent_followups p
       JOIN amp_acquisition_contacts c USING(user_id)
       JOIN amp_learners l ON l.account_id='amp|'||p.user_id AND ${REAL_LEARNER} AND l.free_online_used>=$2
       CROSS JOIN LATERAL (
         SELECT max(m.at) AS at FROM ${METER_STEPS} m
       ) s
       WHERE p.unsubscribed_at IS NULL
         AND s.at IS NOT NULL AND s.at<=now() AND s.at>now()-interval '24 hours'
         AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=p.user_id AND o.stage='trial_end')
         AND NOT ${PURCHASED("'amp|'||p.user_id")}
         AND ${DELIVERABLE("p.user_id")}
       ORDER BY p.user_id,s.at
     ) x
     CROSS JOIN LATERAL ${lastMail("x.user_id", "x.email")} mail
     ON CONFLICT (user_id,stage) DO NOTHING`,
        [TEMPLATE_VERSIONS.trial_end, FREE_ONLINE_PROBLEMS],
      );
  return {
    welcome: welcome.rowCount ?? 0,
    nudge: nudge.rowCount ?? 0,
    ...(nextDay ? { nextDay: nextDay.rowCount ?? 0 } : {}),
    firstResult: firstResult.rowCount ?? 0,
    progress: progress.rowCount ?? 0,
    trialEnd: trialEnd.rowCount ?? 0,
  };
}

/** How long a learner's account is quiet before each reminder: the
 * come-back note at 3 days, the workbook note at 7 (docs/parent-signup.md,
 * "Reminders"). The note after a finished free start comes 3 days after the
 * free-start-finished note was sent. */
export const COME_BACK_HOURS = 72;
export const QUIET_WORKBOOK_HOURS = 7 * 24;
export const AFTER_TRIAL_HOURS = 72;

/** The quiet reminders (`come_back`, `quiet_workbook`), in one statement
 * for both: each due its hours ($3, by stage $1) after the account's last
 * answer (any of its real learners, in the app or entered from a workbook,
 * or a skip), about the most recently active learner who has reached a
 * first result and still has free problems; never an account with paid or
 * granted access. The moment (`moment_at`) is that last answer: one after
 * it stops the row (worker.ts).
 *
 * The account's last answer is read once per run, and only for accounts
 * that could still get one of the stages: subscribed, reachable, never
 * paid, with a learner who has free problems left and a row still to come.
 * Each read is a few index probes per learner (audience.ts
 * `LAST_ACTIVITY`), so the statement never scans answers.
 *
 * With `study` (the `study_reminders` switch) an account whose only access
 * is the AMP study is read too: its practice never pauses, so neither what
 * it used of the free problems nor its access holds it back. */
const quietPlan = (study: boolean) => {
  const prospect = `EXISTS(SELECT 1 FROM amp_learners l WHERE l.account_id='amp|'||p.user_id AND ${REAL_LEARNER} AND l.free_online_used<$4)
         AND NOT ${PURCHASED("'amp|'||p.user_id")}`;
  const member = STUDY_ONLY("'amp|'||p.user_id");
  return `WITH acct AS MATERIALIZED (
       SELECT p.user_id,p.email,${LAST_ACTIVITY("'amp|'||p.user_id")} AS last_at${study ? `,${member} AS study` : ""}
       FROM amp_parent_followups p
       JOIN amp_acquisition_contacts c USING(user_id)
       WHERE p.unsubscribed_at IS NULL
         AND EXISTS(SELECT 1 FROM unnest($1::text[]) s(stage)
           WHERE NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=p.user_id AND o.stage=s.stage))
         AND ${study ? `(${member} OR (${prospect}))` : prospect}
         AND ${DELIVERABLE("p.user_id")}
     ), due AS (
       SELECT acct.user_id,acct.email,acct.last_at,${study ? "acct.study," : ""}s.stage,s.version,
         acct.last_at+make_interval(hours=>s.hours) AS due
       FROM acct CROSS JOIN unnest($1::text[],$2::text[],$3::int[]) AS s(stage,version,hours)
       WHERE acct.last_at+make_interval(hours=>s.hours)<=now()
         AND acct.last_at+make_interval(hours=>s.hours)>now()-interval '24 hours'
         AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=acct.user_id AND o.stage=s.stage)
     )
     INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,learner_id,available_at,send_by,moment_at)
     SELECT gen_random_uuid(),d.user_id,d.stage,d.version,x.learner_id,${AVAILABLE("d.due")},d.due+interval '24 hours',d.last_at
     FROM due d
     CROSS JOIN LATERAL (
       SELECT l.id AS learner_id FROM amp_learners l
       WHERE l.account_id='amp|'||d.user_id AND ${REAL_LEARNER} AND ${study ? "(d.study OR l.free_online_used<$4)" : "l.free_online_used<$4"}
         AND EXISTS(SELECT 1 FROM amp_attempts a WHERE a.learner_id=l.id
           ORDER BY a.created_at DESC OFFSET ($5::int-1) LIMIT 1)
       ORDER BY ${LEARNER_LAST_STEP("l.id")} DESC NULLS LAST LIMIT 1
     ) x
     CROSS JOIN LATERAL ${lastMail("d.user_id", "d.email")} mail
     ON CONFLICT (user_id,stage) DO NOTHING
     RETURNING stage`;
};
export const QUIET_PLAN = quietPlan(false);
export const QUIET_PLAN_WITH_STUDY = quietPlan(true);

const QUIET_STAGES = [
  ["come_back", COME_BACK_HOURS],
  ["quiet_workbook", QUIET_WORKBOOK_HOURS],
] as const;
/** `QUIET_PLAN`'s values for the quiet stages switched on. */
export const quietPlanValues = (
  stages: readonly (typeof QUIET_STAGES)[number][0][],
) => {
  const on = QUIET_STAGES.filter(([stage]) => stages.includes(stage));
  return [
    on.map(([stage]) => stage),
    on.map(([stage]) => TEMPLATE_VERSIONS[stage]),
    on.map(([, hours]) => hours),
    FREE_ONLINE_PROBLEMS,
    FIRST_RESULT_MIN_ANSWERS,
  ];
};

/**
 * Queues the reminders that are due, each only while switched on: the
 * come-back note (3 quiet days), the workbook note (7 quiet days) and the
 * note after a finished free start (3 days after it was sent). Separate from
 * `planFollowups`, whose statements and counts stay as they were; the job
 * runs both. Like the others, only a recent moment (within 24 hours) is
 * queued, so switching one on never reaches back.
 */
export async function planReminders(
  pool: Pool,
  {
    stages = DEFAULT_STAGES,
  }: {
    stages?: readonly FollowupSwitch[];
  } = {},
) {
  const on = (stage: FollowupSwitch) => stages.includes(stage);
  const quiet = QUIET_STAGES.filter(([stage]) => on(stage));
  const queued = quiet.length
    ? (
        await pool.query<{ stage: string }>(
          on("study_reminders") ? QUIET_PLAN_WITH_STUDY : QUIET_PLAN,
          quietPlanValues(quiet.map(([stage]) => stage)),
        )
      ).rows
    : [];
  const queuedFor = (stage: string) =>
    queued.filter((row) => row.stage === stage).length;
  // After the free start: 3 days after the free-start-finished note was
  // accepted, about its learner; never an account with paid or granted
  // access. The moment is that send: a hand message after it stops the row.
  const afterTrial = !on("after_trial")
    ? none
    : await pool.query(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,learner_id,available_at,send_by,moment_at)
     SELECT gen_random_uuid(),x.user_id,'after_trial',$1,x.learner_id,${AVAILABLE("x.due")},x.due+interval '24 hours',x.sent_at
     FROM (
       SELECT t.user_id,p.email,t.learner_id,t.accepted_at AS sent_at,
         t.accepted_at+interval '${AFTER_TRIAL_HOURS} hours' AS due
       FROM amp_parent_followup_outbox t
       JOIN amp_parent_followups p ON p.user_id=t.user_id
       WHERE t.stage='trial_end' AND t.accepted_at IS NOT NULL AND t.template_version IS NOT NULL
         AND t.accepted_at<=now()-interval '${AFTER_TRIAL_HOURS} hours'
         AND t.accepted_at>now()-interval '${AFTER_TRIAL_HOURS + 24} hours'
         AND p.unsubscribed_at IS NULL
         AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox o WHERE o.user_id=t.user_id AND o.stage='after_trial')
         AND NOT ${PURCHASED("'amp|'||t.user_id")}
         AND ${DELIVERABLE("t.user_id")}
     ) x
     CROSS JOIN LATERAL ${lastMail("x.user_id", "x.email")} mail
     WHERE x.due<=now() AND x.due>now()-interval '24 hours'
     ON CONFLICT (user_id,stage) DO NOTHING`,
        [TEMPLATE_VERSIONS.after_trial],
      );
  return {
    comeBack: queuedFor("come_back"),
    quietWorkbook: queuedFor("quiet_workbook"),
    afterTrial: afterTrial.rowCount ?? 0,
  };
}

/** Versions a change of words replaced, each under the stage its rows are
 * queued as. `carryForward` moves their queued rows on. Delete an entry once
 * no such row can exist, a week after the release that carried it:
 * `first_result` and `come_back` came with the closing line (first-result-v3,
 * come-back-v2: the old words and one new line; #3303, 2026-12-29);
 * `welcome`, the study member's welcome, with how a place is kept
 * (welcome-study-v2: the old words and two new sentences). */
const CARRIED_FORWARD = [
  ["first_result", "first-result-v2", TEMPLATE_VERSIONS.first_result],
  ["come_back", "come-back-v1", TEMPLATE_VERSIONS.come_back],
  ["welcome", "welcome-study-v1", VARIANT_TEMPLATES.welcome_study.version],
] as const;

/** A row nothing was composed or dispatched for takes the version that
 * replaced its own; left under the old one it would stop `retired`, and one
 * row per account and stage means the note would never go. A leased row
 * keeps its version: its words are stored in `payload`. */
const carryForward = (pool: Pool) =>
  pool.query(
    `UPDATE amp_parent_followup_outbox o SET template_version=moved.to_version
     FROM unnest($1::text[],$2::text[],$3::text[]) AS moved(stage,from_version,to_version)
     WHERE o.stage=moved.stage AND o.template_version=moved.from_version
       AND o.payload IS NULL AND o.attempts=0 AND o.accepted_at IS NULL AND o.stopped_at IS NULL`,
    [
      CARRIED_FORWARD.map(([stage]) => stage),
      CARRIED_FORWARD.map(([, from]) => from),
      CARRIED_FORWARD.map(([, , to]) => to),
    ],
  );

/**
 * The job's planning (scripts/parent-followup.ts): every switched-on
 * stage's due rows. The reminders are planned last and apart: a failure
 * there is logged with its error and reported in `remindersFailed`, and
 * never stops the other stages' planning or the delivery after it. The
 * job still ends non-zero so the failure shows.
 */
export async function planDue(
  pool: Pool,
  {
    stages = DEFAULT_STAGES,
    log = (line: string) => console.error(line),
    reminders = planReminders,
  }: {
    stages?: readonly FollowupSwitch[];
    log?: (line: string) => void;
    /** The reminders' planning; a test may replace it. */
    reminders?: typeof planReminders;
  } = {},
) {
  // Before anything is queued or, after this returns, delivered.
  await carryForward(pool);
  const planned = await planFollowups(pool, { stages });
  try {
    return {
      planned: { ...planned, ...(await reminders(pool, { stages })) },
      remindersFailed: null,
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    log(
      JSON.stringify({
        event: "parent-followup-reminders-failed",
        severity: "ERROR",
        error: name,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
    return { planned, remindersFailed: name };
  }
}
