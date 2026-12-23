-- A teacher's class or a school leader's school is their place: making it
-- ends the account's first run (src/account/first-run.ts). Until the class
-- start recorded that, those first runs stayed open, and `/me` kept saying
-- the account had not finished starting, class and students saved or not.
--
-- Close each one at the moment its first class or school was made. A past
-- time, never now(): the welcome mail's readiness reads `done_at`
-- (src/parent-followup/planner.ts), and a first run that ended weeks ago
-- must not read as one that just did. Only open records of accounts with a
-- saved start move; a second run finds none.
UPDATE amp_first_runs f SET done_at=s.made_at
FROM (SELECT account_id,min(created_at) AS made_at
      FROM amp_school_starts GROUP BY account_id) s
WHERE f.account_id=s.account_id AND f.done_at IS NULL;
