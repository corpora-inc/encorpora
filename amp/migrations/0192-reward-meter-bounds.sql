-- What a page's word can buy, bounded (docs/rewards.md, "What the meter
-- charges in a game", "Problems inside a game", "Check-ins"). Additive:
-- a pod of the release before reads and writes none of these, and its
-- rows read as a session that has used nothing.
--
-- terms_source: what the session's terms were chosen from (the policy's
--   version and the adults' dials, hashed). A visit splits for "terms"
--   only when this changes. Null on a session opened before: it never
--   splits for terms and runs to its end on the terms it opened with.
-- problem_tab: the tab that opened the open problem; the hold is that
--   page's.
-- problems_given_back: problems closed with no answer that this visit
--   gave back to its cap.
-- held_seconds: seconds a problem held the meter stopped in this session.
-- away_seconds: seconds away in a game in this session that cost nothing.
ALTER TABLE amp_reward_sessions
  ADD COLUMN terms_source text,
  ADD COLUMN problem_tab text,
  ADD COLUMN problems_given_back integer NOT NULL DEFAULT 0,
  ADD COLUMN held_seconds double precision NOT NULL DEFAULT 0,
  ADD COLUMN away_seconds double precision NOT NULL DEFAULT 0;
