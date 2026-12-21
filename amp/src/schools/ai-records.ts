import type { PoolClient } from "pg";

/** The data agreement versions (agreement.ts) that let a class's records,
 * without names, go to the AI provider. None does: today's names providers
 * for hosting and email only. A version goes here once its text covers it,
 * and a school is in only when it has accepted that version. */
const AI_RECORDS_AGREEMENTS: ReadonlySet<string> = new Set();

/** Whether an AI model may read this class's records. The demo school's
 * students are made up; a real school's records need the school's own
 * agreement, the nearest one above the class and still in force. Read at
 * every question (ai/insights/class-records.ts), never kept. */
export async function aiMayReadRecords(
  db: Pick<PoolClient, "query">,
  classId: string,
  agreements = AI_RECORDS_AGREEMENTS,
): Promise<boolean> {
  const { rows } = await db.query<{ demo: boolean; version: string | null }>(
    `SELECT o.demo,CASE WHEN nearest.ended_at IS NULL THEN nearest.version END AS version
     FROM amp_classes c JOIN amp_orgs o ON o.id=c.org_id AND o.kind<>'family'
     LEFT JOIN LATERAL (
       SELECT a.version,a.ended_at FROM amp_data_agreements a WHERE a.org_id=ANY(o.path)
       ORDER BY array_position(o.path,a.org_id) DESC,a.accepted_at DESC,a.id LIMIT 1
     ) nearest ON true
     WHERE c.id=$1`,
    [classId],
  );
  const org = rows[0];
  if (!org) return false;
  return org.demo || (org.version !== null && agreements.has(org.version));
}
