import { createDatabasePool } from "../src/server/database.js";
import { publicArcadeReport } from "../src/public-arcade/report.js";

/**
 * npm run report:public-arcade [-- --days 30]
 *
 * The public arcade's counts as JSON (docs/public-arcade.md, "What is
 * counted"): for each page, how often it was opened, a game started, an ask
 * shown and an ask taken; then the accounts made from an ask, and how many of
 * those answered a problem. Totals only; it names no one.
 */
const at = process.argv.indexOf("--days");
const days = Number(at < 0 ? 30 : process.argv[at + 1]);
if (!Number.isInteger(days) || days < 1 || days > 3650)
  throw new Error("--days must be a whole number from 1 to 3650");
if (!process.env.AMP_DATABASE_URL) throw new Error("AMP_DATABASE_URL is required");
const pool = createDatabasePool({ connectionString: process.env.AMP_DATABASE_URL });
try {
  console.log(JSON.stringify(await publicArcadeReport(pool, { days }), null, 2));
} finally {
  await pool.end();
}
