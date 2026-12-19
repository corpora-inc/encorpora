-- When the tab that holds a market session took it (docs/rewards.md,
-- "Check-ins"), by the server's clock. A word from another tab says the
-- latest such time its page has seen; a word older than the last takeover
-- (a late request from a page that has gone on, or gone) changes nothing.
-- Null on a session opened before this column: any word may take it, as
-- before.
ALTER TABLE amp_reward_sessions ADD COLUMN tab_since timestamptz;
