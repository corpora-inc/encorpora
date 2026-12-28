import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { FamilyError } from "../family/contracts.js";
import { REWARDS_START_ON_SQL } from "../rewards/start-switch.js";
import { isSchoolAccount } from "../schools/principal.js";

/* What an account is told once, on whichever device it first sees it
   (migration 0205). `/me` reads it as `gamesTold`; the screen that says it
   records it once it has been seen (web/features/rewards/told.ts). */

/** The body of `POST /api/v1/me/told`. */
export const toldInput = z.strictObject({ notice: z.enum(["games"]) });
export type Notice = z.infer<typeof toldInput>["notice"];

/** Whether there is nothing to tell: the account has been told, or games
 * start on nowhere yet (rewards/start-switch.ts), whatever it turned on for
 * itself. */
export async function readTold(
  db: Pick<Pool | PoolClient, "query">,
  accountId: string,
  notice: Notice,
): Promise<boolean> {
  return (
    await db.query(
      `SELECT ${REWARDS_START_ON_SQL} IS NOT TRUE
         OR EXISTS(SELECT 1 FROM amp_account_told WHERE account_id=$1 AND notice=$2) AS told`,
      [accountId, notice],
    )
  ).rows[0].told;
}

/** Told. The first time stands; nothing is kept while there is nothing to
 * tell. Under the account's lock, as its profile is changed: a deletion under
 * way finishes first, and a deleted account keeps no row. */
export async function recordTold(
  pool: Pool,
  accountId: string,
  notice: Notice,
): Promise<void> {
  if (isSchoolAccount(accountId) || accountId.startsWith("trial:"))
    throw new FamilyError(403, "adult_account_required");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      accountId,
    ]);
    if (
      (
        await client.query(
          "SELECT 1 FROM amp_account_deletions WHERE account_id=$1",
          [accountId],
        )
      ).rowCount
    )
      throw new FamilyError(404, "account_not_found");
    await client.query(
      `INSERT INTO amp_account_told(account_id,notice)
       SELECT $1,$2 WHERE ${REWARDS_START_ON_SQL}
       ON CONFLICT(account_id,notice) DO NOTHING`,
      [accountId, notice],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
