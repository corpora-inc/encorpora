-- Rewards for an account learning for itself (docs/rewards.md, "Your own
-- rewards"). A class's controls are amp_reward_class_settings, and a family is
-- a class; the adult's own learner is in no class, so their controls are here,
-- one row a learner, with the same fields and limits.
-- Additive: a pod of the release before reads none of it, and that learner's
-- rewards stay off there.
CREATE TABLE amp_reward_own_settings (
  learner_id text PRIMARY KEY REFERENCES amp_learners(id) ON DELETE CASCADE,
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

-- An account made at a game's ask was told that right answers earn play
-- (docs/public-arcade.md). Its family starts with rewards on; so does its own
-- learner, from here on as it is made (rewards/own.ts), and now for any made
-- before this.
INSERT INTO amp_reward_own_settings(learner_id,enabled)
SELECT l.id,true FROM amp_parent_followups p
JOIN amp_learners l ON l.account_id='amp|'||p.user_id
WHERE p.entry_label='pitch-arcade' AND l.adult AND NOT l.simulation AND l.deleted_at IS NULL;
