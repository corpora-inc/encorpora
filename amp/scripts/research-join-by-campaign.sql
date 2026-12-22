-- Families who joined the AMP study through one campaign, by week
-- (docs/research-join.md, "Measurement"). One read-only SELECT: counts only,
-- no visitor, account or learner ids. Internal accounts are left out.
--
--   psql "$AMP_DATABASE_URL" -f amp/scripts/research-join-by-campaign.sql
--
-- `campaign` below is the label (a partner network's link to the study's
-- page is `aln-pilot`); any label in CAMPAIGN_NAMES
-- (src/analytics/campaign-names.ts) works. Change `weeks` to look further
-- back. Weeks are UTC weeks starting Monday.
--
-- A family is an account that agreed to share its data with the study (its
-- first choice in amp_research_consents) and that signed in on a browser
-- that arrived with the campaign. A browser's campaign is the one on its
-- latest `research_join` step that carried one (the joining tab's label),
-- else its first campaign (amp_funnel_visitors.utm_campaign), as in
-- scripts/research-join-scorecard.sql. A browser is tied to an account by
-- its signed-in journey events (amp_visitor_journeys.account_id).
--
-- Per week:
--   joined           families whose first agreement fell in the week;
--   families         families that had agreed by the week's end;
--   learners         those families' learners at the week's end: children
--                    and an adult's own practice, not deleted by then; an
--                    adult's practice profiles (simulations) are left out;
--   active_learners  of those families' learners (simulations left out),
--                    those with at least one answer (an amp_attempts row)
--                    in the week.
--
-- Not counted: a family that opens the link on one device and joins on
-- another; one whose browser first came to AMP or corpora.inc another way
-- and that sent no study step (`start` is the application's first answer)
-- from the tab that opened the link; one whose latest tagged step names
-- another campaign; a browser under Global Privacy Control or on a
-- student's device (neither records anything); a browser marked internal
-- or automated.
--
-- Retention limits this. The tie from a family to the campaign lives in
-- funnel records kept 90 days (RETENTION.funnelEventDays): a step 90 days
-- after its day, a journey event 90 days after it was received, a browser's
-- row once it has been unseen for 90 days. A family drops out of every
-- week, earlier weeks included, once its browser has sent nothing signed in
-- for 90 days, or, when the campaign was not the browser's first, 90 days
-- after its last step that carried the campaign. Keep each week's result
-- when it is run. Agreements, learners and answers are durable; only the
-- tie to the campaign expires.
WITH params AS (
  SELECT 'aln-pilot'::text AS campaign, 8 AS weeks
), weeks AS (
  SELECT w AT TIME ZONE 'UTC' AS starts,
    (w + interval '7 days') AT TIME ZONE 'UTC' AS ends
  FROM params, generate_series(
    date_trunc('week',now() AT TIME ZONE 'UTC')
      - make_interval(weeks=>params.weeks-1),
    date_trunc('week',now() AT TIME ZONE 'UTC'),
    interval '7 days') w
), agreed AS (
  SELECT c.account_id,min(c.consented_at) AS joined_at
  FROM amp_research_consents c
  WHERE c.study='rr3' AND NOT EXISTS(SELECT 1 FROM amp_account_classifications k
    WHERE 'amp|'||k.user_id=c.account_id AND k.category='internal')
  GROUP BY c.account_id
), families AS (
  SELECT f.account_id,f.joined_at FROM agreed f CROSS JOIN params
  WHERE EXISTS(
    SELECT 1 FROM amp_visitor_journeys j
    JOIN amp_funnel_visitors v ON v.visitor_id=j.visitor_id
    WHERE j.account_id=f.account_id
      AND v.traffic_kind NOT IN ('internal','automated')
      AND coalesce((SELECT e.props->>'campaign' FROM amp_funnel_events e
          WHERE e.visitor_id=v.visitor_id AND e.event='research_join'
            AND e.props ? 'campaign'
          ORDER BY e.id DESC LIMIT 1),
        v.utm_campaign)=params.campaign)
)
SELECT to_char(w.starts AT TIME ZONE 'UTC','YYYY-MM-DD') AS week,
  (SELECT count(*) FROM families f
    WHERE f.joined_at>=w.starts AND f.joined_at<w.ends)::int AS joined,
  (SELECT count(*) FROM families f WHERE f.joined_at<w.ends)::int AS families,
  (SELECT count(*) FROM families f
    JOIN amp_learners l ON l.account_id=f.account_id
    WHERE f.joined_at<w.ends AND NOT l.simulation AND l.created_at<w.ends
      AND (l.deleted_at IS NULL OR l.deleted_at>=w.ends))::int AS learners,
  (SELECT count(*) FROM families f
    JOIN amp_learners l ON l.account_id=f.account_id
    WHERE f.joined_at<w.ends AND NOT l.simulation
      AND EXISTS(SELECT 1 FROM amp_attempts a WHERE a.learner_id=l.id
        AND a.created_at>=w.starts AND a.created_at<w.ends))::int
    AS active_learners
FROM weeks w
ORDER BY 1 DESC;
