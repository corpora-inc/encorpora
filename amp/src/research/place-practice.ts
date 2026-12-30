/** Practice that outlives the learner who practiced (docs/research-join.md,
 * "Keeping a place"; migration 0213). Removing a learner deletes the
 * learner's problems and answers, and the place rule counts answers: so the
 * moment they go, the time of the newest one is kept for each study account
 * whose place it counted toward. One row per account and nothing but a
 * time: no learner, no class, no problem, no answer.
 *
 * Called where learning data is deleted (family/repository.ts
 * `deleteLearningInside`, the one path a parent's, a teacher's and the
 * retention job's deletions take), inside its transaction and before the
 * answers go. Nothing here runs when a problem is answered. */
import type { PoolClient } from "pg";
import {
  LEARNER_LAST_STEP,
  LEARNER_LAST_STEP_BEFORE,
  TAUGHT_UNTIL,
} from "../parent-followup/audience.js";
import { JOIN_STUDY } from "./join-terms.js";

type Database = Pick<PoolClient, "query">;

/** The table is there: deletion runs on databases older than the rule. */
const kept = async (db: Database) =>
  !!(
    await db.query("SELECT to_regclass('amp_study_place_practice') AS relation")
  ).rows[0]?.relation;

/** Before a learner's answers are deleted: keeps the time of the learner's
 * newest step for the learner's own account and for the account of anyone
 * who taught a class the learner was a student of (up to when that teaching
 * ended), each only if it is sharing with the study that has places now,
 * and only where it is newer than what is kept. A practice profile's steps
 * are nobody's.
 *
 * Nearly every deletion finds no such account and writes nothing. One that
 * does writes rows of other accounts than the one whose lock the caller
 * holds, so it takes one lock of the table's own first: two deletions that
 * keep a time for the same teachers wait for each other, in turn, and can't
 * deadlock. */
export async function keepPlacePractice(
  db: Database,
  accountId: string,
  learnerId: string,
) {
  if (!(await kept(db))) return;
  const times = (
    await db.query<{ account_id: string; at: Date }>(
      `SELECT s.account_id,max(s.at) AS at FROM (
         SELECT $1::text AS account_id,${LEARNER_LAST_STEP("$2")} AS at
         UNION ALL
         SELECT kt.account_id,${LEARNER_LAST_STEP_BEFORE("$2", TAUGHT_UNTIL("kte"))}
         FROM amp_people kp
         JOIN amp_enrollments ke ON ke.person_id=kp.id AND ke.role='student'
         JOIN amp_classes kc ON kc.id=ke.class_id
         JOIN amp_orgs ko ON ko.id=kc.org_id AND NOT ko.demo
         JOIN amp_enrollments kte ON kte.class_id=kc.id AND kte.role='teacher'
         JOIN amp_people kt ON kt.id=kte.person_id AND kt.account_id IS NOT NULL
         WHERE kp.learner_id=$2
       ) s
       WHERE s.at IS NOT NULL
         AND NOT EXISTS(SELECT 1 FROM amp_learners sl WHERE sl.id=$2 AND sl.simulation)
         AND EXISTS(SELECT 1 FROM amp_research_consents c WHERE c.account_id=s.account_id AND c.study=$3 AND c.withdrawn_at IS NULL)
       GROUP BY s.account_id ORDER BY s.account_id`,
      [accountId, learnerId, JOIN_STUDY],
    )
  ).rows;
  if (!times.length) return;
  await db.query(
    "SELECT pg_advisory_xact_lock(hashtextextended('study-place-practice',0))",
  );
  await db.query(
    `INSERT INTO amp_study_place_practice(account_id,practiced_at)
     SELECT * FROM unnest($1::text[],$2::timestamptz[]) AS t(account_id,practiced_at) ORDER BY 1
     ON CONFLICT(account_id) DO UPDATE
       SET practiced_at=GREATEST(amp_study_place_practice.practiced_at,EXCLUDED.practiced_at)`,
    [times.map((row) => row.account_id), times.map((row) => row.at)],
  );
}

/** After a family deleted all of its learning data: the account asked for
 * every record of its learners to go, so its own row, when it has one,
 * holds the time of this deletion in place of any answer's time. No answer
 * can be newer, so the place is not lapsed sooner than the rule's 30 days
 * after real practice, and no time taken from a child's record stays. */
export async function keepPlaceDeletion(db: Database, accountId: string) {
  if (!(await kept(db))) return;
  await db.query(
    "UPDATE amp_study_place_practice SET practiced_at=now() WHERE account_id=$1",
    [accountId],
  );
}

/** The account stopped sharing: its place is over and so is what was kept
 * for it. Joining again counts from the new choice. */
export async function dropPlacePractice(db: Database, accountId: string) {
  if (!(await kept(db))) return;
  await db.query("DELETE FROM amp_study_place_practice WHERE account_id=$1", [
    accountId,
  ]);
}
