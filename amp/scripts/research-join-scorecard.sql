-- Joining the AMP study by week (docs/research-join.md, "Measurement").
-- One read-only SELECT: counts only, no visitor or account ids.
--
--   psql "$AMP_DATABASE_URL" -f amp/scripts/research-join-scorecard.sql
--
-- Browser steps (`research_join` funnel events, real browsers only, kept 90
-- days) by week and source (`ad:` and the campaign the joining tab arrived
-- from, else the visitor's first campaign, else the referrer category):
-- started (a first answer on the application), applied (sent on to the
-- account step), signed_in (back signed in at the data-sharing step),
-- agreed, and asked_parent (a learner under 18 sent to a parent).
-- Account counts, from the durable records, on each week's `all` row:
-- joined (accounts that agreed that week), answered (of those, accounts
-- with an answer since agreeing), sharing (of those, still sharing).
-- Internal accounts are left out. Change `weeks` to look further back.
WITH params AS (
  SELECT 8 AS weeks
), since AS (
  SELECT (date_trunc('week',now() AT TIME ZONE 'UTC')
    - make_interval(weeks=>params.weeks-1))::date AS day
  FROM params
), staff AS (
  SELECT DISTINCT j.visitor_id FROM amp_visitor_journeys j
  JOIN amp_account_classifications k
    ON 'amp|'||k.user_id=j.account_id AND k.category='internal'
), visits AS (
  SELECT e.visitor_id,
    to_char(date_trunc('week',min(e.occurred_on)),'YYYY-MM-DD') AS week,
    -- The campaign on the visitor's latest step (the joining tab's) wins
    -- over their first touch: an earlier visit may have come another way.
    (array_agg(e.props->>'campaign' ORDER BY e.id DESC)
      FILTER (WHERE e.props ? 'campaign'))[1] AS campaign,
    bool_or(e.props->>'step'='start') AS started,
    bool_or(e.props->>'step'='apply') AS applied,
    bool_or(e.props->>'step'='account') AS signed_in,
    bool_or(e.props->>'step'='agree') AS agreed,
    bool_or(e.props->>'step'='ask-parent') AS asked_parent
  FROM amp_funnel_events e CROSS JOIN since
  WHERE e.event='research_join' AND e.occurred_on>=since.day
    AND NOT EXISTS(SELECT 1 FROM staff s WHERE s.visitor_id=e.visitor_id)
  GROUP BY e.visitor_id
), steps AS (
  SELECT x.week,
    CASE WHEN x.campaign IS NOT NULL THEN 'ad:'||x.campaign
      WHEN v.utm_campaign IS NOT NULL THEN 'ad:'||v.utm_campaign
      ELSE coalesce(v.referrer,'unknown') END AS source,
    x.started,x.applied,x.signed_in,x.agreed,x.asked_parent
  FROM visits x JOIN amp_funnel_visitors v USING(visitor_id)
  WHERE v.traffic_kind='external'
), browsers AS (
  SELECT week,source,
    count(*) FILTER (WHERE started)::int AS started,
    count(*) FILTER (WHERE applied)::int AS applied,
    count(*) FILTER (WHERE signed_in)::int AS signed_in,
    count(*) FILTER (WHERE agreed)::int AS agreed,
    count(*) FILTER (WHERE asked_parent)::int AS asked_parent
  FROM steps
  GROUP BY GROUPING SETS ((week,source),(week))
), joined AS (
  SELECT to_char(date_trunc('week',first.consented_at),'YYYY-MM-DD') AS week,
    count(*)::int AS joined,
    count(*) FILTER (WHERE EXISTS(SELECT 1 FROM amp_learners l
      JOIN amp_attempts a ON a.learner_id=l.id
      WHERE l.account_id=first.account_id AND a.created_at>=first.consented_at))::int AS answered,
    count(*) FILTER (WHERE EXISTS(SELECT 1 FROM amp_research_consents c
      WHERE c.study='rr3' AND c.account_id=first.account_id AND c.withdrawn_at IS NULL))::int AS sharing
  FROM (
    SELECT DISTINCT ON (c.account_id) c.account_id,c.consented_at
    FROM amp_research_consents c
    WHERE c.study='rr3' AND NOT EXISTS(SELECT 1 FROM amp_account_classifications k
      WHERE 'amp|'||k.user_id=c.account_id AND k.category='internal')
    ORDER BY c.account_id,c.consented_at
  ) first CROSS JOIN since
  WHERE first.consented_at>=since.day
  GROUP BY 1
)
SELECT coalesce(b.week,j.week) AS week,coalesce(b.source,'all') AS source,
  coalesce(b.started,0) AS started,coalesce(b.applied,0) AS applied,
  coalesce(b.signed_in,0) AS signed_in,coalesce(b.agreed,0) AS agreed,
  coalesce(b.asked_parent,0) AS asked_parent,
  j.joined,j.answered,j.sharing
FROM browsers b
FULL JOIN joined j ON j.week=b.week AND b.source IS NULL
ORDER BY 1 DESC,b.source IS NOT NULL,coalesce(b.started,0) DESC,2;
