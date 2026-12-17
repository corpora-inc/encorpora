-- Three more Google conversions (docs/signup-conversions.md#google-milestone-conversions):
-- the account's first answer, 20 answers within 30 days of signup, and a
-- join of the AMP study. Each still carries only the original click, a random
-- reference and the time.

-- The Google click a study join came from: the last one observed on the
-- browser's journey (or the account's signup journey) before the join,
-- bound once, inside the join's own transaction. Goes with the choice and
-- with the click evidence: withdrawal, expiry and deletion remove it.
CREATE TABLE amp_ad_study_join_attribution (
  consent_id uuid PRIMARY KEY REFERENCES amp_research_consents(id) ON DELETE CASCADE,
  account_id text NOT NULL CHECK (account_id LIKE 'amp|%'),
  click_id uuid NOT NULL REFERENCES amp_ad_click_evidence(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX amp_ad_study_join_attribution_click ON amp_ad_study_join_attribution(click_id);
CREATE INDEX amp_ad_study_join_attribution_account ON amp_ad_study_join_attribution(account_id);

-- The milestone outbox takes the three new events. A study join is one per
-- join (`occurrence` is its choice's id); the others are one per account
-- (`occurrence` empty). An account that joins the study may have no signup
-- follow-up record, so rows go with the sign-in account itself.
ALTER TABLE amp_google_milestone_exports
  DROP CONSTRAINT amp_google_milestone_exports_milestone_check,
  ADD CONSTRAINT amp_google_milestone_exports_milestone_check
    CHECK (milestone IN ('learner_added','invoice_started','first_answer','answers_20','study_joined')),
  ADD COLUMN occurrence text NOT NULL DEFAULT '' CHECK (length(occurrence) <= 64),
  DROP CONSTRAINT amp_google_milestone_exports_user_id_fkey,
  ADD CONSTRAINT amp_google_milestone_exports_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES amp_auth_users(id) ON DELETE CASCADE,
  DROP CONSTRAINT amp_google_milestone_exports_user_id_milestone_destination__key,
  ADD CONSTRAINT amp_google_milestone_exports_occurrence_key
    UNIQUE (user_id, milestone, destination_key, occurrence),
  ADD CONSTRAINT amp_google_milestone_exports_occurrence_shape
    CHECK ((milestone = 'study_joined') = (occurrence <> ''));
