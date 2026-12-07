import type { Pool } from "pg";
import { actorPerson } from "../schools/authz.js";
import { classRoster, rangeSchema } from "../schools/evidence.js";
import type { defineSchoolRoute } from "../schools/routes.js";
import {
  applyRewardSettings,
  DEFAULT_REWARD_SETTINGS,
  settingsFromRow,
  type RewardSettings,
  type SettingsRow,
} from "./settings.js";

const CLASS = "/api/v1/school/classes/:class/rewards";
const classParam = ({ params }: { params: Record<string, string> }) =>
  ({ kind: "class", classId: params.class! }) as const;

async function classSettings(
  db: Pick<Pool, "query">,
  classId: string,
): Promise<RewardSettings> {
  const row = (
    await db.query(
      "SELECT enabled,market_opens,market_days,practice_answers,daily_play_minutes FROM amp_reward_class_settings WHERE class_id=$1",
      [classId],
    )
  ).rows[0] as SettingsRow | undefined;
  return row ? settingsFromRow(row) : { ...DEFAULT_REWARD_SETTINGS };
}

/**
 * A class's reward controls and what its students did with them. The class
 * route table (`defineSchoolRoute`) authorizes every call with `can`: a
 * teacher reaches only the classes they teach, a family's parent only their
 * family's class, and a student never.
 */
export function defineRewardClassRoutes(define: typeof defineSchoolRoute) {
  define({
    method: "GET",
    url: CLASS,
    action: "settings.read",
    target: classParam,
    handler: async ({ target, pool }) => ({
      settings: await classSettings(pool, target.classId),
    }),
  });
  /** One tap turns rewards on or off; the other controls change alone. */
  define({
    method: "POST",
    url: CLASS,
    action: "settings.write",
    target: classParam,
    bodyLimit: 1024,
    handler: async ({ request, actor, target, repository }) =>
      repository.transaction(async (client) => {
        await client.query("SELECT 1 FROM amp_classes WHERE id=$1 FOR UPDATE", [
          target.classId,
        ]);
        const next = applyRewardSettings(
          await classSettings(client, target.classId),
          request.body,
        );
        await client.query(
          `INSERT INTO amp_reward_class_settings(class_id,enabled,market_opens,market_days,practice_answers,daily_play_minutes,updated_by)
           VALUES($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT(class_id) DO UPDATE SET enabled=EXCLUDED.enabled,market_opens=EXCLUDED.market_opens,
             market_days=EXCLUDED.market_days,practice_answers=EXCLUDED.practice_answers,
             daily_play_minutes=EXCLUDED.daily_play_minutes,updated_by=EXCLUDED.updated_by,updated_at=now()`,
          [
            target.classId,
            next.enabled,
            next.marketOpens,
            next.marketDays,
            next.practiceAnswers,
            next.dailyPlayMinutes,
            actorPerson(actor, target),
          ],
        );
        return { settings: next };
      }),
  });
  /** Per student over `from`–`to` (their own days): points earned and
   * spent, minutes in the market (games included, the visit is one clock)
   * and in games, against minutes practicing. */
  define({
    method: "GET",
    url: `${CLASS}/students`,
    action: "grades.read",
    target: classParam,
    handler: async ({ request, target, pool }) => {
      const range = rangeSchema.parse(request.query);
      const roster = await classRoster(pool, target.classId);
      const rows = (
        await pool.query(
          `SELECT r.person_id,r.learner_id,
             COALESCE(l.earned,0)::int AS earned,COALESCE(l.spent,0)::int AS spent,
             COALESCE(b.balance,0)::int AS balance,
             COALESCE(v.seconds,0)::float8 AS market_seconds,
             COALESCE(g.seconds,0)::float8 AS game_seconds,
             COALESCE(a.ms,0)::float8 AS practice_ms
           FROM unnest($1::uuid[],$2::text[]) AS r(person_id,learner_id)
           LEFT JOIN LATERAL (SELECT sum(amount) FILTER (WHERE amount>0) AS earned,-sum(amount) FILTER (WHERE amount<0) AS spent
             FROM amp_reward_ledger WHERE learner_id=r.learner_id
               AND (created_at AT TIME ZONE amp_learner_zone(r.learner_id))::date BETWEEN $3::date AND $4::date) l ON true
           LEFT JOIN LATERAL (SELECT sum(amount) AS balance FROM amp_reward_ledger WHERE learner_id=r.learner_id) b ON true
           LEFT JOIN LATERAL (SELECT sum(EXTRACT(EPOCH FROM LEAST(COALESCE(ended_at,clock_timestamp()),ends_at)-started_at)) AS seconds
             FROM amp_market_visits WHERE learner_id=r.learner_id
               AND (started_at AT TIME ZONE amp_learner_zone(r.learner_id))::date BETWEEN $3::date AND $4::date) v ON true
           LEFT JOIN LATERAL (SELECT sum(EXTRACT(EPOCH FROM LEAST(COALESCE(ended_at,clock_timestamp()),ends_at)-started_at)) AS seconds
             FROM amp_game_sessions WHERE learner_id=r.learner_id AND day BETWEEN $3::date AND $4::date) g ON true
           LEFT JOIN LATERAL (SELECT sum(active_ms) AS ms FROM amp_active_days
             WHERE learner_id=r.learner_id AND surface IN ('practice','lesson','feedback')
               AND day BETWEEN $3::date AND $4::date) a ON true
           ORDER BY r.person_id`,
          [
            roster.map((m) => m.personId),
            roster.map((m) => m.learnerId),
            range.from,
            range.to,
          ],
        )
      ).rows;
      const minutes = (seconds: number) => Math.round(seconds / 6) / 10;
      return {
        range,
        settings: await classSettings(pool, target.classId),
        students: rows.map((row) => {
          const market = minutes(row.market_seconds);
          const practice = minutes(row.practice_ms / 1000);
          return {
            personId: row.person_id,
            earned: row.earned,
            spent: row.spent,
            balance: row.balance,
            marketMinutes: market,
            gameMinutes: minutes(row.game_seconds),
            practiceMinutes: practice,
            /** The visit's share of the time: market over market plus
             * practice. Null before either. */
            rewardShare:
              market + practice > 0
                ? Math.round((market / (market + practice)) * 1000) / 1000
                : null,
          };
        }),
      };
    },
  });
}
