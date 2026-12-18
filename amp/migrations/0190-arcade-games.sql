-- The arcade's games in AMP (docs/rewards.md, "Games"): what a learner
-- bought in a game, each game's save, and a session's problems. A game names
-- a declared sku or award; the server prices and pays it from the game's
-- manifest on the shelf, never from the page.

-- A game's sku bought with banked time: its own spending reason. Earning
-- and spending signs as before.
ALTER TABLE amp_reward_ledger DROP CONSTRAINT amp_reward_ledger_reason_check;
ALTER TABLE amp_reward_ledger ADD CONSTRAINT amp_reward_ledger_reason_check
  CHECK (reason IN (
    'correct','correct-after-miss','active-time','game-award',
    'purchase','market','game-purchase',
    'lesson-then-correct','session-finished','active-days','game-time'));
ALTER TABLE amp_reward_ledger DROP CONSTRAINT amp_reward_ledger_sign_check;
ALTER TABLE amp_reward_ledger ADD CONSTRAINT amp_reward_ledger_sign_check
  CHECK (CASE WHEN reason IN ('purchase','market','game-time','game-purchase') THEN amount<0
              WHEN reason='active-time' THEN amount>=0
              ELSE amount>0 END);

-- What a learner owns in a game: one row per sku, with the ledger row that
-- paid for it. On record here, it is the learner's on any device, whatever
-- the game's own save says. `day` is the learner's own, for the school
-- export's order.
CREATE TABLE amp_game_purchases (
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  game_id text NOT NULL CHECK (game_id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(game_id) BETWEEN 2 AND 40),
  sku text NOT NULL CHECK (sku ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(sku)<=32),
  purchase_id uuid NOT NULL UNIQUE REFERENCES amp_reward_ledger(id) ON DELETE CASCADE,
  acquired_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  day date NOT NULL,
  PRIMARY KEY (learner_id, game_id, sku)
);
CREATE INDEX amp_game_purchases_learner_day ON amp_game_purchases(learner_id, day, game_id, sku);

-- One save per learner per game: the game's own JSON, at most the kit's
-- 32 KB, and a revision that rises by one with each store, so a device
-- storing over a revision another device replaced is refused and shown the
-- newer save. `day` is the learner's own day of the last store.
CREATE TABLE amp_game_saves (
  learner_id text NOT NULL REFERENCES amp_learners(id) ON DELETE CASCADE,
  game_id text NOT NULL CHECK (game_id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(game_id) BETWEEN 2 AND 40),
  revision integer NOT NULL CHECK (revision>=1),
  data jsonb NOT NULL,
  bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 32768),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  day date NOT NULL,
  PRIMARY KEY (learner_id, game_id)
);
CREATE INDEX amp_game_saves_learner_day ON amp_game_saves(learner_id, day, game_id);

-- A session's problems: how many a game asked for in this visit (the cap,
-- `games.maxProblemsPerSession`), and the one open now, if any: when it
-- opened, and the seconds the learner had earned by then, so the game is
-- told what practice added while it was open. While one is open the meter
-- stops, for at most `games.problemMaxSeconds`.
ALTER TABLE amp_reward_sessions
  ADD COLUMN problems_asked integer NOT NULL DEFAULT 0 CHECK (problems_asked>=0),
  ADD COLUMN problem_opened_at timestamptz,
  ADD COLUMN problem_earned_before integer,
  ADD CONSTRAINT amp_reward_sessions_problem_check
    CHECK ((problem_opened_at IS NULL) = (problem_earned_before IS NULL));
