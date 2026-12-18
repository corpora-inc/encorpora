-- Rewards (docs/rewards.md): points earned by practice, spent in a timed
-- market visit on avatar items and game minutes. Off for every class until
-- its teacher or parent turns it on (amp_reward_class_settings).

-- A class's controls. No row: rewards are off for the class.
CREATE TABLE amp_reward_class_settings (
  class_id uuid PRIMARY KEY REFERENCES amp_classes(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  -- When the market may open: any time, once the learner has practiced
  -- today, or on the listed weekdays (0 Sunday … 6 Saturday, learner's zone).
  market_opens text NOT NULL DEFAULT 'always'
    CHECK (market_opens IN ('always','after-practice','days')),
  market_days smallint[] NOT NULL DEFAULT ARRAY[]::smallint[]
    CHECK (market_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  practice_answers integer NOT NULL DEFAULT 20
    CHECK (practice_answers BETWEEN 1 AND 500),
  -- Game minutes a day; null: the policy's cap alone.
  daily_play_minutes integer CHECK (daily_play_minutes BETWEEN 0 AND 240),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES amp_people(id) ON DELETE SET NULL
);

-- Which policy (src/rewards/policy.ts) a learner or a class runs under,
-- append-only: the latest row for a scope is in force, and every change is
-- kept with its time.
CREATE TABLE amp_reward_policy_assignments (
  id uuid PRIMARY KEY,
  learner_id text REFERENCES amp_learners(id) ON DELETE CASCADE,
  class_id uuid REFERENCES amp_classes(id) ON DELETE CASCADE,
  policy_version text NOT NULL CHECK (length(policy_version) BETWEEN 1 AND 100),
  assigned_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((learner_id IS NULL) <> (class_id IS NULL))
);
CREATE INDEX amp_reward_policy_assignments_learner
  ON amp_reward_policy_assignments(learner_id, assigned_at) WHERE learner_id IS NOT NULL;
CREATE INDEX amp_reward_policy_assignments_class
  ON amp_reward_policy_assignments(class_id, assigned_at) WHERE class_id IS NOT NULL;

-- The ledger. Append-only: a balance is the sum of a learner's rows, earned
-- rows are positive, spent rows negative, and one source event pays once.
CREATE TABLE amp_reward_ledger (
  id uuid PRIMARY KEY,
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount <> 0),
  reason text NOT NULL CHECK (reason IN (
    'correct','correct-after-miss','lesson-then-correct','session-finished',
    'active-days','purchase','game-time')),
  source_id text NOT NULL CHECK (length(source_id) BETWEEN 1 AND 200),
  policy_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((reason IN ('purchase','game-time')) = (amount < 0)),
  UNIQUE (learner_id, reason, source_id)
);
CREATE INDEX amp_reward_ledger_learner ON amp_reward_ledger(learner_id, created_at);

CREATE FUNCTION amp_reward_ledger_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'amp_reward_ledger is append-only';
END $$;
CREATE TRIGGER amp_reward_ledger_no_update BEFORE UPDATE ON amp_reward_ledger
  FOR EACH ROW EXECUTE FUNCTION amp_reward_ledger_append_only();

-- Nobody spends what they do not have, whatever the caller checked.
CREATE FUNCTION amp_reward_ledger_no_overdraft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.amount < 0 AND (SELECT sum(amount) FROM amp_reward_ledger WHERE learner_id=NEW.learner_id) < 0 THEN
    RAISE EXCEPTION 'amp_reward_ledger overdraft' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER amp_reward_ledger_balance AFTER INSERT ON amp_reward_ledger
  FOR EACH ROW EXECUTE FUNCTION amp_reward_ledger_no_overdraft();

-- What a learner owns and wears. Items are catalog ids (src/rewards/catalog.ts).
CREATE TABLE amp_reward_inventory (
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  item_id text NOT NULL CHECK (length(item_id) BETWEEN 1 AND 100),
  purchase_id uuid NOT NULL REFERENCES amp_reward_ledger(id) ON DELETE CASCADE,
  acquired_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (learner_id, item_id)
);
CREATE TABLE amp_reward_equipped (
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (length(slot) BETWEEN 1 AND 40),
  item_id text NOT NULL CHECK (length(item_id) BETWEEN 1 AND 100),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (learner_id, slot)
);

-- A market visit: one clock for the shop, the studio and games.
CREATE TABLE amp_market_visits (
  id uuid PRIMARY KEY,
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  policy_version text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  ends_at timestamptz NOT NULL,
  ended_at timestamptz,
  CHECK (ends_at > started_at),
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);
CREATE INDEX amp_market_visits_learner ON amp_market_visits(learner_id, started_at);
CREATE UNIQUE INDEX amp_market_visits_open ON amp_market_visits(learner_id) WHERE ended_at IS NULL;

-- Game minutes bought inside a visit, metered by the server.
CREATE TABLE amp_game_sessions (
  id uuid PRIMARY KEY,
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  visit_id uuid NOT NULL REFERENCES amp_market_visits(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL UNIQUE REFERENCES amp_reward_ledger(id) ON DELETE CASCADE,
  game_id text NOT NULL CHECK (length(game_id) BETWEEN 1 AND 100),
  minutes integer NOT NULL CHECK (minutes BETWEEN 1 AND 240),
  -- The learner's own day, for the daily cap.
  day date NOT NULL,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  ends_at timestamptz NOT NULL,
  ended_at timestamptz,
  CHECK (ends_at > started_at)
);
CREATE INDEX amp_game_sessions_learner_day ON amp_game_sessions(learner_id, day);
CREATE UNIQUE INDEX amp_game_sessions_open ON amp_game_sessions(learner_id) WHERE ended_at IS NULL;
