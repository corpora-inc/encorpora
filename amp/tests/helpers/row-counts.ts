import type { Pool } from "pg";

/** Every base table in a schema and its rows: a visit must leave them all as
 * they were (tests/visit-before-account.integration.ts,
 * scripts/verify-try-before-signup-ui.ts). Every table, by name, on purpose. */
export async function rowCounts(db: Pool, schema: string) {
  const tables = (
    await db.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema=$1 AND table_type='BASE TABLE' ORDER BY table_name",
      [schema],
    )
  ).rows.map((row) => row.table_name);
  const counts: Record<string, number> = {};
  for (const table of tables)
    counts[table] = (
      await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${table}"`)
    ).rows[0]!.n;
  return counts;
}
