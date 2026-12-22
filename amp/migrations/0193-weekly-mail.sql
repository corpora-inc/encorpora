-- AMP Weekly, sent by the follow-up job (docs/weekly-mail.md;
-- src/parent-followup/weekly/). Nothing here sends: the weekly is off until
-- the job's AMP_PARENT_FOLLOWUP_STAGES names it.
--
-- Each issue is its own stage, weekly-<date>, so the outbox's
-- UNIQUE(user_id,stage) holds an issue to one row per account.
ALTER TABLE amp_parent_followup_outbox
  DROP CONSTRAINT amp_parent_followup_outbox_stage_check,
  ADD CONSTRAINT amp_parent_followup_outbox_stage_check
    CHECK (stage IN ('welcome','reminder','nudge','first_result','progress','trial_end',
      'come_back','quiet_workbook','after_trial') OR stage ~ '^weekly-\d{4}-\d{2}-\d{2}$');

-- An issue's rows: whether it was queued, and what of it is still to go.
CREATE INDEX amp_parent_followup_weekly ON amp_parent_followup_outbox(stage,available_at)
  WHERE stage LIKE 'weekly-%';

-- The weekly's stop, for the operator (pipeline commands hold-weekly and
-- release-weekly). While one is open no issue is queued and no queued row is
-- sent, in the middle of an issue too.
CREATE TABLE amp_weekly_holds (
  id uuid PRIMARY KEY,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  held_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  release_reason text CHECK (length(btrim(release_reason)) BETWEEN 1 AND 500),
  CHECK ((released_at IS NULL) = (release_reason IS NULL))
);
CREATE UNIQUE INDEX amp_weekly_hold_open ON amp_weekly_holds((released_at IS NULL)) WHERE released_at IS NULL;
