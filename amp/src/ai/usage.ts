import type { Pool, PoolClient } from "pg";

/** Daily limits on AI help, per owner and for AMP as a whole.
 *
 * `takeCall` counts a call before it is made, in one statement, so two taps
 * at once cannot both take the last one. `settleCall` adds its cost and gives
 * the call back when the person got a prebaked answer instead. */
export type AiSurface = "explain" | "family" | "class";
type Db = Pool | PoolClient;

export type CallTaken =
  { ok: true; day: string } | { ok: false; reason: "limit" | "budget" };

export async function takeCall(
  db: Db,
  input: {
    surface: AiSurface;
    owner: string;
    /** Calls a day, or null for no limit (internal accounts). */
    daily: number | null;
    /** Calls ever (the free questions), or null for no limit. */
    total?: number | null;
    dailyBudgetMicros: number;
  },
): Promise<CallTaken> {
  const spent = await db.query<{ micros: string }>(
    `SELECT COALESCE(sum(cost_micros),0)::text AS micros FROM amp_ai_usage
     WHERE day=(now() AT TIME ZONE 'UTC')::date`,
  );
  if (Number(spent.rows[0]!.micros) >= input.dailyBudgetMicros)
    return { ok: false, reason: "budget" };
  if (input.total != null) {
    const used = await db.query<{ calls: number }>(
      "SELECT COALESCE(sum(calls),0)::int AS calls FROM amp_ai_usage WHERE owner=$1 AND surface=$2",
      [input.owner, input.surface],
    );
    if (used.rows[0]!.calls >= input.total)
      return { ok: false, reason: "limit" };
  }
  if (input.daily === 0) return { ok: false, reason: "limit" };
  const taken = await db.query<{ day: string }>(
    `INSERT INTO amp_ai_usage AS u (day,surface,owner,calls)
     VALUES ((now() AT TIME ZONE 'UTC')::date,$1,$2,1)
     ON CONFLICT (day,surface,owner) DO UPDATE SET calls=u.calls+1
       WHERE $3::int IS NULL OR u.calls<$3::int
     RETURNING day::text`,
    [input.surface, input.owner, input.daily],
  );
  const row = taken.rows[0];
  return row ? { ok: true, day: row.day } : { ok: false, reason: "limit" };
}

export async function settleCall(
  db: Db,
  input: {
    surface: AiSurface;
    owner: string;
    day: string;
    costMicros: number;
    /** Whether an AI reply was shown. */
    shown: boolean;
  },
): Promise<void> {
  await db.query(
    `UPDATE amp_ai_usage SET cost_micros=cost_micros+$4,
       calls=GREATEST(0,calls-$5::int)
     WHERE day=$1::date AND surface=$2 AND owner=$3`,
    [
      input.day,
      input.surface,
      input.owner,
      input.costMicros,
      input.shown ? 0 : 1,
    ],
  );
}
