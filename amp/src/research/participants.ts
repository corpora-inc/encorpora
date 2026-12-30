/** Study enrolment (migration 0156). The consent flow calls these when a
 * parent gives or takes back research permission; the export job reads the
 * table and exports only learners who are enrolled and not withdrawn
 * (docs/research-export.md). Withdrawal is the participant's right under the
 * study's consent (45 CFR 46.116(b)(8) where the Common Rule applies). */
import type { PoolClient, Pool } from "pg";

type Database = Pick<Pool | PoolClient, "query">;

/** A study's short code, as in `--study rr3`. */
export const STUDY_CODE = /^[a-z][a-z0-9-]{1,31}$/;

export function assertStudyCode(study: string): string {
  if (!STUDY_CODE.test(study))
    throw new Error(
      "A study code is 2-32 lowercase letters, digits or hyphens, starting with a letter",
    );
  return study;
}

/** Enrols a learner in a study, from now: the moment permission is recorded.
 * Without `coversFrom` there is no backdating, so no extract reaches before
 * consent or into a withdrawn period. With it (the standing study,
 * docs/data-use.md), an extract starts at the learner's first covered record
 * (`amp_research_records_from`, migration 0197). The household comes from the learner's own row, so a
 * caller can't attach a learner to another family. Enrolling again
 * while enrolled changes nothing; enrolling after a withdrawal starts a new
 * enrolment (its weeks count from the new date). Returns false when the
 * learner doesn't exist or is deleted. */
export async function enrollParticipant(
  db: Database,
  input: {
    study: string;
    learnerId: string;
    consentRef?: string | null;
    /** The earliest record the consent covers (`covers_from`). */
    coversFrom?: string | null;
  },
): Promise<boolean> {
  const study = assertStudyCode(input.study);
  const result = await db.query(
    `INSERT INTO amp_research_participants(study,learner_id,account_id,enrolled_at,consent_ref,records_from)
     SELECT $1,l.id,l.account_id,now(),$3,amp_research_records_from(l.id,$4::timestamptz)
       FROM amp_learners l WHERE l.id=$2 AND l.deleted_at IS NULL
     ON CONFLICT (study,learner_id) DO UPDATE SET
       enrolled_at=CASE WHEN amp_research_participants.withdrawn_at IS NULL
         THEN amp_research_participants.enrolled_at ELSE EXCLUDED.enrolled_at END,
       consent_ref=CASE WHEN amp_research_participants.withdrawn_at IS NULL
         THEN COALESCE(EXCLUDED.consent_ref,amp_research_participants.consent_ref)
         ELSE EXCLUDED.consent_ref END,
       records_from=CASE WHEN amp_research_participants.withdrawn_at IS NULL
         THEN amp_research_participants.records_from ELSE EXCLUDED.records_from END,
       account_id=EXCLUDED.account_id,
       withdrawn_at=NULL`,
    [
      study,
      input.learnerId,
      input.consentRef ?? null,
      input.coversFrom ?? null,
    ],
  );
  return (result.rowCount ?? 0) > 0;
}

/** Withdraws a learner from a study, now. Their data leaves every later
 * extract. Withdrawing twice keeps the first date. Returns false when the learner was
 * never enrolled. */
export async function withdrawParticipant(
  db: Database,
  input: { study: string; learnerId: string },
): Promise<boolean> {
  const study = assertStudyCode(input.study);
  const result = await db.query(
    `UPDATE amp_research_participants
        SET withdrawn_at=COALESCE(withdrawn_at,GREATEST(enrolled_at,now()))
      WHERE study=$1 AND learner_id=$2`,
    [study, input.learnerId],
  );
  return (result.rowCount ?? 0) > 0;
}

/** The account's own learners a consent covers: its children and its adult's
 * own practice, live, never a practice profile. A tutor's or a school's
 * students belong to other accounts (`school:`), so their own families
 * decide for them. */
export async function ownLearners(db: Database, accountId: string) {
  return (
    await db.query<{ id: string }>(
      "SELECT id FROM amp_learners WHERE account_id=$1 AND deleted_at IS NULL AND NOT simulation ORDER BY created_at,id",
      [accountId],
    )
  ).rows.map((row) => row.id);
}

/** Ends an account's consent to one study, now: the consent is marked
 * withdrawn (kept, with its time) and every learner it enrolled leaves,
 * including one deleted since. Other studies are untouched. Ending twice
 * keeps the first time. Returns whether one was in force. */
export async function endConsent(
  db: Database,
  input: { study: string; accountId: string },
): Promise<boolean> {
  const { study, accountId } = input;
  const ended = await db.query(
    "UPDATE amp_research_consents SET withdrawn_at=GREATEST(consented_at,now()) WHERE account_id=$1 AND study=$2 AND withdrawn_at IS NULL",
    [accountId, study],
  );
  const enrolled = await db.query<{ learner_id: string }>(
    "SELECT learner_id FROM amp_research_participants WHERE study=$1 AND account_id=$2 AND withdrawn_at IS NULL",
    [study, accountId],
  );
  for (const { learner_id } of enrolled.rows)
    await withdrawParticipant(db, { study, learnerId: learner_id });
  return (ended.rowCount ?? 0) > 0;
}
