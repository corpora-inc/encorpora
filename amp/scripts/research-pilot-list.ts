/**
 * The pilot interest list (`amp_research_pilot_interest`, #2499): everyone
 * who asked to hear when the study opened, before joining replaced the list
 * (docs/research-join.md, "The interest list"). It sends nothing. It lists
 * them so an invitation the founder approves can go out later, and marks who
 * has since joined from an account with the same confirmed address, so that
 * invitation skips them.
 *
 *     AMP_DATABASE_URL=... npm run research:pilot-list
 *     AMP_DATABASE_URL=... npm run research:pilot-list -- --output new-private-file.json
 *
 * Without `--output` it prints counts only. With it, each entry (address,
 * name, answers, whether they asked for AMP news, whether they joined) goes
 * to a new file only this user can read; addresses never reach stdout.
 */
import { writeFile } from "node:fs/promises";
import { createDatabasePool } from "../src/server/database.js";
import { JOIN_STUDY } from "../src/research/join-terms.js";

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--output" || !args[1]))
  throw new Error(
    "Usage: research:pilot-list [--output new-private-file.json]",
  );
if (!process.env.AMP_DATABASE_URL)
  throw new Error("AMP_DATABASE_URL is required");
const pool = createDatabasePool({
  connectionString: process.env.AMP_DATABASE_URL,
});

/** Each entry, oldest first, with whether its address has since joined. */
const ENTRIES = `SELECT i.email,i.name,i.role,i.learners,i.bands,i.setting,i.place,i.tests,i.source,i.news,
    i.created_at,i.updated_at,
    EXISTS(SELECT 1 FROM amp_auth_users u JOIN amp_research_consents c
      ON c.account_id='amp|'||u.id AND c.study=$1 AND c.withdrawn_at IS NULL
      WHERE lower(u.email)=lower(i.email) AND u."emailVerified") AS joined
  FROM amp_research_pilot_interest i ORDER BY i.created_at,i.email`;

try {
  const { rows } = await pool.query<{
    role: string;
    news: boolean;
    joined: boolean;
  }>(ENTRIES, [JOIN_STUDY]);
  const count = (pick: (row: (typeof rows)[number]) => boolean) =>
    rows.filter(pick).length;
  const totals = {
    entries: rows.length,
    parents: count((row) => row.role === "parent"),
    educators: count((row) => row.role === "educator"),
    askedForNews: count((row) => row.news),
    joinedSince: count((row) => row.joined),
    toInvite: count((row) => !row.joined),
  };
  if (args[1]) {
    // Exclusive creation refuses an existing file or link.
    await writeFile(
      args[1],
      JSON.stringify({ study: JOIN_STUDY, totals, entries: rows }, null, 2),
      { mode: 0o600, flag: "wx" },
    );
    console.log(JSON.stringify({ exported: rows.length, totals }));
  } else console.log(JSON.stringify({ totals }));
} finally {
  await pool.end();
}
