import { createHash } from "node:crypto";
import type { Pool } from "pg";
import type { PracticeSettings } from "../../learning/practice-settings";
import { recordAiHelp } from "../../schools/help-events";
import { isSchoolAccount } from "../../schools/principal";
import {
  ApiError,
  type LearnerTransaction,
  type Outcome,
  type Repository,
} from "../../server/repository";
import { isTrialAccount } from "../../server/trials";
import type { AiClient } from "../client";
import type { AiConfiguration } from "../config";
import { settleCall, takeCall } from "../usage";
import { explainProblem, followUps } from "./check";
import type { ExplainAnswer, ExplainAsk, ExplainReport } from "./contracts";
import { EXPLAIN_PROMPT_VERSION, explainSystem } from "./prompt";
import {
  explainContext,
  explainMessages,
  explainQuestions,
  explainReplySchema,
  MAX_EXPLAIN_TURNS,
  questionsFor,
  type AnsweredProblem,
  type ExplainReply,
  type ExplainTurn,
} from "./request";

export const EXPLAIN_TAPS_A_DAY = 40;
/** Thinking counts toward the first; a child waits no longer than the second. */
const MAX_TOKENS = 2000;
const TIMEOUT_MS = 15_000;

const hash = (...parts: string[]) =>
  createHash("sha256").update(parts.join("\0")).digest("hex");
type StoredReply = {
  id: string;
  parent_id: string | null;
  problem_hash: string;
  question: string;
  reply: ExplainReply;
  reported: string | null;
};

