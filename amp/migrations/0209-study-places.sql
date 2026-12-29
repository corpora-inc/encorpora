-- The AMP study has a fixed number of places (docs/research-join.md,
-- "Places"). An account that asks to join while every place is taken is not
-- joined: its application is kept, with the time it first asked, so it can
-- be written to when a place opens. Cleared when the account joins.
ALTER TABLE amp_research_applications ADD COLUMN waiting_since timestamptz;

-- Counting a study's places reads its choices in force. The index that keeps
-- one choice in force per account leads with the account and holds every
-- study's rows (the standing research use has about one per account), so a
-- count by study would read them all. This one finds a study's own.
CREATE INDEX amp_research_consents_study_in_force
  ON amp_research_consents (study) WHERE withdrawn_at IS NULL;
