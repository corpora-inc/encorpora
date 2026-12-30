import type { PoolClient } from "pg";
import { agreements } from "./agreement.js";

/** The data agreement versions whose text (agreement.ts, section 5) lets a
 * class's records, without names, go to the AI provider: a service provider
 * limited to the contracted service (O.C.G.A. 20-2-666(a)(4)(F)). The first
 * version names providers for hosting and email only. A school is in once it
 * has accepted a version listed here. */
export const AI_RECORDS_AGREEMENTS: ReadonlySet<string> = new Set(
  [...agreements].flatMap(([version, { aiReadsRecords }]) =>
    aiReadsRecords ? [version] : [],
  ),
);

/** Whether an AI model may read this class's records. The demo school's
 * students are made up; a real school's records need the school's own
 * agreement, the nearest one above the class and still in force. Read at
 * every question (ai/insights/class-records.ts), never kept. */
export async function aiMayReadRecords(
  db: Pick<PoolClient, "query">,
  classId: string,
  covering = AI_RECORDS_AGREEMENTS,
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
  return org.demo || (org.version !== null && covering.has(org.version));
}
