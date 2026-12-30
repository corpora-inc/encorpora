-- First, alone: the one table here that every roster read holds. A
-- migration waits for those reads, and whatever it already holds waits
-- with it; it holds nothing yet.
--
-- A roster import can end a teacher's enrollment on a date already past
-- (src/schools/source-evidence.ts). Until the import ran, the account
-- taught the class in AMP, and what the class answered until then counts
-- for the teacher's place (src/parent-followup/audience.ts `TAUGHT_UNTIL`).
-- So the import says when it wrote such an end. Every other path ends an
-- enrollment today and leaves this NULL.
--
-- A row from before this migration cannot say when its end was written,
-- only that it was no later than now. So each of them reads this moment:
-- for an end an import wrote earlier, the class's answers count until now,
-- more than is due and never less. The default does that without writing a
-- row (it is not volatile, so the table is not rewritten), and it is
-- dropped at once: a row made from here on has NULL until an import ends
-- it.
ALTER TABLE amp_enrollments ADD COLUMN end_recorded_at timestamptz DEFAULT now();
ALTER TABLE amp_enrollments ALTER COLUMN end_recorded_at DROP DEFAULT;

-- The place rule keeps nothing taken from an answer (docs/research-join.md,
-- "Keeping a place"). A notice held when its quiet period began, which was
-- the time of the account's last answer when that was its last activity,
-- and the row outlives the answer: a student removed, a child's learning
-- data deleted. Nothing read the column but the account's export. It is no
-- longer written or exported, and what it holds is cleared. The column
-- itself stays, empty, for one release: an image from before this
-- migration names it in the export's query.
ALTER TABLE amp_study_place_notices ALTER COLUMN quiet_since DROP NOT NULL;
UPDATE amp_study_place_notices SET quiet_since=NULL WHERE quiet_since IS NOT NULL;

-- A notice that closes because learning data was removed since it was made
-- says so: a removal counts as activity on its own day, and is not
-- practice.
ALTER TABLE amp_study_place_notices DROP CONSTRAINT amp_study_place_notices_closed_reason_check;
ALTER TABLE amp_study_place_notices ADD CONSTRAINT amp_study_place_notices_closed_reason_check
  CHECK (closed_reason IN ('practiced','removed','restored','left','exempt','unsent','expired'));
