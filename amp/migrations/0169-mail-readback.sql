-- Bounces and complaints read back from the mail provider
-- (docs/parent-signup.md, "Bounces and complaints";
-- src/parent-followup/readback.ts). The follow-up job looks up recently
-- accepted automatic mail by the provider id kept in `receipt`.
--   delivery_status     delivered, bounced, complained or failed; bounced,
--                       complained and failed are final
--   delivery_status_at  when we learned it
--   delivery_checks     lookups answered so far (bounded)
--   delivery_check_at   when to ask next; null before the first lookup
ALTER TABLE amp_parent_followup_outbox
  ADD COLUMN delivery_status text CHECK (delivery_status IN ('delivered','bounced','complained','failed')),
  ADD COLUMN delivery_status_at timestamptz,
  ADD COLUMN delivery_checks integer NOT NULL DEFAULT 0,
  ADD COLUMN delivery_check_at timestamptz,
  ADD CONSTRAINT amp_parent_followup_outbox_delivery_status_at
    CHECK ((delivery_status IS NULL) = (delivery_status_at IS NULL));
CREATE INDEX amp_parent_followup_readback ON amp_parent_followup_outbox(accepted_at)
  WHERE receipt IS NOT NULL AND (delivery_status IS NULL OR delivery_status='delivered');
-- The planner and the worker ask whether an account's mail ever bounced or
-- drew a complaint.
CREATE INDEX amp_parent_followup_undeliverable ON amp_parent_followup_outbox(user_id)
  WHERE delivery_status IN ('bounced','complained');
