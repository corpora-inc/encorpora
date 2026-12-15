import { createHash } from "node:crypto";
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

/** The children an answer numbered, in order: how many, and a hash of their
 * ids. A child added later comes last, so the numbers still hold. */
const peopleStamp = (ids: readonly string[]) =>
  `${ids.length}:${createHash("sha256").update(ids.join("\0")).digest("hex").slice(0, 16)}`;
const samePeople = (stamp: string, ids: readonly string[]) =>
  stamp === peopleStamp(ids.slice(0, Number.parseInt(stamp, 10) || 0));

export type InsightService = ReturnType<typeof insightService>;
export function insightService(options: {
  pool: Pool;
  client: AiClient;
  config: Pick<AiConfiguration, "audience" | "dailyBudgetMicros" | "models">;
}) {
  const { pool, client, config } = options;
  const { internal, available } = aiAudience(pool, config);

  /** What this account may still ask. A plan for any child is the family's. */
  async function limits(
    account: string,
    children: readonly ChildRecords[],
  ): Promise<InsightStatus & { daily: number | null; total: number | null }> {
    if (!(await available(account)))
      throw new FamilyError(404, "insights_unavailable");
    const { rows } = await pool.query<{
      plan: boolean;
      today: number;
      ever: number;
      spent: string;
    }>(
      `WITH mine AS (SELECT * FROM amp_ai_usage WHERE owner=$1 AND surface='family')
       SELECT EXISTS(SELECT 1 FROM amp_grants WHERE learner_id=ANY($2::text[]) AND status='active'
           AND starts_at<=now() AND ends_at>now()) AS plan,
         (SELECT COALESCE(sum(GREATEST(calls,unshown)),0) FROM mine
           WHERE day=(now() AT TIME ZONE 'UTC')::date)::int AS today,
         (SELECT COALESCE(sum(calls),0) FROM mine)::int AS ever,
         (SELECT COALESCE(sum(cost_micros),0) FROM amp_ai_usage
           WHERE day=(now() AT TIME ZONE 'UTC')::date)::text AS spent`,
      [account, children.map((child) => child.learnerId)],
    );
    const { plan, today, ever, spent } = rows[0]!;
    const unmetered = await internal(account);
    const daily = unmetered ? null : FAMILY_QUESTIONS_A_DAY;
    const total = unmetered || plan ? null : FREE_QUESTIONS;
    const limit = { daily, total };
    if (total !== null && ever >= total)
      return { ...limit, left: 0, none: "free" };
    if (Number(spent) >= config.dailyBudgetMicros)
      return { ...limit, left: 0, none: "paused" };
    if (daily === null) return { ...limit, left: null, none: null };
    const left = Math.max(
      0,
      Math.min(daily - today, total === null ? daily : total - ever),
    );
    return { ...limit, left, none: left ? null : "today" };
  }

  async function status(
    account: string,
    family: string,
  ): Promise<InsightStatus> {
    const { children } = await familyRecords(pool, account, family);
    const { left, none } = await limits(account, children);
    return { left, none };
  }

  /** Nothing asked or answered is stored, and nothing of it is logged. */
  async function ask(
    account: string,
    family: string,
    input: InsightAsk,
  ): Promise<InsightAnswer> {
    const { question } = input;
    const { today, children } = await familyRecords(pool, account, family);
    const { daily, total } = await limits(account, children);
    const ids = children.map((child) => child.learnerId);
    /** What to show, with what is left once this question is counted. */
    const answer = async (
      shown: Partial<InsightAnswer> = {},
    ): Promise<InsightAnswer> => {
      const { left, none } = await limits(account, children);
      return {
        reply: null,
        records: weekInWords(children),
        suggestion: null,
        actions: [],
        ...shown,
        next: left === 0 ? [] : (shown.next ?? []),
        people: peopleStamp(ids),
        left,
        none,
      };
    };
    // A child removed since moves the numbers: "Student 2" of an earlier
    // answer would be someone else, so that turn is left out.
    const earlier = input.earlier.filter((turn) =>
      samePeople(turn.people, ids),
    );
    if (!children.length) return answer();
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
    if (!taken.ok) return answer();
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
      turn: input.earlier.length + 1,
    });
    if (shown) console.info(log);
    else console.error(log);
    if (!result.ok || stopped) return answer();
    const reply = result.value;
    const fill = (text: string) => fillIn(sheet, text);
    return answer({
      reply,
      records: fill(reply.records),
      suggestion: reply.suggestion && fill(reply.suggestion),
      actions: reply.actions.flatMap((id) => targets.get(id) ?? []),
      next:
        input.earlier.length + 1 < MAX_INSIGHT_TURNS
          ? reply.next.map(fill)
          : [],
    });
  }

  return { available, status, ask };
}
