-- The AMP study has a fixed number of places (docs/research-join.md,
-- "Places"). An account that asks to join while every place is taken is not
-- joined: its application is kept, with the time it first asked, so it can
-- be written to when a place opens. Cleared when the account joins.
ALTER TABLE amp_research_applications ADD COLUMN waiting_since timestamptz;
