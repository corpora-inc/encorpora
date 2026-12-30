-- Which games a class's adults chose (docs/rewards.md, "Adults choose the
-- games"). A family is a class, so a parent and a teacher use the same rows.
-- Additive: a pod of the release before reads none of it, and plays on with
-- every game on.
--
-- A row is a choice someone made: a game on or off for the whole class
-- (`person_id` null), or one child left off it, which only ever says off.
-- No row is no choice: the code's default holds (`GAMES_ON_BY_DEFAULT`,
-- rewards/games.ts). An "on" is stored like an "off", so the default can
-- change with every choice kept as it was made.
CREATE TABLE amp_reward_game_choices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES amp_classes(id) ON DELETE CASCADE,
  person_id uuid REFERENCES amp_people(id) ON DELETE CASCADE,
  game_id text NOT NULL CHECK (game_id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(game_id) BETWEEN 2 AND 40),
  allowed boolean NOT NULL,
  -- When it became this: a visit that began before may store its last save.
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_by uuid REFERENCES amp_people(id) ON DELETE SET NULL,
  CHECK (person_id IS NULL OR NOT allowed)
);
CREATE UNIQUE INDEX amp_reward_game_choices_class
  ON amp_reward_game_choices(class_id, game_id) WHERE person_id IS NULL;
CREATE UNIQUE INDEX amp_reward_game_choices_person
  ON amp_reward_game_choices(person_id, class_id, game_id) WHERE person_id IS NOT NULL;

-- The bank is the ledger's sum, read by each right answer and each check-in
-- in the market: the same index carrying the amount answers it alone, so a
-- year of answers costs little to sum (docs/rewards.md, "What rewards cost
-- practice"). Built before the old one goes, so reads wait only for the drop;
-- writes wait for the build, which is short while the ledger is small (it is
-- written only where rewards are offered).
CREATE INDEX amp_reward_ledger_learner_amount ON amp_reward_ledger(learner_id, created_at) INCLUDE (amount);
DROP INDEX amp_reward_ledger_learner;
