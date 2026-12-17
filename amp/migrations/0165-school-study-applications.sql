-- Applications to the AMP study from schools and districts (`/schools/study`,
-- docs/schools.md, "Two ways in"). One staff contact and facts about a school
-- or district: never a student. Not research data and not enrolment: an
-- application opens a conversation; the study's design isn't settled.
--
-- One row per address and school or district; applying again updates it.
-- Kept until the account with the same address is deleted, or the applicant
-- asks (account/delete-account.ts), as the pilot list is.
CREATE TABLE amp_school_study_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The signed-in AMP account that applied, if any.
  account_id text,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('teacher','coach','school-leader','district-leader','other')),
  email text NOT NULL,
  phone text,
  applying_for text NOT NULL CHECK (applying_for IN ('school','district')),
  institution text NOT NULL,
  state text NOT NULL,
  sector text NOT NULL CHECK (sector IN ('public','charter','private','other')),
  bands text[] NOT NULL,
  students integer NOT NULL CHECK (students BETWEEN 1 AND 1000000),
  teachers integer NOT NULL CHECK (teachers BETWEEN 1 AND 100000),
  program text NOT NULL,
  minutes text NOT NULL CHECK (minutes IN ('under-30','30-60','60-90','over-90','unsure')),
  devices text NOT NULL CHECK (devices IN ('one-each','shared','paper')),
  tests text[] NOT NULL,
  test_frequency text NOT NULL CHECK (test_frequency IN ('yearly','fall-spring','three-plus')),
  share_scores text NOT NULL CHECK (share_scores IN ('yes','maybe','no')),
  start_later text NOT NULL CHECK (start_later IN ('yes','maybe','no')),
  can_sign boolean NOT NULL,
  signer text,
  start_when text NOT NULL CHECK (start_when IN ('2027-01','2027-spring','2027-fall','unsure')),
  why text NOT NULL,
  -- Where we are with it: we reply to every application.
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','replied','chosen','waitlist','declined')),
  replied_at timestamptz,
  -- The notice to the company mailbox, when it went.
  notice_sent_at timestamptz,
  -- The applicant's confirmation: sent, or held (its template not yet
  -- approved, or this address had one in the last day).
  applicant_mail text NOT NULL DEFAULT 'held' CHECK (applicant_mail IN ('sent','held')),
  applicant_mailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX amp_school_study_applications_applicant
  ON amp_school_study_applications (lower(email), lower(institution));
CREATE INDEX amp_school_study_applications_account
  ON amp_school_study_applications (account_id) WHERE account_id IS NOT NULL;

-- The two doors on `/schools` and the application's start and send, after
-- the visit's events of 0164: src/analytics/events.ts `FUNNEL_EVENTS`, in its
-- order.
ALTER TABLE amp_funnel_events DROP CONSTRAINT amp_funnel_events_event_check;
ALTER TABLE amp_funnel_events ADD CONSTRAINT amp_funnel_events_event_check CHECK (event IN ('landing_view','try_click','placement_answer','placement_done','map_view','practice_answer','practice_skip','lesson_open','hint_use','mastery','email_saved','session_start','paywall_view','paywall_dismiss','plan_view','plan_select','checkout_start','checkout_return','purchase','learner_added','paid_practice_first','refund_requested','refund','level_check_view','purchase_attempt','purchase_action','trial_problem_view','auth_failure','page_view','problem_rendered','learning_request','client_error','external_runtime_error','account_session','auth_request','pitch_view','video_play','video_progress','buy_click','workbook_click','invite_view','video_seconds','first_interaction','pitch_buy_seen','starter_choice','allowance_pause_view','continue_click','setup_step','invoice_step','plans_view','ask_view','ask_click','ask_dismiss','pay_open','first_result_view','first_result_print','first_result_keep_going','show_grown_up','checkpoint_view','checkpoint_keep_going','checkpoint_print','visit_start','visit_answer','visit_result_view','visit_keep_click','visit_sign_in_click','visit_resume','visit_unavailable','visit_carried','school_door'));
