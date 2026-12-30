-- The place rule (docs/research-join.md, "Keeping a place"): a study account
-- that has not practiced is told, given time, then its free study access
-- lapses, and it can take the place back. Nothing here acts: the rule is off
-- until the follow-up job's AMP_PARENT_FOLLOWUP_STAGES names `study_lapse`
-- (src/parent-followup/study-place/run.ts).
--
-- One row per account and quiet period: the notice, and what became of it.
-- At most one is open per account and study. Practice after a notice closes
-- it, so a later quiet period gets a notice of its own.
CREATE TABLE amp_study_place_notices (
  id uuid PRIMARY KEY,
  account_id text NOT NULL,
  study text NOT NULL,
  -- What the quiet period is counted from: the last activity of anyone the
  -- place covers, or the day the place was taken when that is later.
  quiet_since timestamptz NOT NULL,
  -- How the account is told: a mail, or, for an account whose address was
  -- never confirmed, only the notice in the app.
  channel text NOT NULL CHECK (channel IN ('mail','app')),
  -- Days from the notice to the earliest lapse: 14, or 30 for a member who
  -- joined under the first words (src/research/join-terms.ts).
  notice_days integer NOT NULL CHECK (notice_days > 0),
  -- The time zone the notice's days are named in, kept from when it was
  -- made: the day a mail named is the day the rule reads, whatever the
  -- account's zone becomes.
  zone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- When the notice counts from: the mail provider accepted it, or, in the
  -- app, the row was made. Nobody lapses while this is NULL.
  noticed_at timestamptz,
  -- The last reminder was queued.
  reminded_at timestamptz,
  lapsed_at timestamptz,
  restored_at timestamptz,
  closed_at timestamptz,
  -- Why it closed: someone practiced; the lapsed place was taken back; the
  -- account stopped sharing; the rule stopped reading the account (it
  -- bought a plan, say); its mail could not be sent, so the account is told
  -- again with a notice of its own; the days in which it could lapse passed
  -- (the rule was off, the job down, a reminder not sent), so it is void and
  -- the account gets a fresh notice with a fresh date.
  closed_reason text CHECK (closed_reason IN ('practiced','restored','left','exempt','unsent','expired')),
  CHECK ((closed_at IS NULL) = (closed_reason IS NULL)),
  CHECK (lapsed_at IS NULL OR noticed_at IS NOT NULL),
  CHECK (restored_at IS NULL OR lapsed_at IS NOT NULL)
);
CREATE UNIQUE INDEX amp_study_place_notices_open ON amp_study_place_notices(account_id,study) WHERE closed_at IS NULL;
CREATE INDEX amp_study_place_notices_account ON amp_study_place_notices(account_id,study,created_at);
-- The brake counts a day's lapses (src/research/join-terms.ts PLACE_LAPSES_PER_DAY).
CREATE INDEX amp_study_place_notices_lapsed ON amp_study_place_notices(study,lapsed_at) WHERE lapsed_at IS NOT NULL;

-- The operator's stop (pipeline commands hold-study-places and
-- release-study-places): while one is open nobody is told, reminded or
-- lapsed, and no screen says "held until". Every run reads it.
CREATE TABLE amp_study_place_holds (
  id uuid PRIMARY KEY,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  held_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  release_reason text CHECK (length(btrim(release_reason)) BETWEEN 1 AND 500),
  CHECK ((released_at IS NULL) = (release_reason IS NULL))
);
CREATE UNIQUE INDEX amp_study_place_hold_open ON amp_study_place_holds((released_at IS NULL)) WHERE released_at IS NULL;

-- The lane's own state, one row per study: when a run last had the rule on,
-- NULL once a run found it off (the screens say "held until" only while it
-- is on), and until when its mail waits for the provider's next day.
CREATE TABLE amp_study_place_lane (
  study text PRIMARY KEY,
  ran_at timestamptz,
  mail_paused_until timestamptz
);

-- The rule's mails are outbox rows of their own stage, one per notice and
-- kind, study-place-<kind>-<notice id>, so the outbox's UNIQUE(user_id,stage)
-- holds each to one row, and a later quiet period has rows of its own.
ALTER TABLE amp_parent_followup_outbox
  DROP CONSTRAINT amp_parent_followup_outbox_stage_check,
  ADD CONSTRAINT amp_parent_followup_outbox_stage_check
    CHECK (stage IN ('welcome','reminder','nudge','first_result','progress','trial_end',
      'come_back','quiet_workbook','after_trial') OR stage ~ '^weekly-\d{4}-\d{2}-\d{2}$'
      OR stage ~ '^study-place-(notice|reminder|lapsed)-[0-9a-f]{32}$');
CREATE INDEX amp_parent_followup_study_place ON amp_parent_followup_outbox(available_at)
  WHERE stage LIKE 'study-place-%' AND accepted_at IS NULL AND stopped_at IS NULL;
