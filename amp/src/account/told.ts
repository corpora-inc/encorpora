import type { Pool, PoolClient } from "pg";
import { z } from "zod";

type Database = Pick<Pool | PoolClient, "query">;

/* What an account is told once, on whichever device it first sees it
   (migration 0205). `/me` reads it as `gamesTold`; the screen that says it
   records it once it has been seen (web/features/rewards/told.ts). */

/** The body of `POST /api/v1/me/told`. */
export const toldInput = z.strictObject({ notice: z.enum(["games"]) });
export type Notice = z.infer<typeof toldInput>["notice"];

export async function readTold(
  db: Database,
  accountId: string,
  notice: Notice,
): Promise<boolean> {
  return !!(
    await db.query(
      "SELECT 1 FROM amp_account_told WHERE account_id=$1 AND notice=$2",
      [accountId, notice],
    )
  ).rowCount;
}

/** Told. The first time stands. */
export async function recordTold(
  db: Database,
  accountId: string,
  notice: Notice,
): Promise<void> {
  await db.query(
    `INSERT INTO amp_account_told(account_id,notice) VALUES($1,$2)
     ON CONFLICT(account_id,notice) DO NOTHING`,
    [accountId, notice],
  );
}
