import type { Pool, PoolClient } from "pg";

type Database = Pick<Pool | PoolClient, "query">;

/**
 * Which asks to buy an account sees (web `features/ask`), from the
 * operator's classification of it (`amp_account_classifications`):
 * internal and friends-and-family accounts see none, school staff only the
 * school ask. Undefined: every ask that applies. A classification is the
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
  return category === "internal" || category === "friends_family"
    ? "none"
    : category === "school_staff"
      ? "school"
      : undefined;
}
