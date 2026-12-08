-- Three reminders (docs/parent-signup.md, "Reminders";
-- src/parent-followup/planner.ts `planReminders`): a come-back note 3 days
-- after an account's last answer, a workbook note at 7 days, and one note 3
-- days after the free-start-finished note. Nothing here sends: each stage
-- is off until the follow-up job's AMP_PARENT_FOLLOWUP_STAGES names it, and
-- a row sends only when its template version (come-back-v1,
-- quiet-workbook-v1, after-trial-v1) has the founder's approval in
-- amp_mail_template_approvals.
--
-- moment_at: what a reminder answers to. For a quiet note, the account's
-- last answer, so an answer after it stops the row; for the note after the
-- free start, when that note was sent, so a hand message after it stops the
-- row. Null for every other stage.

ALTER TABLE amp_parent_followup_outbox
  DROP CONSTRAINT amp_parent_followup_outbox_stage_check,
  ADD CONSTRAINT amp_parent_followup_outbox_stage_check
    CHECK (stage IN ('welcome','reminder','nudge','first_result','progress','trial_end',
      'come_back','quiet_workbook','after_trial')),
  ADD COLUMN moment_at timestamptz,
  ADD CONSTRAINT amp_parent_followup_outbox_moment
    CHECK (moment_at IS NOT NULL OR stage NOT IN ('come_back','quiet_workbook','after_trial'));