export type ExplainService = ReturnType<typeof explainService>;
export function explainService(options: {
  pool: Pool;
  repository: Pick<Repository, "transaction">;
  client: AiClient;
  config: Pick<AiConfiguration, "audience" | "dailyBudgetMicros" | "models">;
}) {
  const { pool, client, config } = options;

  const internal = async (account: string) =>
    !!(
      await pool.query(
        "SELECT 1 FROM amp_account_classifications WHERE 'amp|'||user_id=$1 AND category='internal'",
        [account],
      )
    ).rowCount;
  /** School students wait for their school's own switch and agreement
   * (34 CFR 99.31(a)(1)). */
  const available = async (account: string) =>
    !isSchoolAccount(account) &&
    (config.audience === "all" ||
      (!isTrialAccount(account) && (await internal(account))));

  /** What can be asked about this answer now; empty offers nothing. */
  async function offer(
    account: string,
    learnerId: string,
    settings: Pick<PracticeSettings, "aiHelp">,
    outcome: Pick<Outcome, "correct" | "skipped" | "response">,
  ) {
    if (!settings.aiHelp || !(await available(account))) return [];
    const { rows } = await pool.query<{ calls: number; micros: string }>(
      `SELECT COALESCE(sum(GREATEST(calls,unshown)) FILTER (WHERE surface='explain' AND owner=$1),0)::int AS calls,
         COALESCE(sum(cost_micros),0)::text AS micros
       FROM amp_ai_usage WHERE day=(now() AT TIME ZONE 'UTC')::date`,
      [learnerId],
    );
    const { calls, micros } = rows[0]!;
    if (Number(micros) >= config.dailyBudgetMicros) return [];
    if (calls >= EXPLAIN_TAPS_A_DAY && !(await internal(account))) return [];
    return questionsFor({
      response: outcome.skipped ? null : outcome.response,
      correct: outcome.correct,
    });
  }

  /** The answered problem, from the learner's own records. */
  async function answeredProblem(tx: LearnerTransaction, problemId: string) {
    const problem = await tx.problem(problemId);
    if (!problem) throw new ApiError(404, "Problem not found");
    const outcome = await tx.attemptByProblem(problemId);
    // Before an answer there is the hint and the lesson.
    if (!outcome && !problem.skipped)
      throw new ApiError(409, "Answer this problem first.");
    return {
      settings: await tx.practiceSettings(),
      problem,
      answered: {
        problem,
        response: outcome ? outcome.response : null,
        correct: outcome?.correct ?? false,
        steps: outcome?.explanation ?? problem.explanation,
      } satisfies AnsweredProblem,
    };
  }

  const stored = async (id: string) =>
    (
      await pool.query<StoredReply>(
        "SELECT id,parent_id,problem_hash,question,reply,reported FROM amp_ai_replies WHERE id=$1 AND stopped IS NULL",
        [id],
      )
    ).rows[0];

  /** The question a tap stands for, and what came before it; null when some
   * of that was reported, which is never sent on. */
  async function resolve(ask: ExplainAsk["ask"], problemHash: string) {
    if ("question" in ask)
      return {
        question: explainQuestions[ask.question] as string,
        earlier: [] as ExplainTurn[],
        parent: null,
      };
    const parent = await stored(ask.replyId);
    const question = parent?.reply.next[ask.next];
    // A reply about another problem, or another answer to this one.
    if (!parent || !question || parent.problem_hash !== problemHash)
      throw new ApiError(404, "Question not found");
    const earlier: ExplainTurn[] = [];
    for (
      let at: StoredReply | undefined = parent;
      at;
      at = at.parent_id ? await stored(at.parent_id) : undefined
    ) {
      if (at.reported) return null;
      earlier.unshift({ question: at.question, reply: at.reply });
    }
    return { question, earlier, parent: parent.id };
  }

  async function answer(
    account: string,
    learnerId: string,
    input: ExplainAsk,
  ): Promise<ExplainAnswer> {
    const { problem, answered, settings } =
      await options.repository.transaction(account, learnerId, (tx) =>
        answeredProblem(tx, input.problemId),
      );
    const none = { reply: null };
    if (!settings.aiHelp || !(await available(account))) return none;
    const context = explainContext(answered);
    const problemHash = hash(context);
    const asked = await resolve(input.ask, problemHash);
    if (!asked) return none;
    const { question, earlier, parent } = asked;
    const messages = explainMessages(answered, earlier, question);
    const model = config.models.explain;
    const requestHash = hash(
      model,
      EXPLAIN_PROMPT_VERSION,
      JSON.stringify(messages),
    );
    const open = async (id: string, reply: ExplainReply) => {
      await recordAiHelp(pool, learnerId, problem.public).catch((error) =>
        console.error("AI help not recorded", error),
      );
      return { reply: { id, text: reply.text, next: reply.next } };
    };

    const again = (
      await pool.query<{ id: string; reply: ExplainReply }>(
        `SELECT id,reply FROM amp_ai_replies WHERE request_hash=$1
         AND stopped IS NULL AND reported IS NULL LIMIT 1`,
        [requestHash],
      )
    ).rows[0];
    if (again) return open(again.id, again.reply);

    const owner = { surface: "explain", owner: learnerId } as const;
    const taken = await takeCall(pool, {
      ...owner,
      daily: (await internal(account)) ? null : EXPLAIN_TAPS_A_DAY,
      dailyBudgetMicros: config.dailyBudgetMicros,
    });
    if (!taken.ok) return none;
    // No connection is held while the model writes.
    const result = await client.ask({
      model,
      system: explainSystem,
      messages,
      schema: explainReplySchema,
      maxTokens: MAX_TOKENS,
      timeoutMs: TIMEOUT_MS,
    });
    const stopped = result.ok ? explainProblem(answered, result.value) : null;
    const show = result.ok && !stopped;
    await settleCall(pool, {
      ...owner,
      day: taken.day,
      costMicros: result.costMicros,
      shown: show,
    });
    if (!result.ok) {
      console.error(
        JSON.stringify({
          aiExplain: result.reason,
          detail: result.detail,
          ms: result.ms,
        }),
      );
      return none;
    }
    const reply: ExplainReply = {
      text: result.value.text,
      next:
        earlier.length + 1 < MAX_EXPLAIN_TURNS
          ? followUps(result.value, [
              ...earlier.map((turn) => turn.question),
              question,
            ])
          : [],
    };
    const saved = await pool.query<{ id: string }>(
      `INSERT INTO amp_ai_replies(request_hash,problem_hash,parent_id,template_id,context,
         question,reply,model,prompt_version,cost_micros,ms,stopped)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [
        requestHash,
        problemHash,
        parent,
        problem.public.templateId,
        context,
        question,
        JSON.stringify(reply),
        model,
        EXPLAIN_PROMPT_VERSION,
        result.costMicros,
        result.ms,
        stopped,
      ],
    );
    return show ? open(saved.rows[0]!.id, reply) : none;
  }

  async function report({ replyId, reason }: ExplainReport) {
    const { rowCount } = await pool.query(
      "UPDATE amp_ai_replies SET reported=COALESCE(reported,$2) WHERE id=$1 AND stopped IS NULL",
      [replyId, reason],
    );
    if (!rowCount) throw new ApiError(404, "Reply not found");
  }

  return { available, offer, answer, report };
}
