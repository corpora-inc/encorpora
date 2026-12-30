-- The public arcade asks more than one thing (docs/public-arcade.md, "What is
-- counted"), and each line it shows is counted by its own short name. The
-- names are the server's list (src/public-arcade/contracts.ts `ASKS`), which
-- refuses any other, so new words need no migration. Still totals only: a
-- name says which ask, never who saw it.
ALTER TABLE amp_public_arcade_counts DROP CONSTRAINT amp_public_arcade_counts_ask_check;
ALTER TABLE amp_public_arcade_counts ADD CONSTRAINT amp_public_arcade_counts_ask_check
  CHECK (ask ~ '^[a-z-]{0,40}$');
