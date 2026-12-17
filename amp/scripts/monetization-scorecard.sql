-- Monetization scorecard by week and source
-- (docs/engagement-measurement.md#monetization-scorecard). One read-only
-- SELECT: counts of browsers only, no visitor or account ids.
--
--   psql "$AMP_DATABASE_URL" -f amp/scripts/monetization-scorecard.sql
--
-- Cohort: real browsers (traffic_kind external, not linked to a staff
-- account, not a scripted session) first seen in the week that loaded the
-- pitch, the skill map (/pathways) signed out, or a library page. A scripted session is a browser with no ad
-- campaign and no account whose whole recorded visit, ending in a Try it
-- free press, took under three seconds of its own clock: our checks' leaked
-- sessions (scripts/lib/driven-browser.ts) took under one, and no browser
-- without a campaign took between two and ten (2026-11-09 to 2026-12-07).
-- They are counted in `scripted`, never in the cohort.
--
-- Source: `ad:` and the campaign (utm_campaign); else `library` (any
-- library_* event); else the referrer category (direct, search, social,
-- email, other, internal). Each step counts cohort browsers that reached it
-- at any time since: tried (try_click); answered (a visit answer, or a first
-- answer by an account it signed in to); result (visit_result_view or
-- first_result_view); account (signed in to one); adult (an account chose
-- parent, tutor, teacher or school), myself, no_persona (an account chose
-- neither); returned (seen on a later day); asked (ask_view, pay_open,
-- plans_view or pitch_buy_seen); started_pay (invoice submit, a purchase
-- attempt started, checkout_start, an ESA/EFA invoice or funding request,
-- or a card checkout); paid (a verified purchase, or an education-funds
-- invoice paid). Change `weeks` to look further back; events are kept 90
-- days.
WITH params AS (
  SELECT 4 AS weeks
), since AS (
  SELECT (date_trunc('week',now() AT TIME ZONE 'UTC')
    - make_interval(weeks=>params.weeks-1))::date AS day
  FROM params
), visitors AS (
  SELECT v.visitor_id,v.first_seen,v.last_seen,v.utm_campaign,v.referrer,
    v.converted_on
  FROM amp_funnel_visitors v CROSS JOIN since
  WHERE v.traffic_kind='external' AND v.first_seen>=since.day
), accounts AS (
  SELECT DISTINCT j.visitor_id,j.account_id
  FROM amp_visitor_journeys j JOIN visitors USING(visitor_id)
  WHERE j.account_id IS NOT NULL
), staff AS (
  SELECT DISTINCT a.visitor_id FROM accounts a
  JOIN amp_account_classifications k
    ON 'amp|'||k.user_id=a.account_id AND k.category='internal'
), scripted AS (
  SELECT j.visitor_id
  FROM amp_visitor_journeys j JOIN visitors v USING(visitor_id)
  WHERE v.utm_campaign IS NULL
  GROUP BY 1
  HAVING bool_or(j.event='try_click') AND bool_and(j.account_id IS NULL)
    AND max(j.client_at)-min(j.client_at)<interval '3 seconds'
), map AS (
  -- The skill map seen signed out: a public landing page, like the pitch.
  SELECT DISTINCT j.visitor_id
  FROM amp_visitor_journeys j JOIN visitors USING(visitor_id)
  WHERE j.event='page_view' AND j.props->>'screen'='pathways'
    AND j.account_id IS NULL
), events AS (
  SELECT e.visitor_id,
    bool_or(e.event='pitch_view' OR e.event LIKE 'library\_%') AS saw,
    bool_or(e.event LIKE 'library\_%') AS library,
    bool_or(e.event='try_click') AS tried,
    bool_or(e.event='visit_answer') AS answered,
    bool_or(e.event IN ('visit_result_view','first_result_view')) AS result,
    bool_or(e.event IN ('ask_view','pay_open','plans_view','pitch_buy_seen')) AS asked,
    bool_or((e.event='invoice_step' AND e.props->>'step'='submit')
      OR (e.event='purchase_attempt' AND e.props->>'outcome'='started')
      OR e.event='checkout_start') AS started_pay,
    bool_or(e.event='purchase') AS paid
  FROM amp_funnel_events e JOIN visitors USING(visitor_id)
  GROUP BY 1
), signed AS (
  SELECT a.visitor_id,
    bool_or(EXISTS(SELECT 1 FROM amp_activation_milestones m
      WHERE m.account_id=a.account_id AND m.step='first_answer')) AS answered,
    coalesce(bool_or(p.persona IN ('parent','tutor','teacher','school')),false) AS adult,
    coalesce(bool_or(p.persona='myself'),false) AS myself,
    bool_or(EXISTS(SELECT 1 FROM amp_funding_requests r WHERE r.account_id=a.account_id)
      OR EXISTS(SELECT 1 FROM amp_stripe_checkouts c WHERE c.account_id=a.account_id)) AS started_pay
  FROM accounts a
  LEFT JOIN amp_activation_milestones p
    ON p.account_id=a.account_id AND p.step='persona_chosen'
  GROUP BY 1
), funded AS (
  SELECT f.visitor_id,
    bool_or(i.received_payment_at IS NOT NULL OR p.invoice_id IS NOT NULL) AS paid
  FROM amp_funded_visitor_links f JOIN visitors USING(visitor_id)
  LEFT JOIN amp_funding_invoice_intents i ON i.id=f.request_id::text
  LEFT JOIN amp_classwallet_payments p ON p.invoice_id=f.request_id::text
  GROUP BY 1
), browsers AS (
  SELECT to_char(date_trunc('week',v.first_seen),'YYYY-MM-DD') AS week,
    CASE WHEN v.utm_campaign IS NOT NULL THEN 'ad:'||v.utm_campaign
      WHEN e.library THEN 'library'
      ELSE coalesce(v.referrer,'unknown') END AS source,
    (x.visitor_id IS NOT NULL) AS scripted,
    e.tried,
    e.answered OR coalesce(s.answered,false) AS answered,
    e.result,
    (s.visitor_id IS NOT NULL) AS account,
    coalesce(s.adult,false) AS adult,
    coalesce(s.myself AND NOT s.adult,false) AS myself,
    coalesce(NOT (s.adult OR s.myself),false) AS no_persona,
    v.last_seen>v.first_seen AS returned,
    e.asked,
    e.started_pay OR coalesce(s.started_pay,false) OR f.visitor_id IS NOT NULL AS started_pay,
    e.paid OR v.converted_on IS NOT NULL OR coalesce(f.paid,false) AS paid
  FROM visitors v
  JOIN events e USING(visitor_id)
  LEFT JOIN scripted x USING(visitor_id)
  LEFT JOIN signed s USING(visitor_id)
  LEFT JOIN funded f USING(visitor_id)
  LEFT JOIN map m USING(visitor_id)
  WHERE (e.saw OR m.visitor_id IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM staff t WHERE t.visitor_id=v.visitor_id)
)
SELECT coalesce(week,'all') AS week,coalesce(source,'all') AS source,
  count(*) FILTER (WHERE NOT scripted)::int AS visitors,
  count(*) FILTER (WHERE NOT scripted AND tried)::int AS tried,
  count(*) FILTER (WHERE NOT scripted AND answered)::int AS answered,
  count(*) FILTER (WHERE NOT scripted AND result)::int AS result,
  count(*) FILTER (WHERE NOT scripted AND account)::int AS account,
  count(*) FILTER (WHERE NOT scripted AND adult)::int AS adult,
  count(*) FILTER (WHERE NOT scripted AND myself)::int AS myself,
  count(*) FILTER (WHERE NOT scripted AND no_persona)::int AS no_persona,
  count(*) FILTER (WHERE NOT scripted AND returned)::int AS returned,
  count(*) FILTER (WHERE NOT scripted AND asked)::int AS asked,
  count(*) FILTER (WHERE NOT scripted AND started_pay)::int AS started_pay,
  count(*) FILTER (WHERE NOT scripted AND paid)::int AS paid,
  count(*) FILTER (WHERE scripted)::int AS scripted
FROM browsers
GROUP BY GROUPING SETS ((week,source),(week),())
ORDER BY week IS NULL,week DESC,source IS NOT NULL,visitors DESC,source;
