# Turning games on where they start

The release that carries migrations 0204 to 0206 serves with `amp_rewards_start.enabled` off. While it is off, a server reads and writes rewards as the release before it did ([rewards](rewards.md#turning-starts-on)), so old and new servers agree during the rollout. The next release turns it on. `tests/rewards-start.integration.ts` runs the two migrations below as they are written here.

## Before

1. No server of a release before 0206 is left, and none will be deployed again: `scripts/release-status.sh` names the live release, and its rollout has finished. An older server reads an unchosen switch as "off" and drops the limits saved with it.
2. The public privacy notice's rewards paragraph says that games start on for a family's own children and for an adult learning for themselves.

## The pull request

Add these two files to `migrations/`, with the next free numbers, in this order. Nothing else changes. Starts are turned on first, so no "on" is stored for an account from the public games after the second file has cleared them.

`0207-rewards-start-on.sql`:

```sql
-- Games start on for a family's own children and for an adult learning for
-- themselves, and a school's word holds for its classes (docs/rewards.md,
-- "Turning starts on"). Every server that is left reads this row. It waits for
-- a stored start under way (startOwnRewards, src/rewards/own.ts).
UPDATE amp_rewards_start SET enabled=true;
```

`0208-unchosen-arcade-families.sql`:

```sql
-- migrate:batches
-- A family made from the public games had its start stored as an "on", which
-- spoke for every child who joined its class, another family's too. No one
-- chose it (a choice has its person in updated_by), and a family starts on
-- now, so it goes back to unchosen: on for the family's own children. 500
-- classes at a time, each batch committed: no lock is held across them.
WITH batch AS (
  SELECT s.class_id FROM amp_reward_class_settings s
  JOIN amp_families f ON f.class_id=s.class_id
  JOIN amp_parent_followups p ON f.account_id='amp|'||p.user_id
  WHERE p.entry_label='pitch-arcade' AND s.enabled AND s.updated_by IS NULL
  ORDER BY s.class_id LIMIT 500 FOR UPDATE OF s
)
UPDATE amp_reward_class_settings s SET enabled=NULL
FROM batch WHERE s.class_id=batch.class_id;
```

## After

1. `SELECT enabled FROM amp_rewards_start` is `t`.
2. None is left to clear; this is 0:

   ```sql
   SELECT count(*) FROM amp_reward_class_settings s
   JOIN amp_families f ON f.class_id=s.class_id
   JOIN amp_parent_followups p ON f.account_id='amp|'||p.user_id
   WHERE p.entry_label='pitch-arcade' AND s.enabled AND s.updated_by IS NULL;
   ```

3. A family that never chose opens Today: it says "Games are on" once, and its child's practice has the badge. A school's class that never chose is still off.
4. The API's log has no new `[rewards]` lines, and practice's timings are as they were.

## Turning it off again

`UPDATE amp_rewards_start SET enabled=false;` is enough, at any time, with this release or a later one serving: starts are off at the next request, and what was saved stays. A family from the public games whose stored "on" was cleared is then off like any other. A release before 0206 must not serve once this has been on. If one has to, first run `UPDATE amp_reward_class_settings SET enabled=false WHERE enabled IS NULL;`.
