-- Rewards for an account learning for itself (docs/rewards.md, "Your own
-- rewards"). A class's controls are amp_reward_class_settings, and a family is
-- a class; the adult's own learner is in no class, so the account keeps them
-- here, one row an account, with the same fields and limits. The account's and
-- not the learner's: an owner who turned rewards off, deleted their learning
-- data and began again still has them off. Account deletion removes the row
-- (account/delete-account.ts).
-- Additive: a pod of the release before reads none of it, and that learner's
-- rewards stay off there.
CREATE TABLE amp_reward_own_settings (
  account_id text PRIMARY KEY,
  -- The switch as they chose it. Null: never chosen, so the code's start holds
  -- (rewards/settings.ts, OWN_REWARDS_START_ON).
  enabled boolean,
  market_opens text NOT NULL DEFAULT 'always'
    CHECK (market_opens IN ('always','after-practice','days')),
  market_days smallint[] NOT NULL DEFAULT ARRAY[]::smallint[]
    CHECK (market_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  practice_answers integer NOT NULL DEFAULT 20
    CHECK (practice_answers BETWEEN 1 AND 500),
  dials jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(dials)='object'),
  -- The games they chose about: {"<game>": {"on": boolean, "since": time}}. A
  -- game not here takes the code's default (GAMES_ON_BY_DEFAULT).
  games jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(games)='object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
