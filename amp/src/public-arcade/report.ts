import type { Pool } from "pg";

/** One page's counts over the days asked for. */
export type ArcadePageCounts = {
  page: string;
  opened: number;
  started: number;
  /** Asks shown and taken, by which ask. */
  asked: Record<string, number>;
  taken: Record<string, number>;
};
export type PublicArcadeReport = {
  since: string;
  pages: ArcadePageCounts[];
  /** Accounts made from an ask here (their sign-up entry, `pitch-arcade`),
   * and how many of those then answered a problem. */
  accounts: number;
  practised: number;
};

/**
 * The public arcade's funnel (docs/public-arcade.md, "What is counted"):
 * totals by page, from counts that name no visitor. They are times a thing
 * happened, not people: one browser opening a page twice counts twice.
 */
export async function publicArcadeReport(
  pool: Pick<Pool, "query">,
  { days }: { days: number },
): Promise<PublicArcadeReport> {
  const { since } = (
    await pool.query<{ since: string }>(
      "SELECT ((now() AT TIME ZONE 'UTC')::date-$1::int+1)::text AS since",
      [days],
    )
  ).rows[0]!;
  const pages = new Map<string, ArcadePageCounts>();
  for (const row of (
    await pool.query<{ page: string; what: string; ask: string; n: string }>(
      `SELECT page,what,ask,sum(n)::bigint AS n FROM amp_public_arcade_counts
       WHERE day>=$1::date GROUP BY page,what,ask ORDER BY page,what,ask`,
      [since],
    )
  ).rows) {
    let page = pages.get(row.page);
    if (!page) {
      page = { page: row.page, opened: 0, started: 0, asked: {}, taken: {} };
      pages.set(row.page, page);
    }
    const n = Number(row.n);
    if (row.what === "opened" || row.what === "started") page[row.what] = n;
    else if (row.what === "asked" || row.what === "taken")
      page[row.what][row.ask] = n;
  }
  const { accounts, practised } = (
    await pool.query<{ accounts: number; practised: number }>(
      `SELECT count(*)::int AS accounts,
         count(*) FILTER (WHERE EXISTS(
           SELECT 1 FROM amp_attempts a JOIN amp_learners l ON l.id=a.learner_id
           WHERE l.account_id='amp|'||p.user_id))::int AS practised
       FROM amp_parent_followups p
       WHERE p.entry_label='pitch-arcade' AND p.new_account
         AND p.created_at>=($1::date::timestamp AT TIME ZONE 'UTC')`,
      [since],
    )
  ).rows[0]!;
  return {
    since,
    pages: [...pages.values()].sort((a, b) => b.opened - a.opened),
    accounts,
    practised,
  };
}
