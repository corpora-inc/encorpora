-- A class's reward switch can be unchosen while its limits are stored, as an
-- account's own already can (0203): a limit saved, or a child brought in, is
-- no word about the switch, so where the kind of account starts holds
-- (rewards/settings.ts, FAMILY_REWARDS_START_ON), and a child from another
-- family who joins later starts off. No default: a row says it, or it is null.
-- Metadata only: no row is read or written. A null is written only once
-- amp_rewards_start (0206) is on, when every server knows what it means.
ALTER TABLE amp_reward_class_settings
  ALTER COLUMN enabled DROP NOT NULL,
  ALTER COLUMN enabled DROP DEFAULT;
