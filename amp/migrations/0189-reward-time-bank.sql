-- The time bank (docs/rewards.md). Every amount is whole seconds: a right
-- answer adds time to a learner's bank, and the server meters what the
-- market, the studio and games spend, in one session per learner. Every
-- number comes from the reward variables (src/rewards/variables.ts), and
-- each ledger row and session names the values that produced it.
--
-- Rewards have reached no learner yet (AMP_REWARDS is unset everywhere), so
-- any rows from 0188 are a preview's: their points become seconds (one
-- point was one minute).

-- The values in force when a row was written: the policy's version and the
-- effective value of every reward variable, by id. Shared by every row with
-- the same values; it holds nothing about a person.
CREATE TABLE amp_reward_terms (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{64}$'),
  policy_version text NOT NULL CHECK (length(policy_version) BETWEEN 1 AND 100),
  "values" jsonb NOT NULL CHECK (jsonb_typeof("values")='object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- What 0188's rows were paid under, for the rows converted below.
INSERT INTO amp_reward_terms(id,policy_version,"values")
VALUES (repeat('0',64),'rewards-default-v1','{"converted-from":"points, one a minute"}');

-- The ledger, in seconds.
ALTER TABLE amp_reward_ledger DISABLE TRIGGER amp_reward_ledger_no_update;
ALTER TABLE amp_reward_ledger DROP CONSTRAINT amp_reward_ledger_reason_check;
ALTER TABLE amp_reward_ledger DROP CONSTRAINT amp_reward_ledger_check;
ALTER TABLE amp_reward_ledger DROP CONSTRAINT amp_reward_ledger_amount_check;
UPDATE amp_reward_ledger SET amount=amount*60;
ALTER TABLE amp_reward_ledger ENABLE TRIGGER amp_reward_ledger_no_update;
ALTER TABLE amp_reward_ledger
  ADD COLUMN terms_id text REFERENCES amp_reward_terms(id);
-- 0188's rows: converted under the terms above.
ALTER TABLE amp_reward_ledger DISABLE TRIGGER amp_reward_ledger_no_update;
UPDATE amp_reward_ledger SET terms_id=repeat('0',64);
ALTER TABLE amp_reward_ledger ENABLE TRIGGER amp_reward_ledger_no_update;
ALTER TABLE amp_reward_ledger ALTER COLUMN terms_id SET NOT NULL;
ALTER TABLE amp_reward_ledger ADD CONSTRAINT amp_reward_ledger_reason_check
  CHECK (reason IN (
    -- Earned: a right answer, its bonus after a miss, active practice
    -- minutes, a game's award.
    'correct','correct-after-miss','active-time','game-award',
    -- Spent: an item, a market session.
    'purchase','market',
    -- 0188's, kept for its converted rows.
    'lesson-then-correct','session-finished','active-days','game-time'));
-- Earned rows are positive and spent rows negative. A row for active
-- minutes may be 0: the minutes were counted while the bank was full.
ALTER TABLE amp_reward_ledger ADD CONSTRAINT amp_reward_ledger_sign_check
  CHECK (CASE WHEN reason IN ('purchase','market','game-time') THEN amount<0
              WHEN reason='active-time' THEN amount>=0
              ELSE amount>0 END);
CREATE INDEX amp_reward_ledger_terms ON amp_reward_ledger(terms_id);

-- A class's dials: the adults' choices of the reward variables
-- (`DialId`, by variable id). A dial not named takes the policy's value.
ALTER TABLE amp_reward_class_settings
  ADD COLUMN dials jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(dials)='object');
-- 0188's game minutes a day (0 to 240) become the daily limit, held in the
-- registry's range (`limit.dailySeconds`, 60 to 14400): 0, no games, is its
-- strictest, one minute.
UPDATE amp_reward_class_settings
  SET dials=jsonb_build_object('limit.dailySeconds',LEAST(GREATEST(daily_play_minutes*60,60),14400))
  WHERE daily_play_minutes IS NOT NULL;
ALTER TABLE amp_reward_class_settings DROP COLUMN daily_play_minutes;

-- 0188's policies under their new names.
UPDATE amp_reward_policy_assignments SET policy_version='time-bank-v1'
  WHERE policy_version='rewards-default-v1';
UPDATE amp_reward_policy_assignments SET policy_version='none-v1'
  WHERE policy_version='rewards-none-v1';

-- A learner's time in the market: one open session at a time. The page
-- checks in with what it is doing; the server charges the time since the
-- last check-in at that activity's rate, never past the bank or the day's
-- limit. One ledger row (`ledger_id`) is written when it closes. A session
-- belongs to one of the learner's days: at midnight it closes and the
-- next one goes on.
CREATE TABLE amp_reward_sessions (
  id uuid PRIMARY KEY,
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  terms_id text NOT NULL REFERENCES amp_reward_terms(id),
  policy_version text NOT NULL,
  -- The learner's own day the charges belong to, for the daily limit.
  day date NOT NULL,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  -- What the page last said it was doing, and whether the learner was
  -- there (a hidden tab, a game loading: not active, not charged).
  activity text NOT NULL CHECK (activity ~ '^(hub|studio|(game|film):[a-z][a-z0-9-]{0,63})$'),
  active boolean NOT NULL,
  last_seen_at timestamptz NOT NULL,
  -- The tab that holds the session, and the count of its last check-in
  -- counted: another tab's hidden word changes nothing, and an older word
  -- from this one is not counted after a newer.
  tab_id text NOT NULL CHECK (length(tab_id) BETWEEN 1 AND 100),
  tab_seq bigint NOT NULL CHECK (tab_seq>=0),
  -- Seconds charged so far, with the fraction kept; the ledger row is its
  -- whole seconds, rounded down.
  charged numeric NOT NULL DEFAULT 0 CHECK (charged>=0),
  -- Wall seconds active, and of those in games: the report's minutes.
  active_seconds numeric NOT NULL DEFAULT 0 CHECK (active_seconds>=0),
  game_seconds numeric NOT NULL DEFAULT 0 CHECK (game_seconds>=0),
  -- When the bank or the day's limit ran out; in a game the round has
  -- `round.graceSeconds` more, uncharged.
  ran_out_at timestamptz,
  ran_out text CHECK (ran_out IN ('bank','daily-limit')),
  ended_at timestamptz,
  -- Wall-clock seconds from opening to the close, beside what it charged:
  -- for analysis only (the server cannot see who was there).
  open_seconds numeric GENERATED ALWAYS AS (EXTRACT(EPOCH FROM ended_at-started_at)) STORED,
  -- `terms`: an adult's change reached the session; the rest goes on in
  -- the next, under the new values.
  end_reason text CHECK (end_reason IN ('saved','lapsed','bank','daily-limit','midnight','rewards-off','terms')),
  ledger_id uuid REFERENCES amp_reward_ledger(id) ON DELETE SET NULL,
  CHECK ((ended_at IS NULL) = (end_reason IS NULL)),
  CHECK ((ran_out_at IS NULL) = (ran_out IS NULL))
);
CREATE UNIQUE INDEX amp_reward_sessions_open ON amp_reward_sessions(learner_id) WHERE ended_at IS NULL;
CREATE INDEX amp_reward_sessions_learner_day ON amp_reward_sessions(learner_id, day);

-- 0188's visits and bought game minutes are no longer written. Their
-- tables stay, read by the exports and removed with a learner, until a
-- later migration drops them.
