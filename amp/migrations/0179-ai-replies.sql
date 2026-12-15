-- Explain's replies (docs/ai-help.md): the cache, the retry and the quality
-- log in one. No learner or account is named, and the day stands in for the
-- time, so a reply can't be matched to whoever asked.
CREATE TABLE amp_ai_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  -- Of the model, the prompt's version and every message sent.
  request_hash text NOT NULL,
  -- Of the problem and the answer given: a follow-up must match it.
  problem_hash text NOT NULL,
  -- The reply whose follow-up this answers.
  parent_id uuid REFERENCES amp_ai_replies(id) ON DELETE CASCADE,
  template_id text NOT NULL,
  -- The facts sent: the problem, its answer, the answer given, the steps.
  context text NOT NULL,
  question text NOT NULL,
  reply jsonb NOT NULL,
  model text NOT NULL,
  prompt_version text NOT NULL,
  cost_micros integer NOT NULL CHECK (cost_micros >= 0),
  ms integer NOT NULL CHECK (ms >= 0),
  -- Why a check stopped it; NULL when it was shown.
  stopped text,
  -- "Report" on a reply (Google Play, AI-Generated Content policy). A
  -- reported reply is not shown again.
  reported text CHECK (reported IN ('wrong','confusing','not-okay'))
);
CREATE INDEX amp_ai_replies_request ON amp_ai_replies (request_hash)
  WHERE stopped IS NULL AND reported IS NULL;
CREATE INDEX amp_ai_replies_day ON amp_ai_replies (day);
CREATE INDEX amp_ai_replies_parent ON amp_ai_replies (parent_id);

-- An explanation opened, beside the hints and lessons a learner opens
-- (migration 0111). It follows the answer, so it never makes one assisted.
ALTER TYPE amp_help_kind ADD VALUE IF NOT EXISTS 'ai';
