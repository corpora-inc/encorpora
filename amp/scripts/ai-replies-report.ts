import { createDatabasePool } from "../src/server/database.js";

/**
 * npm run report:ai-replies [-- --days 7] [--newest 100]
 *
 * What AI help did, as JSON (docs/ai-help.md): replies and cost by model, how
 * many a check stopped and why, then the reported replies, newest first, with
 * the problem type, question, reply and reason. Replies name no one: no
 * learner or account is stored with them.
 */
const args = process.argv.slice(2);
const whole = (flag: string, otherwise: number, most: number) => {
  const at = args.indexOf(flag);
  const value = at < 0 ? otherwise : Number(args[at + 1]);
  if (!Number.isInteger(value) || value < 1 || value > most)
    throw new Error(`${flag} must be a whole number from 1 to ${most}`);
  return value;
};
const days = whole("--days", 7, 90);
const newest = whole("--newest", 100, 1000);
if (!process.env.AMP_DATABASE_URL)
  throw new Error("AMP_DATABASE_URL is required");
const pool = createDatabasePool({
  connectionString: process.env.AMP_DATABASE_URL,
});
const since = "day>(now() AT TIME ZONE 'UTC')::date-$1::int";
try {
  const [models, stopped, reported] = await Promise.all([
    pool.query(
      `SELECT model, prompt_version AS prompt, count(*)::int AS replies,
         count(*) FILTER (WHERE stopped IS NOT NULL)::int AS stopped,
         count(*) FILTER (WHERE reported IS NOT NULL)::int AS reported,
         round(sum(cost_micros)/1e6,4)::float AS usd,
         percentile_cont(0.5) WITHIN GROUP (ORDER BY ms)::int AS median_ms
       FROM amp_ai_replies WHERE ${since} GROUP BY 1,2 ORDER BY 1,2`,
      [days],
    ),
    pool.query(
      `SELECT stopped AS reason, template_id AS template, count(*)::int AS replies
       FROM amp_ai_replies WHERE stopped IS NOT NULL AND ${since}
       GROUP BY 1,2 ORDER BY 3 DESC,1,2 LIMIT $2`,
      [days, newest],
    ),
    pool.query(
      `SELECT day::text, reported AS reason, template_id AS template, question,
         reply->>'text' AS reply, model, prompt_version AS prompt
       FROM amp_ai_replies WHERE reported IS NOT NULL AND ${since}
       ORDER BY day DESC, id LIMIT $2`,
      [days, newest],
    ),
  ]);
  console.log(
    JSON.stringify(
      {
        days,
        models: models.rows,
        stopped: stopped.rows,
        reported: reported.rows,
      },
      null,
      2,
    ),
  );
} finally {
  await pool.end();
}
