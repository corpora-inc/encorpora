import type { Pool, PoolClient } from "pg";

/** The funded program an account named (ar-efa, az-esa, nh-efa), or null.
 * The one place mail reads it: today the follow-up row's program, the
 * campaign the account signed up through. A per-account program record
 * replaces this source without touching the mail. */
export async function accountProgram(
  db: Pool | PoolClient,
  userId: string,
): Promise<string | null> {
  return (
    (
      await db.query<{ program: string | null }>(
        "SELECT program FROM amp_parent_followups WHERE user_id=$1",
        [userId],
      )
    ).rows[0]?.program ?? null
  );
}
