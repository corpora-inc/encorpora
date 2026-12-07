import type { Pool } from "pg";
import { FIRST_RESULT_ANSWERS } from "../learning/first-result.js";
import { TEMPLATE_VERSIONS } from "./contracts.js";
import { MAIL_GAP, lastMail } from "./ledger.js";

/*
 * Queues the automatic mail that is due (docs/parent-signup.md, "Automatic
 * mail"). Runs in the follow-up job, a separate pod, before delivery: three
 * bounded statements, no work in a request and no trigger on answers.
 *
 * Every row carries its template version and a `send_by` deadline. The
 * planner only queues a moment that is recent (a welcome ready within 6
 * hours, a nudge due within 3, a first result within 24), so turning sending
 * on never reaches back to accounts from before. Whether a row may go to its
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

export async function planFollowups(pool: Pool) {
  // Welcome: when the first run is done, or 10 minutes after "What brings you
  // to AMP?" was answered, or 30 minutes after verification for an account
  // that never answered. Never after a welcome of any kind, hand-sent or not.
  const welcome = await pool.query(
    `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by)
     SELECT gen_random_uuid(),p.user_id,'welcome',$1,${AVAILABLE("r.ready_at")},r.ready_at+interval '6 hours'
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
    [TEMPLATE_VERSIONS.welcome],
  );
  // Nudge: once, 23 hours after the last answer, or after the automatic
  // welcome when nothing was answered, while the account's learners have
  // fewer answers than a first result.
  const nudge = await pool.query(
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
     WHERE x.answers<$2 AND x.due<=now() AND x.due>now()-interval '3 hours'
     ON CONFLICT (user_id,stage) DO NOTHING`,
    [TEMPLATE_VERSIONS.nudge, FIRST_RESULT_MIN_ANSWERS],
  );
  // First result: the moment a real learner of the account reaches the 8th
  // answer, or 30 quiet minutes after a first session of 5 to 7. Once per
  // account, about the first learner to get there.
  const firstResult = await pool.query(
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
  return {
    welcome: welcome.rowCount ?? 0,
    nudge: nudge.rowCount ?? 0,
    firstResult: firstResult.rowCount ?? 0,
  };
}
