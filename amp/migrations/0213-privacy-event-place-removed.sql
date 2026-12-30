-- A place removed whole (schools/org-delete.ts) is recorded for the other
-- adults who had a staff row in it, as a learner's deletion is recorded for
-- the account it was done on. Until now it left them no record: a co-teacher
-- of a school its only admin deleted, a family's second parent when the
-- first deletes the account. The row holds the account and the removal's
-- own time, nothing of the place or of anyone in it, and goes after 90 days
-- with the rest of the privacy activity log.
--
-- The study's place rule reads it (docs/research-join.md, "Keeping a
-- place"): practice in a class that no longer exists cannot be read, so the
-- removal counts as activity on its own day.
ALTER TABLE amp_privacy_events DROP CONSTRAINT amp_privacy_events_action_check;
ALTER TABLE amp_privacy_events ADD CONSTRAINT amp_privacy_events_action_check CHECK(action IN ('learner.renamed','learner.birth-year-changed','learner.learning-deleted','account.learning-deleted','consent.withdrawn','export.started','export.completed','learner.retention-deleted','place.removed'));
