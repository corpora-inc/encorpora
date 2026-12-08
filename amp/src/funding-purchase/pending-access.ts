import type { Pool, PoolClient } from "pg";

/*
 * Access while a program pays (docs/funded-purchases.md, "Access while
 * payment is pending") is once per program for an account and for its
 * address: `amp_funded_pending_eligibility`, written when an invoice's claim
 * starts it (access-grants/repository.ts). These are the one read of it, so
 * every screen and mail that says what an invoice gives says the same thing.
 */

type Db = Pick<Pool | PoolClient, "query">;

/** Who is asking: the account, when there is one, and the address. An
 * address alone (an invoice's email) also counts any account that has
 * confirmed it, which is whose claim the invoice can start. */
export interface PendingAccessHolder {
  accountId?: string | null;
  email: string;
}

const USED = `SELECT DISTINCT e.program_id FROM amp_funded_pending_eligibility e
  WHERE e.account_id=$1 OR e.recipient_email=lower(btrim($2))
     OR e.account_id IN (SELECT 'amp|' || u.id FROM amp_auth_users u
       WHERE lower(btrim(u.email))=lower(btrim($2)) AND u."emailVerified")`;

/** The programs whose access while it pays this account or address has
 * already had: an invoice for one of them starts practice only once the
 * program pays. */
export async function pendingAccessUsedPrograms(
  db: Db,
  holder: PendingAccessHolder,
): Promise<string[]> {
  const rows = await db.query<{ program_id: string }>(USED, [
    holder.accountId ?? null,
    holder.email,
  ]);
  return rows.rows.map((row) => row.program_id).sort();
}

/** Whether this account or address has already had access while `programId`
 * pays. */
export async function pendingAccessUsed(
  db: Db,
  holder: PendingAccessHolder & { programId: string },
): Promise<boolean> {
  return (await pendingAccessUsedPrograms(db, holder)).includes(
    holder.programId,
  );
}
