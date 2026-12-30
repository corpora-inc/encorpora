import type { Pool } from "pg";
import { createDatabasePool } from "../src/server/database.js";
import { practiceSurfaceSql } from "../src/learning/practice-time.js";

/**
 * A learner's stored weeks (`amp_learner_weeks.active_ms`), recomputed as
 * practice time (src/learning/practice-time.ts).
 *
 * Until migration 0202 a week added every surface's active time: a game's,
 * the market's and any other screen's minutes with the problems'. The days
 * (`amp_active_days`) hold each surface apart, so a week is recomputed
 * exactly: the sum of its days' practice surfaces. Nothing else changes: not
 * a day, not a week's problems, not its help.
 *
 * A dry run unless told to apply. It prints, for each week, what is stored
 * and what would be, in aggregate: no learner is named. It can be run again:
 * a week already right is not written.
 *
 *     node_modules/.bin/tsx scripts/recompute-practice-weeks.ts           # dry run
 *     node_modules/.bin/tsx scripts/recompute-practice-weeks.ts --apply   # writes
 *
 * To undo, the same statement with every surface in place of the practice
 * ones restores what the old trigger held, as long as the days are there.
 */

/** Each stored week beside its days: all of them, and the practice ones. */
const WEEKS = `
  SELECT w.learner_id,w.week,w.active_ms AS stored,
    COALESCE(d.every,0)::bigint AS every,COALESCE(d.practice,0)::bigint AS practice
  FROM amp_learner_weeks w
  LEFT JOIN LATERAL (
    SELECT sum(a.active_ms) AS every,
      sum(a.active_ms) FILTER (WHERE ${practiceSurfaceSql("a.surface")}) AS practice
    FROM amp_active_days a
    WHERE a.learner_id=w.learner_id AND a.day>=w.week AND a.day<w.week+7
  ) d ON true`;

/** The dry run, per week. `unexplained`: weeks whose stored time is neither
 * every surface's sum nor the practice sum (a week that began before
 * migration 0202 and went on after it is one, and is still set right). */
export const PRACTICE_WEEKS_PLAN = `
  SELECT week::text AS week,count(*)::int AS learner_weeks,
    count(*) FILTER (WHERE stored<>practice)::int AS changing,
    count(*) FILTER (WHERE stored<practice)::int AS rising,
    count(*) FILTER (WHERE stored<>every AND stored<>practice)::int AS unexplained,
    round(sum(stored)/60000.0,1)::float8 AS minutes_before,
    round(sum(practice)/60000.0,1)::float8 AS minutes_after
  FROM (${WEEKS}) x GROUP BY week HAVING count(*) FILTER (WHERE stored<>practice)>0 ORDER BY week`;

const APPLY = `
  UPDATE amp_learner_weeks w SET active_ms=x.practice
  FROM (${WEEKS}) x
  WHERE x.learner_id=w.learner_id AND x.week=w.week AND w.active_ms<>x.practice`;

export type PracticeWeek = {
  week: string;
  learner_weeks: number;
  changing: number;
  rising: number;
  unexplained: number;
  minutes_before: number;
  minutes_after: number;
};

/** The plan, and with `apply` the write, in one transaction. The days are
 * locked against writers while it reads and writes (a heartbeat waits a
 * moment), so no minute credited meanwhile is lost. */
export async function recomputePracticeWeeks(
  pool: Pool,
  { apply = false }: { apply?: boolean } = {},
): Promise<{ weeks: PracticeWeek[]; written: number }> {
  const client = await pool.connect();
  try {
    await client.query(apply ? "BEGIN" : "BEGIN READ ONLY");
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query("SET LOCAL statement_timeout='60s'");
    if (apply) await client.query("LOCK TABLE amp_active_days IN SHARE MODE");
    const weeks = (await client.query<PracticeWeek>(PRACTICE_WEEKS_PLAN)).rows;
    const written = apply ? ((await client.query(APPLY)).rowCount ?? 0) : 0;
    await client.query(apply ? "COMMIT" : "ROLLBACK");
    return { weeks, written };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

if (process.argv[1]?.endsWith("recompute-practice-weeks.ts")) {
  if (!process.env.AMP_DATABASE_URL)
    throw new Error("AMP_DATABASE_URL is required");
  const apply = process.argv.includes("--apply");
  const pool = createDatabasePool({
    connectionString: process.env.AMP_DATABASE_URL,
  });
  try {
    const { weeks, written } = await recomputePracticeWeeks(pool, { apply });
    console.table(weeks);
    const sum = (key: "changing" | "minutes_before" | "minutes_after") =>
      weeks.reduce((total, week) => total + week[key], 0);
    console.log(
      `${sum("changing")} learner-weeks: ${sum("minutes_before").toFixed(1)} minutes stored, ${sum("minutes_after").toFixed(1)} as practice time.`,
    );
    console.log(
      apply
        ? `Applied: ${written} learner-weeks written.`
        : "Dry run: nothing written. Pass --apply to write.",
    );
  } finally {
    await pool.end();
  }
}
