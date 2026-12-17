-- Two more automatic mails (docs/parent-signup.md, "Automatic mail"): a
-- progress note when a learner of the account reaches half the free
-- problems, and a note when one has used them all
-- (src/parent-followup/planner.ts). Nothing here sends: each stage is off
-- until the follow-up job's AMP_PARENT_FOLLOWUP_STAGES names it, and a row
-- sends only when its template version (progress-v1, trial-end-v1) has the
-- founder's approval in amp_mail_template_approvals.

ALTER TABLE amp_parent_followup_outbox
  DROP CONSTRAINT amp_parent_followup_outbox_stage_check,
  ADD CONSTRAINT amp_parent_followup_outbox_stage_check
    CHECK (stage IN ('welcome','reminder','nudge','first_result','progress','trial_end'));
