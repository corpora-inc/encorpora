-- The next-day note against its absence, by arm
-- (docs/parent-signup.md, "Next-day note"). One read-only SELECT: counts
-- only, no account ids, names or learners.
--
--   psql "$AMP_DATABASE_URL" -f amp/scripts/next-day-holdout.sql
--
-- Rows, one per arm: `note` (it went to the mail provider) and `holdout`
-- (it would have, and was held back). Both passed the same stops, and both
-- are timed from the same moment: 23 hours after the last answer of a
-- learner's first day (`moment_at`), whenever the note itself left.
--
--   accounts_due    accounts whose seven days after that moment are over;
--   answered_later  of those, accounts with an answer more than 24 hours
--                   after the moment and within 7 days of it, by any of
--                   their learners (practice profiles left out);
--   percent         answered_later of accounts_due;
--   still_open      accounts whose seven days are not over, counted nowhere
--                   else.
--
-- An account stopped for another reason is in neither arm.
WITH arms(arm) AS (VALUES ('note'),('holdout')), due AS (
  SELECT o.user_id,o.moment_at+interval '23 hours' AS due_at,
    CASE WHEN o.stopped_reason='holdout' THEN 'holdout' ELSE 'note' END AS arm
  FROM amp_parent_followup_outbox o
  WHERE o.stage='nudge' AND o.template_version='next-day-v1'
    AND (o.stopped_reason='holdout' OR o.first_dispatch_at IS NOT NULL)
), read AS (
  SELECT d.arm,d.due_at+interval '7 days'<=now() AS over,
    EXISTS(SELECT 1 FROM amp_learners l JOIN amp_attempts a ON a.learner_id=l.id
      WHERE l.account_id='amp|'||d.user_id AND NOT l.simulation
        AND a.created_at>d.due_at+interval '24 hours'
        AND a.created_at<=d.due_at+interval '7 days') AS answered
  FROM due d
)
SELECT arms.arm,
  count(*) FILTER (WHERE read.over)::int AS accounts_due,
  count(*) FILTER (WHERE read.over AND read.answered)::int AS answered_later,
  round(100.0*count(*) FILTER (WHERE read.over AND read.answered)
    /NULLIF(count(*) FILTER (WHERE read.over),0),1) AS percent,
  count(*) FILTER (WHERE NOT read.over)::int AS still_open
FROM arms LEFT JOIN read ON read.arm=arms.arm
GROUP BY arms.arm ORDER BY arms.arm DESC;
