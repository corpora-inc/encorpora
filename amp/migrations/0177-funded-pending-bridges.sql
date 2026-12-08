-- Access while a program pays (docs/funded-purchases.md, "Access while payment
-- is pending"): every invoice connected to a learner starts it, unless the
-- account and its address are at three unpaid ones for that program since
-- its last verified payment (founder, 2026-12-07). The table keeps one row
-- per access started, no longer one per account and program. Existing rows
-- stay, with no invoice. Still no learner data: learning-data deletion keeps
-- it, account deletion erases it.
ALTER TABLE amp_funded_pending_eligibility
  DROP CONSTRAINT amp_funded_pending_eligibility_pkey,
  DROP CONSTRAINT amp_funded_pending_eligibility_recipient_email_program_id_key,
  -- The invoice whose access this is. No foreign key: the row outlives an
  -- invoice record that retention or learning-data deletion removes.
  ADD COLUMN invoice_id text UNIQUE;
CREATE INDEX amp_funded_pending_by_account
  ON amp_funded_pending_eligibility(account_id,program_id);
CREATE INDEX amp_funded_pending_by_email
  ON amp_funded_pending_eligibility(recipient_email,program_id);

-- Reminders (same doc): before submission on day 3, day 7 and three days
-- before the access deadline; after it on day 21, day 40 and three days
-- before; and one note when the access ends unpaid. The two kinds that
-- already exist are the three-days-before ones. `due_at` is the stage's own
-- time (available_at moves with retries): a stage goes within a day of it or
-- never. It stays NULL for rows from before this release and for rows the
-- previous image inserts during a rolling deploy; those keep the old rule
-- (sent until the deadline).
ALTER TABLE amp_funding_invoice_reminders
  DROP CONSTRAINT amp_funding_invoice_reminders_kind_check,
  ADD CONSTRAINT amp_funding_invoice_reminders_kind_check CHECK (kind IN (
    'submission-day-3','submission-day-7','submission',
    'processing-day-21','processing-day-40','processing',
    'access-ended')),
  ADD COLUMN due_at timestamptz;
