-- The education-funds program an account pays with (docs/funded-purchases.md,
-- "The account's program"): Arizona ESA, Arkansas EFA, New Hampshire EFA, or
-- none. One row per account, read by `/me` as `fundedProgram`, so every visit
-- and device opens paying on that program's tab.
--
-- `program` NULL is the account's own "none": an arrival from an ad never
-- replaces it. `source` says how it was learned: `arrival` (the program the
-- sign-up arrived with), `invoice` (an invoice the account claimed) or
-- `account` (chosen on Plans). An arrival fills only an empty row; an invoice
-- replaces anything but the account's own choice; the account's choice
-- replaces anything.
--
-- This is separate from `amp_parent_followups.program`, which is the sign-up's
-- attribution: later sign-up intents overwrite it and its changes move the
-- acquisition contact's time zone (0155), so it is never edited from here.
-- Deleted with the account (account/delete-account.ts, `ACCOUNT_TABLES`) and
-- included in its export.
CREATE TABLE amp_account_programs (
 account_id text PRIMARY KEY,
 program text CHECK (program IN ('ar-efa','az-esa','nh-efa')),
 source text NOT NULL CHECK (source IN ('arrival','invoice','account')),
 updated_at timestamptz NOT NULL DEFAULT now()
);

-- Accounts that arrived with a program before this table: their sign-up's
-- program, as an arrival.
INSERT INTO amp_account_programs(account_id,program,source,updated_at)
SELECT 'amp|'||user_id,program,'arrival',now()
  FROM amp_parent_followups
 WHERE program IS NOT NULL
ON CONFLICT (account_id) DO NOTHING;

-- The asks to buy and the screens they open (features/ask, features/plans,
-- the pay sheet): src/analytics/events.ts `FUNNEL_EVENTS`, in its order.
ALTER TABLE amp_funnel_events DROP CONSTRAINT amp_funnel_events_event_check;
ALTER TABLE amp_funnel_events ADD CONSTRAINT amp_funnel_events_event_check CHECK (event IN ('landing_view','try_click','placement_answer','placement_done','map_view','practice_answer','practice_skip','lesson_open','hint_use','mastery','email_saved','session_start','paywall_view','paywall_dismiss','plan_view','plan_select','checkout_start','checkout_return','purchase','learner_added','paid_practice_first','refund_requested','refund','level_check_view','purchase_attempt','purchase_action','trial_problem_view','auth_failure','page_view','problem_rendered','learning_request','client_error','external_runtime_error','account_session','auth_request','pitch_view','video_play','video_progress','buy_click','workbook_click','invite_view','video_seconds','first_interaction','pitch_buy_seen','starter_choice','allowance_pause_view','continue_click','setup_step','invoice_step','plans_view','ask_view','ask_click','ask_dismiss','pay_open'));
