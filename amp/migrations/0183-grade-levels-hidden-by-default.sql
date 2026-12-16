-- Grade levels are hidden from a child until a grown-up turns them on
-- (learning/practice-settings.ts `gradeLevelShownFor`). Before, an unset
-- "Show grade level" read as on, and every saved practice state stored that
-- default as `true`. A stored `true` that no grown-up chose is cleared, so it
-- reads as unset; a grown-up's own choice, on or off, stays.
UPDATE amp_practice_settings s
SET state = s.state - 'gradeLevelShown', updated_at = now()
WHERE s.state->>'gradeLevelShown' = 'true'
  AND COALESCE((
    SELECT c.change->>'shown' FROM amp_practice_changes c
    WHERE c.learner_id = s.learner_id AND c.change->>'kind' = 'gradeLevel'
    ORDER BY c.created_at DESC LIMIT 1
  ), '') <> 'true';
