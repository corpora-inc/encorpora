-- The public arcade (docs/public-arcade.md): how many times, each UTC day, a
-- page was opened, a game started, an ask shown and an ask taken. Totals
-- only: no visitor, session, address or learner is in the table, because the
-- pages are directed to children and collect nothing about one
-- (16 CFR 312.2, 312.5).
CREATE TABLE amp_public_arcade_counts (
  day date NOT NULL,
  page text NOT NULL CHECK (length(page) BETWEEN 1 AND 40),
  what text NOT NULL CHECK (what IN ('opened','started','asked','taken')),
  ask text NOT NULL DEFAULT '' CHECK (ask IN ('','halfway','limit','avatar','member')),
  n bigint NOT NULL CHECK (n > 0),
  PRIMARY KEY (day, page, what, ask)
);

-- The account an arcade page's ask led to, by its sign-up entry.
ALTER TABLE amp_parent_followups DROP CONSTRAINT amp_parent_followups_entry_label_check;
ALTER TABLE amp_parent_followups ADD CONSTRAINT amp_parent_followups_entry_label_check
  CHECK (entry_label IN ('openai-math-path','openai-math-plans','pitch-try','pitch-workbook','pitch-buy','pitch-arcade'));
