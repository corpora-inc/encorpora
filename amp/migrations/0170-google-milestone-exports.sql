-- Google milestone conversions (docs/signup-conversions.md#google-milestone-conversions):
-- the account holder's later milestones for the same ad-attributed accounts as
-- the verified signup export, each to its own conversion action. One row per
-- account, milestone and destination. Only account-holder actions: learner
-- activity has no milestone here. Goes with the account and with the click
-- evidence it copied, as the signup export does; the evidence expires within
-- 90 days.
CREATE TABLE amp_google_milestone_exports (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES amp_parent_followups(user_id) ON DELETE CASCADE,
  milestone text NOT NULL CHECK (milestone IN ('learner_added','invoice_started')),
  destination_key text NOT NULL,
  evidence_id uuid NOT NULL REFERENCES amp_ad_click_evidence(id) ON DELETE CASCADE,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_id uuid,
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  receipt jsonb,
  processing text,
  stopped_reason text,
  UNIQUE(user_id,milestone,destination_key)
);
CREATE INDEX amp_google_milestone_exports_due ON amp_google_milestone_exports(milestone,destination_key,created_at)
  WHERE receipt IS NULL AND stopped_reason IS NULL;
CREATE INDEX amp_google_milestone_exports_evidence ON amp_google_milestone_exports(evidence_id);
