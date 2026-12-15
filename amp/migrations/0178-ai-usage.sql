-- AI help: how many times each owner asked today and what it cost
-- (docs/ai-help.md). Counts only: no question, reply or problem.
--
-- `owner` is a learner id for Explain and an account id for Insights.
CREATE TABLE amp_ai_usage (
  day date NOT NULL,
  surface text NOT NULL CHECK (surface IN ('explain','family','class')),
  owner text NOT NULL CHECK (length(owner) BETWEEN 1 AND 200),
  -- Set for Explain, so a learner's counts go however the learner goes.
  learner_id text REFERENCES amp_learners(id) ON DELETE CASCADE,
  calls integer NOT NULL DEFAULT 0 CHECK (calls >= 0),
  -- Paid calls whose reply was not shown.
  unshown integer NOT NULL DEFAULT 0 CHECK (unshown >= 0),
  -- Millionths of a US dollar.
  cost_micros bigint NOT NULL DEFAULT 0 CHECK (cost_micros >= 0),
  PRIMARY KEY (day, surface, owner),
  CHECK (surface <> 'explain' OR learner_id = owner)
);
CREATE INDEX amp_ai_usage_owner ON amp_ai_usage (owner, surface);
CREATE INDEX amp_ai_usage_learner ON amp_ai_usage (learner_id) WHERE learner_id IS NOT NULL;
