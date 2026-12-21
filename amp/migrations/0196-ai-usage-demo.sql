-- AI help in the demo school counts apart from families' and teachers', so
-- the demo has its own part of the day's budget (docs/ai-help.md).
ALTER TABLE amp_ai_usage DROP CONSTRAINT amp_ai_usage_surface_check;
ALTER TABLE amp_ai_usage ADD CONSTRAINT amp_ai_usage_surface_check
  CHECK (surface IN ('explain','family','class','demo'));
-- What calls now being answered are expected to cost, so several at once
-- cannot all pass under the budget. Taken off again as each is settled.
ALTER TABLE amp_ai_usage
  ADD COLUMN held_micros bigint NOT NULL DEFAULT 0 CHECK (held_micros >= 0);
