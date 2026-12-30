/**
 * Whether rewards start on at all (migration 0206): one row, off until a
 * deployment turns it on (docs/rewards-switch-on.md). While it is off a server
 * reads and writes rewards as the release before this one did, so the two can
 * serve side by side: every kind of account starts off, a school has no word
 * over its classes, an unchosen switch is stored as "off", and an account made
 * from the public games is given its "on". It is read inside the queries a
 * request makes anyway, so it costs practice none of its own.
 */
export const REWARDS_START_ON_SQL =
  "(SELECT enabled FROM amp_rewards_start WHERE singleton)";
