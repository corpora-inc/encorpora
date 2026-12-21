/** Who gets an issue of AMP Weekly, asked in one place: when the issue is
 * queued, again before each send (delivery.ts), and for the operator's count
 * (docs/weekly-mail.md, "Who gets it"). */
import type { Pool } from "pg";
import { MAIL_GAP, lastMail } from "../ledger.js";
import { POSSIBLY_A_CHILD, WEEKLY_PREFIX } from "../contracts.js";

/** An account's first weekly is the one after its welcome, and not within
 * this many days of it. */
export const WELCOME_GAP_DAYS = 3;

/** An account `s` with the address of the account asked about. */
const SAME_ADDRESS = "lower(s.email)=lower(p.email)";

/** The automatic welcome is queued, or the account was verified inside the
 * planner's window for one (planner.ts, 6 hours) and has had none. */
const WELCOME_TO_COME = `(EXISTS(SELECT 1 FROM amp_parent_followup_outbox w WHERE w.user_id=u.id AND w.stage='welcome'
      AND w.accepted_at IS NULL AND w.stopped_at IS NULL)
    OR (p.verified_at>now()-interval '6 hours'
      AND NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox w WHERE w.user_id=u.id AND w.stage='welcome')
      AND NOT EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE m.user_id=u.id AND m.intent_key='welcome')))`;

/**
 * Why an account does not get the issue `key` (an SQL expression), or null
 * when it does. The query around it names the account `u`
 * (amp_auth_users), its follow-up `p`, its contact `c` and its
 * classification `k`, each of the last three left-joined. `ownRow` is the
 * outbox row asking, whose own claim in the ledger is not another send of the
 * issue.
 *
 * - Someone who replied to us still gets it: a letter to everyone, not a
 *   note about their account (the automatic notes stop there).
 * - The automatic notes' `possibly-a-child` stop (contracts.ts) is not asked
 *   here, as it was not of an issue sent by hand; `weeklyCount` says how many
 *   it is.
 * - `friends_family` and `school_staff` accounts get it; `internal` ones and
 *   our own domains do not. A hold that says "Family member" keeps the
 *   automatic notes from an account; classified `friends_family`, it still
 *   gets the weekly.
 * - A student rostered through a school org uses AMP as a school service:
 *   California SOPIPA, Bus. & Prof. Code 22584(b)(1), as in worker.ts
 *   `stopReason`.
 * - An opt-out, a suppression, a bounce and a recent welcome are the
 *   address's, not the account's: two accounts whose addresses differ only
 *   in case are one person (an opt-out binds the recipient's address:
 *   CAN-SPAM, 15 U.S.C. 7704(a)(4)(A)).
 * - The issue counts as sent when any record of it exists for the account, a
 *   hand send's reservation included, or when the same address had it, or may
 *   have had it, through another account: a copy once offered to the provider
 *   counts even if its answer was never known.
 * - A message in the last 4 hours is no hold: the row waits (ledger.ts).
 */
export const WEEKLY_HOLD = (key: string, ownRow?: string) => `CASE
  WHEN u."emailVerified" IS NOT TRUE THEN 'email-unverified'
  WHEN p.user_id IS NULL OR c.user_id IS NULL THEN 'no-contact'
  WHEN NOT p.newsletter OR EXISTS(SELECT 1 FROM amp_parent_followups s WHERE ${SAME_ADDRESS}
    AND s.unsubscribed_at IS NOT NULL) THEN 'unsubscribed'
  WHEN EXISTS(SELECT 1 FROM amp_parent_followups s JOIN amp_acquisition_contacts sc ON sc.user_id=s.user_id
    WHERE ${SAME_ADDRESS} AND sc.suppressed_at IS NOT NULL) THEN 'suppressed'
  WHEN EXISTS(SELECT 1 FROM amp_parent_followups s JOIN amp_parent_followup_outbox b ON b.user_id=s.user_id
    WHERE ${SAME_ADDRESS} AND b.delivery_status IN ('bounced','complained')) THEN 'undeliverable'
  WHEN c.hold_reason IS NOT NULL
    AND NOT (k.category IS NOT DISTINCT FROM 'friends_family' AND c.hold_reason LIKE 'Family member%') THEN 'held'
  WHEN k.category='internal' OR lower(u.email) ~ '@(corpora[.]inc|free2z[.]com)$' THEN 'internal'
  WHEN p.email<>u.email THEN 'email-changed'
  WHEN EXISTS(SELECT 1 FROM amp_people pe JOIN amp_org_roles r ON r.person_id=pe.id AND r.role='student'
    WHERE pe.account_id='amp|'||u.id) THEN 'student'
  WHEN EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE m.intent_key=${key}
    AND (m.user_id=u.id OR (m.recipient=lower(p.email) AND m.status IN ('sending','sent')))
    ${ownRow ? `AND (m.outbox_id IS NULL OR m.outbox_id<>${ownRow})` : ""}) THEN 'already-sent'
  WHEN EXISTS(SELECT 1 FROM amp_parent_followups s JOIN amp_parent_followup_outbox b ON b.user_id=s.user_id
    WHERE ${SAME_ADDRESS} AND s.user_id<>u.id AND b.stage=${key} AND b.first_dispatch_at IS NOT NULL) THEN 'already-sent'
  WHEN EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE (m.user_id=u.id OR m.recipient=lower(p.email))
    AND m.intent_key='welcome' AND m.status='sent' AND m.sent_at>now()-interval '${WELCOME_GAP_DAYS} days') THEN 'welcomed-recently'
  WHEN ${WELCOME_TO_COME} THEN 'welcome-first'
END`;

