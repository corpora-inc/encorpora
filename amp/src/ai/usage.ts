import type { Pool, PoolClient } from "pg";

/** Daily limits on AI help, per owner and for AMP as a whole.
 *
 * `takeCall` counts a call before it is made, one at a time for each owner,
 * so two taps at once cannot both take the last one. `settleCall` adds its
 * cost and gives the call back when the person got a prebaked answer
 * instead. A call that cost money and showed nothing is counted apart, up to
 * the same daily number, so no one can spend without end on refused replies. */
export type AiSurface = "explain" | "family" | "class" | "demo";

/** The demo school's part of the day's budget. Anyone can open the demo, so
 * it pauses before a family or a teacher does: when it has spent this part,
 * or when this part is all that is left for everyone. */
const DEMO_SHARE = 0.2;
export function budgetSpent(
  surface: AiSurface,
  spent: { all: number; demo: number },
  dailyBudgetMicros: number,
): boolean {
  if (surface !== "demo") return spent.all >= dailyBudgetMicros;
  const share = dailyBudgetMicros * DEMO_SHARE;
  return spent.demo >= share || spent.all >= dailyBudgetMicros - share;
}

/** What a call is expected to cost, held until it is settled. */
const HELD_MICROS: Record<AiSurface, number> = {
  explain: 10_000,
  family: 30_000,
  class: 50_000,
  demo: 50_000,
};

export type CallTaken =
  { ok: true; day: string } | { ok: false; reason: "limit" | "budget" };

export async function takeCall(
  pool: Pool,
  input: {
    surface: AiSurface;
    /** A learner for Explain, an account for Insights. */
    owner: string;
    /** Calls a day, or null for no limit (internal accounts). */
    daily: number | null;
    /** Calls ever (the free questions), or null for no limit. */
    total?: number | null;
    dailyBudgetMicros: number;
  },
): Promise<CallTaken> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const taken = await take(client, input);
    await client.query("COMMIT");
    return taken;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function take(
  client: PoolClient,
  input: Parameters<typeof takeCall>[1],
): Promise<CallTaken> {
  const { surface, owner, daily, total } = input;
  // Its own statement: the counts below are read after the lock is held.
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    `amp-ai:${surface}:${owner}`,
  ]);
  const { rows } = await client.query<{
    day: string;
    all: string;
    demo: string;
    today: number;
    unshown: number;
    ever: number;
  }>(
    `WITH now AS (SELECT (now() AT TIME ZONE 'UTC')::date AS day),
     mine AS (SELECT u.*, u.day=now.day AS today FROM amp_ai_usage u, now
       WHERE owner=$1 AND surface=$2),
     spent AS (SELECT COALESCE(sum(cost_micros+held_micros),0) AS all_of_it,
         COALESCE(sum(cost_micros+held_micros) FILTER (WHERE surface='demo'),0) AS demo
       FROM amp_ai_usage u, now WHERE u.day=now.day)
     SELECT now.day::text, spent.all_of_it::text AS all, spent.demo::text AS demo,
       (SELECT COALESCE(sum(calls) FILTER (WHERE today),0) FROM mine)::int AS today,
       (SELECT COALESCE(sum(unshown) FILTER (WHERE today),0) FROM mine)::int AS unshown,
       (SELECT COALESCE(sum(calls),0) FROM mine)::int AS ever
     FROM now, spent`,
    [owner, surface],
  );
  const now = rows[0]!;
  const spent = { all: Number(now.all), demo: Number(now.demo) };
  if (budgetSpent(surface, spent, input.dailyBudgetMicros))
    return { ok: false, reason: "budget" };
  if (
    (daily !== null && (now.today >= daily || now.unshown >= daily)) ||
    (total != null && now.ever >= total)
  )
    return { ok: false, reason: "limit" };
  await client.query(
    `INSERT INTO amp_ai_usage AS u (day,surface,owner,learner_id,calls,held_micros)
     VALUES ($1,$2,$3,$4,1,$5)
     ON CONFLICT (day,surface,owner) DO UPDATE SET calls=u.calls+1,
       held_micros=u.held_micros+$5`,
    [
      now.day,
      surface,
      owner,
      surface === "explain" ? owner : null,
      HELD_MICROS[surface],
    ],
  );
  return { ok: true, day: now.day };
}

export async function settleCall(
  pool: Pool,
  input: {
    surface: AiSurface;
    owner: string;
    day: string;
    costMicros: number;
    /** Whether an AI reply was shown. */
    shown: boolean;
  },
): Promise<void> {
  await pool.query(
    `UPDATE amp_ai_usage SET cost_micros=cost_micros+$4,
       held_micros=GREATEST(0,held_micros-$6),
       calls=GREATEST(0,calls-$5::int),
       unshown=unshown+CASE WHEN $4>0 THEN $5::int ELSE 0 END
     WHERE day=$1::date AND surface=$2 AND owner=$3`,
    [
      input.day,
      input.surface,
      input.owner,
      input.costMicros,
      input.shown ? 0 : 1,
      HELD_MICROS[input.surface],
    ],
  );
}
