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
-- How many are left. The runner records the file as done only at 0.
SELECT count(*) FROM amp_reward_class_settings s
JOIN amp_families f ON f.class_id=s.class_id
JOIN amp_parent_followups p ON f.account_id='amp|'||p.user_id
WHERE p.entry_label='pitch-arcade' AND s.enabled AND s.updated_by IS NULL;
