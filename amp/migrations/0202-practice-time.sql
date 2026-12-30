-- Practice time is time working math: a problem on screen, or its help
-- (src/learning/practice-time.ts, the one definition). A learner's week
-- (amp_learner_weeks.active_ms) added every surface's active time, so a
-- game's, the market's and every other screen's minutes read as practice
-- in a school's weekly views. From here a week adds practice surfaces only.
-- amp_active_days keeps every surface as it was: nothing stored there
-- changes, and the daily reads choose the practice surfaces themselves.
--
-- Weeks already stored are not rewritten here. They are recomputed from
-- amp_active_days, which holds each surface apart, by
-- scripts/recompute-practice-weeks.ts (a dry run unless told to apply).
--
-- A student's active time is credited on one clock, whichever sign-in sends
-- it, so two devices at once never count the same minute twice. credited_at
-- is when a sign-in's heartbeat was last credited. last_seen_at cannot say
-- it: any request moves that, and an open page that sends no active time
-- would take a working device's minutes.
ALTER TABLE amp_student_sessions ADD COLUMN credited_at timestamptz;

CREATE OR REPLACE FUNCTION amp_add_active_week() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  added bigint := NEW.active_ms;
BEGIN
  IF current_setting('amp.rollup_weeks',true)='deferred' THEN RETURN NEW; END IF;
  -- The same list as PRACTICE_SURFACES (tests/practice-time.integration.ts).
  IF NEW.surface NOT IN ('practice','feedback','hint','example','lesson','video') THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' THEN added := NEW.active_ms-OLD.active_ms; END IF;
  INSERT INTO amp_learner_weeks(learner_id,week,active_ms,lesson_ms,hint_ms,video_ms,example_ms)
  VALUES(NEW.learner_id,date_trunc('week',NEW.day)::date,GREATEST(added,0),
    CASE WHEN NEW.surface='lesson' THEN GREATEST(added,0) ELSE 0 END,
    CASE WHEN NEW.surface='hint' THEN GREATEST(added,0) ELSE 0 END,
    CASE WHEN NEW.surface='video' THEN GREATEST(added,0) ELSE 0 END,
    CASE WHEN NEW.surface='example' THEN GREATEST(added,0) ELSE 0 END)
  ON CONFLICT(learner_id,week) DO UPDATE SET
    active_ms=GREATEST(amp_learner_weeks.active_ms+added,0),
    lesson_ms=GREATEST(amp_learner_weeks.lesson_ms+CASE WHEN NEW.surface='lesson' THEN added ELSE 0 END,0),
    hint_ms=GREATEST(amp_learner_weeks.hint_ms+CASE WHEN NEW.surface='hint' THEN added ELSE 0 END,0),
    video_ms=GREATEST(amp_learner_weeks.video_ms+CASE WHEN NEW.surface='video' THEN added ELSE 0 END,0),
    example_ms=GREATEST(amp_learner_weeks.example_ms+CASE WHEN NEW.surface='example' THEN added ELSE 0 END,0);
  RETURN NEW;
END $$;
