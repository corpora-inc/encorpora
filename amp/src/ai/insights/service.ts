import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { accessGrantsFor, grantInForce } from "../../account/adult-access";
import { FamilyError } from "../../family/contracts";
import { isSchoolAccount } from "../../schools/principal";
import { aiAudience } from "../audience";
import type { AiClient } from "../client";
import type { AiConfiguration } from "../config";
import { soFar } from "../so-far";
import { settleCall, takeCall } from "../usage";
import { fillIn, insightMessages, insightReplySchema } from "./answer";
import {
  FAMILY_QUESTIONS_A_DAY,
  FREE_QUESTIONS,
  MAX_INSIGHT_TURNS,
  type InsightAnswer,
  type InsightAsk,
  type InsightPart,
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
  const { internal, available: hasAi } = aiAudience(pool, config);
  /** A parent's to ask, never a school student's. */
  const available = async (account: string) =>
    !isSchoolAccount(account) && (await hasAi(account));

  /** What this account may still ask. A plan for any child is the family's. */
  async function limits(
    account: string,
    children: readonly ChildRecords[],
  ): Promise<InsightStatus & { daily: number | null; total: number | null }> {
    if (!(await available(account)))
      throw new FamilyError(404, "insights_unavailable");
    const access = await accessGrantsFor(
      pool,
      children.map((child) => child.learnerId),
    );
    const plan = access.grants.some((grant) => grantInForce(grant, access.now));
    const { rows } = await pool.query<{
      today: number;
      ever: number;
      spent: string;
    }>(
      `WITH mine AS (SELECT * FROM amp_ai_usage WHERE owner=$1 AND surface='family')
       SELECT (SELECT COALESCE(sum(GREATEST(calls,unshown)),0) FROM mine
           WHERE day=(now() AT TIME ZONE 'UTC')::date)::int AS today,
         (SELECT COALESCE(sum(calls),0) FROM mine)::int AS ever,
         (SELECT COALESCE(sum(cost_micros),0) FROM amp_ai_usage
           WHERE day=(now() AT TIME ZONE 'UTC')::date)::text AS spent`,
      [account],
    );
    const { today, ever, spent } = rows[0]!;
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
    show?: (part: InsightPart) => void,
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
    const fill = (text: string) => fillIn(sheet, text);
    // No connection is held while the model writes.
    const result = await client.ask({
      model: config.models.insights,
      system: insightsSystem,
      messages: insightMessages(sheet, earlier, question),
      schema: insightReplySchema,
      maxTokens: MAX_TOKENS,
      timeoutMs: TIMEOUT_MS,
      onText: (json) => {
        const records = fill(soFar(json, "records"));
        if (records)
          show?.({ records, suggestion: fill(soFar(json, "suggestion")) });
      },
    });
    await settleCall(pool, {
      ...owner,
      day: taken.day,
      costMicros: result.costMicros,
      shown: result.ok,
    });
    // How it went, never what was asked or answered.
    const log = JSON.stringify({
      aiInsight: result.ok ? "shown" : result.reason,
      ...(result.ok ? {} : { detail: result.detail }),
      ms: result.ms,
      micros: result.costMicros,
      turn: input.earlier.length + 1,
    });
    if (result.ok) console.info(log);
    else console.error(log);
    if (!result.ok) return answer();
    const reply = result.value;
    return answer({
      reply,
      records: fill(reply.records),
      suggestion: reply.suggestion && fill(reply.suggestion),
      actions: reply.actions.flatMap((id) => targets.get(id) ?? []).slice(0, 3),
      next:
        input.earlier.length + 1 < MAX_INSIGHT_TURNS
          ? reply.next.slice(0, 3).map(fill)
          : [],
    });
  }

  return { available, status, ask };
}
