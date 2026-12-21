-- AI help in the demo school counts apart from families' and teachers', so
-- the demo has its own part of the day's budget (docs/ai-help.md).
ALTER TABLE amp_ai_usage DROP CONSTRAINT amp_ai_usage_surface_check;
ALTER TABLE amp_ai_usage ADD CONSTRAINT amp_ai_usage_surface_check
  CHECK (surface IN ('explain','family','class','demo'));
