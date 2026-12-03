-- Mail that runs itself (docs/parent-signup.md, "Automatic mail"): a welcome
-- when a new account is ready, one come-back nudge, and one note after the
-- learner's first session. A planner in the follow-up job queues each row
-- (src/parent-followup/planner.ts); nothing here sends.
--
-- Sending stays off until the founder's go, by three locks: the 0072 trigger
-- `amp_suppress_acquisition_followup` still stops every row of an acquisition
-- contact as it is queued; a row sends only when its template version has an
-- approval below; and the follow-up job's schedule is suspended.

ALTER TABLE amp_parent_followup_outbox
  DROP CONSTRAINT amp_parent_followup_outbox_stage_check,
  ADD CONSTRAINT amp_parent_followup_outbox_stage_check
    CHECK (stage IN ('welcome','reminder','nudge','first_result')),
  -- The template the row renders (welcome-v1, nudge-v1, first-result-v1).
  -- Rows queued before this release have none and are retired unsent.
  ADD COLUMN template_version text,
  -- The first-result note's learner. Deleting the learner stops the note.
  ADD COLUMN learner_id text REFERENCES amp_learners(id) ON DELETE SET NULL,
  -- After this the row is stale and stops unsent: switching sending on never
  -- mails a backlog.
  ADD COLUMN send_by timestamptz,
  ADD CONSTRAINT amp_parent_followup_outbox_planned
    CHECK (template_version IS NULL OR send_by IS NOT NULL);

-- The founder read the rendered template and said go. One row per template
-- version: a changed template is a new version and needs its own read.
-- Recorded by the operator's `approve-template` pipeline command.
CREATE TABLE amp_mail_template_approvals (
  template_version text PRIMARY KEY CHECK (template_version ~ '^[a-z][a-z0-9-]{1,60}$'),
  reference text NOT NULL CHECK (length(btrim(reference)) BETWEEN 1 AND 500),
  approved_at timestamptz NOT NULL DEFAULT now()
);

-- One record of what was sent. An automatic send lands in the same table as
-- the founder's Gmail sends (intent `welcome`, `nudge`, `first-result`), so a
-- hand batch never repeats it and the pipeline report shows both.
ALTER TABLE amp_acquisition_messages
  ADD COLUMN channel text NOT NULL DEFAULT 'gmail' CHECK (channel IN ('gmail','app')),
  ADD COLUMN outbox_id uuid UNIQUE REFERENCES amp_parent_followup_outbox(id) ON DELETE SET NULL;
