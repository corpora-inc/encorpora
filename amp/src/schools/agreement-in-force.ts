import type { PoolClient } from "pg";

export type AgreementInForce = {
  id: string;
  version: string;
  signerName: string;
  acceptedAt: string;
};

/** The data agreement that covers an org: the nearest one up its path, at
 * whichever version was accepted. Null when there is none or it has ended:
 * an ended one is never passed over for one further up. */
export async function agreementInForce(
  db: Pick<PoolClient, "query">,
  orgId: string,
): Promise<AgreementInForce | null> {
  const row = (
    await db.query(
      `SELECT a.id,a.version,a.signer_name,a.accepted_at,a.ended_at
       FROM amp_orgs o JOIN amp_data_agreements a ON a.org_id=ANY(o.path)
       WHERE o.id=$1
       ORDER BY array_position(o.path,a.org_id) DESC,a.accepted_at DESC,a.id LIMIT 1`,
      [orgId],
    )
  ).rows[0];
  return row && !row.ended_at
    ? {
        id: row.id,
        version: row.version,
        signerName: row.signer_name,
        acceptedAt: row.accepted_at.toISOString(),
      }
    : null;
}
