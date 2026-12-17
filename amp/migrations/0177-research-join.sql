-- Joining the AMP study from `/research/pilot` (docs/research-join.md): an
-- application, a free account, a data-sharing choice, study access, practice.

-- The application, one per account and study. Facts about the learners'
-- setting, never a learner. Applying again updates it.
CREATE TABLE amp_research_applications (
  account_id text NOT NULL,
  study text NOT NULL CHECK (study ~ '^[a-z][a-z0-9-]{1,31}$'),
  role text NOT NULL CHECK (role IN ('parent','educator','learner')),
  learners integer NOT NULL CHECK (learners BETWEEN 1 AND 100000),
  bands text[] NOT NULL,
  setting text NOT NULL,
  place text NOT NULL,
  tests text[] NOT NULL,
  source text CHECK (source IS NULL OR length(source) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, study)
);

-- The data-sharing choice: who agreed (the account), to which words (the
-- consent text's version), when, and when it was taken back. A choice is
-- never edited: agreeing again after stopping is a new row. At most one is
-- in force per account and study.
CREATE TABLE amp_research_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL,
  study text NOT NULL CHECK (study ~ '^[a-z][a-z0-9-]{1,31}$'),
  version text NOT NULL CHECK (length(version) BETWEEN 1 AND 80),
  -- Who the person said they are on the application they agreed with.
  role text NOT NULL CHECK (role IN ('parent','educator','learner')),
  consented_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz CHECK (withdrawn_at IS NULL OR withdrawn_at >= consented_at)
);
CREATE UNIQUE INDEX amp_research_consents_in_force
  ON amp_research_consents (account_id, study) WHERE withdrawn_at IS NULL;
CREATE INDEX amp_research_consents_account ON amp_research_consents (account_id);

-- Study access is an access gift (docs/complimentary-access.md) made out to
-- the account, not to an address, with no term: source 'research', and no
-- months or recipient. Every other gift keeps both.
ALTER TABLE amp_access_gifts ALTER COLUMN months DROP NOT NULL;
ALTER TABLE amp_access_gifts ALTER COLUMN recipient_email DROP NOT NULL;
ALTER TABLE amp_access_gifts ADD CONSTRAINT amp_access_gifts_research_shape
  CHECK ((source = 'research') = (months IS NULL AND recipient_email IS NULL));

-- A learner who joins an account while its sharing choice is in force is
-- enrolled from that moment, whatever route adds them (a child added, a
-- visit kept, a trial adopted, a student moved to their parent). One moved
-- out of an account leaves that account's enrolment.
CREATE FUNCTION amp_research_enroll_learner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.account_id IS DISTINCT FROM OLD.account_id THEN
    UPDATE amp_research_participants
       SET withdrawn_at = GREATEST(enrolled_at, now())
     WHERE learner_id = NEW.id AND account_id <> NEW.account_id AND withdrawn_at IS NULL;
  END IF;
  IF NEW.deleted_at IS NULL AND NOT NEW.simulation THEN
    INSERT INTO amp_research_participants(study,learner_id,account_id,enrolled_at,consent_ref)
    SELECT c.study, NEW.id, NEW.account_id, now(), 'research-consent:' || c.id
      FROM amp_research_consents c
     WHERE c.account_id = NEW.account_id AND c.withdrawn_at IS NULL
    ON CONFLICT (study,learner_id) DO UPDATE SET
      enrolled_at = now(), account_id = EXCLUDED.account_id,
      consent_ref = EXCLUDED.consent_ref, withdrawn_at = NULL
    WHERE amp_research_participants.withdrawn_at IS NOT NULL;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER amp_research_enroll_learner
  AFTER INSERT OR UPDATE OF account_id ON amp_learners
  FOR EACH ROW EXECUTE FUNCTION amp_research_enroll_learner();

-- The steps of joining (src/analytics/events.ts `research_join`), after
-- the pay sheet's events of 0166, in `FUNNEL_EVENTS` order.
ALTER TABLE amp_funnel_events DROP CONSTRAINT amp_funnel_events_event_check;
ALTER TABLE amp_funnel_events ADD CONSTRAINT amp_funnel_events_event_check CHECK (event IN ('landing_view','try_click','placement_answer','placement_done','map_view','practice_answer','practice_skip','lesson_open','hint_use','mastery','email_saved','session_start','paywall_view','paywall_dismiss','plan_view','plan_select','checkout_start','checkout_return','purchase','learner_added','paid_practice_first','refund_requested','refund','level_check_view','purchase_attempt','purchase_action','trial_problem_view','auth_failure','page_view','problem_rendered','learning_request','client_error','external_runtime_error','account_session','auth_request','pitch_view','video_play','video_progress','buy_click','workbook_click','invite_view','video_seconds','first_interaction','pitch_buy_seen','starter_choice','allowance_pause_view','continue_click','setup_step','invoice_step','plans_view','ask_view','ask_click','ask_dismiss','pay_open','first_result_view','first_result_print','first_result_keep_going','show_grown_up','checkpoint_view','checkpoint_keep_going','checkpoint_print','visit_start','visit_answer','visit_result_view','visit_keep_click','visit_sign_in_click','visit_resume','visit_unavailable','visit_carried','school_door','pay_method','pay_step','research_join','library_view','library_check','library_video','library_ask_view','library_ask_click','library_ask_dismiss','library_pitch_view','library_pitch_click'));
