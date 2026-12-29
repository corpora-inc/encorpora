-- What an account has been told once (src/account/told.ts): that games are on
-- (docs/rewards.md, "A family's Games"). Kept with the account and not the
-- device, so a second device doesn't say it again. One row a notice; account
-- deletion removes them (account/delete-account.ts).
-- Additive: a pod of the release before reads none of it.
CREATE TABLE amp_account_told (
  account_id text NOT NULL,
  notice text NOT NULL CHECK (notice IN ('games')),
  told_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, notice)
);
