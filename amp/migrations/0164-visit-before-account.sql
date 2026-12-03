-- Answering before an account (docs/parent-signup.md, "Answering before an
-- account"). A visitor's answers live in their browser; the server keeps none
-- of them until they make an account. Then the learner made from the visit
-- keeps two things:
--
-- `visit_start`: where the visit started ("Where should practice start?",
-- src/learning/visit-start.ts). It sets the learner's starting estimate ahead
-- of a birth year, so the level after signing up is the one the visit showed.
-- `visit_digest`: a hash naming the visit (never the visit's own name), so
-- one visit makes one learner and a retried keep finds the learner it made.
ALTER TABLE amp_learners
  ADD COLUMN visit_start text CHECK (visit_start IN ('k-2','3-5','6-8','algebra-1','geometry','algebra-2','precalculus','not-sure')),
  ADD COLUMN visit_digest text;
CREATE UNIQUE INDEX amp_learners_visit_digest ON amp_learners(visit_digest) WHERE visit_digest IS NOT NULL;

-- The visit's events, after the checkpoints' of 0163: src/analytics/events.ts
-- `FUNNEL_EVENTS`, in its order.
ALTER TABLE amp_funnel_events DROP CONSTRAINT amp_funnel_events_event_check;
ALTER TABLE amp_funnel_events ADD CONSTRAINT amp_funnel_events_event_check CHECK (event IN ('landing_view','try_click','placement_answer','placement_done','map_view','practice_answer','practice_skip','lesson_open','hint_use','mastery','email_saved','session_start','paywall_view','paywall_dismiss','plan_view','plan_select','checkout_start','checkout_return','purchase','learner_added','paid_practice_first','refund_requested','refund','level_check_view','purchase_attempt','purchase_action','trial_problem_view','auth_failure','page_view','problem_rendered','learning_request','client_error','external_runtime_error','account_session','auth_request','pitch_view','video_play','video_progress','buy_click','workbook_click','invite_view','video_seconds','first_interaction','pitch_buy_seen','starter_choice','allowance_pause_view','continue_click','setup_step','invoice_step','plans_view','ask_view','ask_click','ask_dismiss','pay_open','first_result_view','first_result_print','first_result_keep_going','show_grown_up','checkpoint_view','checkpoint_keep_going','checkpoint_print','visit_start','visit_answer','visit_result_view','visit_keep_click','visit_sign_in_click','visit_resume','visit_unavailable','visit_carried'));
