-- Games start on for a family's own children and for an adult learning for
-- themselves, and a school's word holds for its classes (docs/rewards.md,
-- "Turning starts on"). Every server that is left reads this row. It waits for
-- a stored start under way (startOwnRewards, src/rewards/own.ts).
UPDATE amp_rewards_start SET enabled=true;
