-- The place rule (docs/research-join.md, "Keeping a place"), still off
-- until the follow-up job's AMP_PARENT_FOLLOWUP_STAGES names `study_lapse`.
--
-- Practice that kept a study place still kept it after the learner who
-- practiced is removed, and removal deletes the learner's problems and
-- answers. So the moment a learner's answers go, the time of that learner's
-- newest answer is kept here for each study account whose place it counted
-- toward: the learner's own account, and the account of anyone who taught a
-- class the learner was a student of, up to the day that teaching ended.
--
-- One row per account, and nothing but a time: no learner, no class, no
-- problem, no answer. Only the newest is kept. Written where learning data
-- is deleted (src/family/repository.ts `deleteLearningInside`), never on
-- the answer path, and only for an account that is sharing with the study.
-- When a family deletes all of its learning data, its own row holds the
-- time of that deletion in place of any answer's time. The row goes when
-- the account stops sharing, and with the account.
CREATE TABLE amp_study_place_practice (
  account_id text PRIMARY KEY,
  practiced_at timestamptz NOT NULL
);

-- No change to amp_study_place_notices, only to what one column means: a
-- notice shown only in the app (an account with no confirmed address) now
-- counts from when its card was first shown to the signed-in account, not
-- from when the row was made. `noticed_at` stays NULL until then, and
-- nobody lapses while it is NULL (migration 0212's own check).