/** Queues an issue for everyone who gets it, in one statement: all of them
 * or none, and never a second time, so the audience is fixed at the moment
 * the issue goes. A person who had a message in the last 4 hours is queued
 * for when that window has passed. Whoever had a weekly with this subject
 * already is left out: it is the same issue under another date. */
export async function queueWeekly(
  pool: Pool,
  {
    key,
    template,
    sendAt,
    sendBy,
    subject,
  }: {
    key: string;
    template: string;
    sendAt: Date;
    sendBy: Date;
    subject: string;
  },
) {
  const queued = await pool.query(
    `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by)
     SELECT gen_random_uuid(),u.id,$1,$2,greatest($3::timestamptz,mail.last_at+${MAIL_GAP}),$4
     FROM amp_auth_users u
     LEFT JOIN amp_parent_followups p ON p.user_id=u.id
     LEFT JOIN amp_acquisition_contacts c ON c.user_id=u.id
     LEFT JOIN amp_account_classifications k ON k.user_id=u.id
     CROSS JOIN LATERAL ${lastMail("u.id", "p.email")} mail
     WHERE NOT EXISTS(SELECT 1 FROM amp_parent_followup_outbox q WHERE q.stage=$1)
       AND ${WEEKLY_HOLD("$1")} IS NULL
       AND NOT EXISTS(SELECT 1 FROM amp_acquisition_messages m WHERE (m.user_id=u.id OR m.recipient=lower(p.email))
         AND m.intent_key LIKE '${WEEKLY_PREFIX}%' AND m.subject=$5 AND m.status IN ('sending','sent'))
     ON CONFLICT (user_id,stage) DO NOTHING`,
    [key, template, sendAt, sendBy, subject],
  );
  return queued.rowCount ?? 0;
}

export interface WeeklyCount {
  issue: string;
  /** Who would get it now, and of those, who would first wait out a message
   * from the last 4 hours, who once replied to us, and who the automatic
   * notes hold as `possibly-a-child`. */
  send: number;
  waiting: number;
  replied: number;
  possiblyAChild: number;
  /** Copies by what differs in them: the funds program, and whether the
   * account has answered a problem. */
  copies: Record<string, number>;
  /** Who would not, by reason. */
  held: Record<string, number>;
}

/** The operator's dry count, as of now: numbers only, read only. */
export async function weeklyCount(
  pool: Pool,
  date: string,
): Promise<WeeklyCount> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error("Name the issue by its date: 2026-01-06");
  const issue = `${WEEKLY_PREFIX}${date}`;
  const db = await pool.connect();
  try {
    await db.query("BEGIN READ ONLY");
    const rows = (
      await db.query<{
        hold: string | null;
        waiting: boolean;
        replied: boolean;
        child: boolean;
        program: string | null;
        answered: boolean;
        n: number;
      }>(
        `SELECT x.hold,x.waiting,x.replied,x.child,x.program,x.answered,count(*)::int AS n FROM (
           SELECT ${WEEKLY_HOLD("$1")} AS hold,mail.last_at IS NOT NULL AS waiting,
             EXISTS(SELECT 1 FROM amp_acquisition_contact_events e WHERE e.user_id=u.id AND e.kind='reply') AS replied,
             ${POSSIBLY_A_CHILD("'amp|'||u.id")} AS child,
             (SELECT g.program FROM amp_account_programs g WHERE g.account_id='amp|'||u.id) AS program,
             EXISTS(SELECT 1 FROM amp_learners l JOIN amp_attempts t ON t.learner_id=l.id
               WHERE l.account_id='amp|'||u.id AND l.deleted_at IS NULL AND NOT l.simulation) AS answered
           FROM amp_auth_users u
           LEFT JOIN amp_parent_followups p ON p.user_id=u.id
           LEFT JOIN amp_acquisition_contacts c ON c.user_id=u.id
           LEFT JOIN amp_account_classifications k ON k.user_id=u.id
           CROSS JOIN LATERAL ${lastMail("u.id", "p.email")} mail
         ) x GROUP BY 1,2,3,4,5,6`,
        [issue],
      )
    ).rows;
    await db.query("COMMIT");
    const count: WeeklyCount = {
      issue,
      send: 0,
      waiting: 0,
      replied: 0,
      possiblyAChild: 0,
      copies: {},
      held: {},
    };
    for (const row of rows) {
      const { hold, waiting, replied, child, program, answered, n } = row;
      if (hold) {
        count.held[hold] = (count.held[hold] ?? 0) + n;
        continue;
      }
      const copy = `${program ?? "no program"}, ${answered ? "has answered" : "no answers yet"}`;
      count.copies[copy] = (count.copies[copy] ?? 0) + n;
      count.send += n;
      if (waiting) count.waiting += n;
      if (replied) count.replied += n;
      if (child) count.possiblyAChild += n;
    }
    return count;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
