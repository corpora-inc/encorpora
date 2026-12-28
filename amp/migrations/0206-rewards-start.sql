-- Whether games start on where the product says so (rewards/settings.ts), with
-- everything that comes with it: an unchosen switch stored as null, no start
-- stored for the public games' accounts, and a school's word over its classes.
-- Expand/enable rollout (docs/rewards-switch-on.md): while it is off, a server
-- reads and writes rewards as the release before did, so both serve side by
-- side. Turn it on only when no server of that release is left.
CREATE TABLE amp_rewards_start (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false
);
INSERT INTO amp_rewards_start DEFAULT VALUES;
