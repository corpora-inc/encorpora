-- A class's reward switch can be unchosen while its limits are stored, as an
-- account's own already can (0203): a limit saved, or a child brought in, is
-- no word about the switch, so where the kind of account starts holds
-- (rewards/settings.ts, FAMILY_REWARDS_START_ON), and a child from another
-- family who joins later starts off. No default: a row says it, or it is null.
ALTER TABLE amp_reward_class_settings
  ALTER COLUMN enabled DROP NOT NULL,
  ALTER COLUMN enabled DROP DEFAULT;

-- A family made from the public games was given its start as a stored "on",
-- which spoke for every child who joined its class, another family's too. No
-- one chose it (a choice has its person in updated_by), and a family starts on
-- now, so it goes back to unchosen: on for the family's own children.
UPDATE amp_reward_class_settings s SET enabled=NULL
FROM amp_families f JOIN amp_parent_followups p ON f.account_id='amp|'||p.user_id
WHERE f.class_id=s.class_id AND p.entry_label='pitch-arcade'
  AND s.enabled AND s.updated_by IS NULL;
