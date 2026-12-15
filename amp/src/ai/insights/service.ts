import type { Pool } from "pg";
import { FamilyError } from "../../family/contracts";
import { aiAudience } from "../audience";
import type { AiClient } from "../client";
import type { AiConfiguration } from "../config";
import { settleCall, takeCall } from "../usage";
import {
  fillIn,
  insightMessages,
  insightProblem,
  insightReplySchema,
} from "./answer";
import {
  FAMILY_QUESTIONS_A_DAY,
  FREE_QUESTIONS,
  MAX_INSIGHT_TURNS,
  type InsightAnswer,
  type InsightAsk,
  type InsightStatus,
} from "./contracts";
import {
  familyRecords,
  familySheet,
  weekInWords,
  type ChildRecords,
} from "./family";
import { insightsSystem } from "./prompt";

/** Thinking counts toward the first. */
const MAX_TOKENS = 4000;
const TIMEOUT_MS = 30_000;

export type InsightService = ReturnType<typeof insightService>;
export function insightService(options: {
  pool: Pool;
  client: AiClient;
  config: Pick<AiConfiguration, "audience" | "dailyBudgetMicros" | "models">;
}) {
  const { pool, client, config } = options;
  const { internal, available } = aiAudience(pool, config);

  /** What this account may still ask. A plan for any child is the family's. */
  async function limits(account: string, children: readonly ChildRecords[]) {
    if (!(await available(account)))
      throw new FamilyError(404, "insights_unavailable");
    if (await internal(account))
      return { daily: null, total: null, left: null, free: false };
    const { rows } = await pool.query<{
      plan: boolean;
      today: number;
      ever: number;
    }>(
      `SELECT EXISTS(SELECT 1 FROM amp_grants WHERE learner_id=ANY($2::text[]) AND status='active'
           AND starts_at<=now() AND ends_at>now()) AS plan,
         COALESCE(sum(GREATEST(calls,unshown)) FILTER (WHERE day=(now() AT TIME ZONE 'UTC')::date),0)::int AS today,
         COALESCE(sum(calls),0)::int AS ever
       FROM amp_ai_usage WHERE owner=$1 AND surface='family'`,
      [account, children.map((child) => child.learnerId)],
    );
    const { plan, today, ever } = rows[0]!;
    const daily = FAMILY_QUESTIONS_A_DAY;
    const total = plan ? null : FREE_QUESTIONS;
    const left = Math.max(
      0,
      Math.min(daily - today, total === null ? daily : total - ever),
    );
    return { daily, total, left, free: !plan };
  }

  async function status(
    account: string,
    family: string,
  ): Promise<InsightStatus> {
    const { children } = await familyRecords(pool, account, family);
    const { left, free } = await limits(account, children);
    return { left, free };
  }

  /** Nothing asked or answered is stored, and nothing of it is logged. */
  async function ask(
    account: string,
    family: string,
    { question, earlier }: InsightAsk,
  ): Promise<InsightAnswer> {
    const { today, children } = await familyRecords(pool, account, family);
    const { daily, total, ...standing } = await limits(account, children);
    const records: InsightAnswer = {
      ...standing,
      reply: null,
      records: weekInWords(children),
      suggestion: null,
      actions: [],
      next: [],
    };
    if (!children.length) return records;
    const { sheet, targets } = familySheet(today, children, {
      question,
      earlier,
    });
    const owner = { surface: "family", owner: account } as const;
    const taken = await takeCall(pool, {
      ...owner,
      daily,
      total,
      dailyBudgetMicros: config.dailyBudgetMicros,
    });
    if (!taken.ok) return records;
    // No connection is held while the model writes.
    const result = await client.ask({
      model: config.models.insights,
      system: insightsSystem,
      // A reply the checks refuse now is not repeated to the model.
      messages: insightMessages(
        sheet,
        earlier.filter((turn) => !insightProblem(sheet, turn.reply)),
        question,
      ),
      schema: insightReplySchema,
      maxTokens: MAX_TOKENS,
      timeoutMs: TIMEOUT_MS,
    });
    const stopped = result.ok ? insightProblem(sheet, result.value) : null;
    const shown = result.ok && !stopped;
    await settleCall(pool, {
      ...owner,
      day: taken.day,
      costMicros: result.costMicros,
      shown,
    });
    // How it went, never what was asked or answered.
    const log = JSON.stringify({
      aiInsight: result.ok ? (stopped ?? "shown") : result.reason,
      ...(result.ok ? {} : { detail: result.detail }),
      ms: result.ms,
      micros: result.costMicros,
      turn: earlier.length + 1,
    });
    if (shown) console.info(log);
    else console.error(log);
    if (!result.ok || stopped) return records;
    const reply = result.value;
    const left = standing.left === null ? null : Math.max(0, standing.left - 1);
    const fill = (text: string) => fillIn(sheet, text);
    return {
      ...standing,
      left,
      reply,
      records: fill(reply.records),
      suggestion: reply.suggestion && fill(reply.suggestion),
      actions: reply.actions.flatMap((id) => targets.get(id) ?? []),
      next:
        earlier.length + 1 < MAX_INSIGHT_TURNS && left !== 0
          ? reply.next.map(fill)
          : [],
    };
  }

  return { available, status, ask };
}
