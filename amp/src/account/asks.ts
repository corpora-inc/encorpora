import type { Pool, PoolClient } from "pg";

type Database = Pick<Pool | PoolClient, "query">;

/**
 * Which asks to buy an account sees (web `features/ask`), from the
 * operator's classification of it (`amp_account_classifications`):
 * internal and friends-and-family accounts see none, school staff only the
 * school ask. An account with study access sees none. Undefined: every ask that applies. A classification is the
 * operator's record of a relationship, never a permission.
 */
export async function accountAsks(
  db: Database,
  accountId: string,
): Promise<"none" | "school" | undefined> {
  if (!accountId.startsWith("amp|")) return undefined;
  const category = (
    await db.query<{ category: string }>(
      "SELECT category FROM amp_account_classifications WHERE user_id=$1",
      [accountId.slice(4)],
    )
  ).rows[0]?.category;
  if (category === "internal" || category === "friends_family") return "none";
  // An account in the study uses AMP free while it takes part: no ask to
  // buy, whatever else it is (docs/research-join.md).
  const studying = await db.query(
    `SELECT 1 FROM amp_access_gifts WHERE account_id=$1 AND source='research'
       AND revoked_at IS NULL AND ends_at>now() LIMIT 1`,
    [accountId],
  );
  if (studying.rowCount) return "none";
  return category === "school_staff" ? "school" : undefined;
}
