-- Three more Google conversions (docs/signup-conversions.md#google-milestone-conversions):
-- a family account's learners practice on a second day, five of them have
-- practiced, and a teacher's account makes its first class. Each still
-- carries only the original click, a random reference and the time, one per
-- account (`occurrence` empty). None reads a student of a school's class.
-- Widening only: a pod of the release before writes names both checks allow.
-- The outbox holds one row per reported step, so the recheck under the
-- table's lock is brief; the scheduled measurement job is its only writer
-- besides deletion, and no learner's request reads it.
ALTER TABLE amp_google_milestone_exports
  DROP CONSTRAINT amp_google_milestone_exports_milestone_check,
  ADD CONSTRAINT amp_google_milestone_exports_milestone_check
    CHECK (milestone IN ('learner_added','invoice_started','first_answer','answers_20','study_joined',
      'second_day','learners_5','class_made'));
