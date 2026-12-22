-- Run with psql on an approved study snapshot. Pass a JSON array of problem
-- type IDs as types and the study's minimum cell size as min_cell.
-- Only first recorded in-app attempts count. Partition before excluding
-- assisted answers so later successes cannot replace requests for help.
BEGIN READ ONLY;
WITH eligible AS (
  SELECT a.learner_id, a.evidence_sequence,
         a.outcome->>'templateId' AS family,
         i.content#>>'{public,templateVersion}' AS version,
         (a.outcome->>'correct')::boolean AS correct,
         (a.outcome->>'assisted')::boolean AS assisted,
         COALESCE((i.content->>'workingTogether')::boolean,false) AS together
    FROM amp_attempts a JOIN amp_instances i
      ON i.id=a.problem_id AND i.learner_id=a.learner_id
   WHERE a.outcome->>'templateId' IN (SELECT jsonb_array_elements_text(:'types'::jsonb))
     AND a.outcome->>'templateId'=i.content#>>'{public,templateId}'
     AND i.content#>>'{public,templateVersion}' IS NOT NULL
     AND a.outcome->>'evidenceSource' IS NULL
     AND COALESCE((a.outcome->>'evidenceWeight')::numeric,1)>=1
), firsts AS (
  SELECT DISTINCT ON (learner_id, family, version) *
    FROM eligible
   ORDER BY learner_id, family, version, evidence_sequence
), totals AS (
  SELECT family, version, count(*) AS n,
         count(*) FILTER (WHERE correct) AS wins
    FROM firsts
   WHERE assisted IS FALSE AND NOT together AND correct IS NOT NULL
   GROUP BY family, version
  HAVING count(*) >= GREATEST(:'min_cell'::integer, 2)
), rates AS (
  SELECT *, wins::numeric/n AS p, 1.959963984540054::numeric AS z FROM totals
), bounds AS (
  SELECT *, (p+z*z/(2*n))/(1+z*z/n) AS center,
         z*sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n) AS radius
    FROM rates
)
SELECT family, version, n, wins, round(p,4) AS observed_rate,
       round(center-radius,4) AS wilson_lower, round(center+radius,4) AS wilson_upper
  FROM bounds ORDER BY family, version;
ROLLBACK;
