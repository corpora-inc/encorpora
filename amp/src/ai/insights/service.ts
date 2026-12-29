import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { accessGrantsFor, grantInForce } from "../../account/adult-access";
import { FamilyError } from "../../family/contracts";
import { aiMayReadRecords } from "../../schools/ai-records";
import { SchoolError } from "../../schools/contracts";
import { isSchoolAccount } from "../../schools/principal";
import { aiAudience } from "../audience";
import type { AiClient } from "../client";
import type { AiConfiguration } from "../config";
import { soFar } from "../so-far";
import { budgetSpent, settleCall, takeCall, type AiSurface } from "../usage";
import { inSentence } from "../../schools/today";
import { closed, fillIn, insightMessages, insightReplySchema } from "./answer";
import {
  FAMILY_QUESTIONS_A_DAY,
  FREE_QUESTIONS,
  MAX_INSIGHT_TURNS,
  type InsightAnswer,
  type InsightAsk,
  type InsightPart,
  type InsightQuestion,
  type InsightStatus,
} from "./contracts";
import { classRecords } from "./class-records";
import { classInWords, classSheet } from "./class-sheet";
import { familyRecords, familySheet, weekInWords } from "./family";
import { insightsSystemFor } from "./prompt";
import { readyWords } from "./ready";
import { order, skillTitle } from "./records";
import type { Conversation, RecordsSheet } from "./records";
import { hideNames } from "./sheet";

/** Thinking counts toward the first. */
const MAX_TOKENS = 4000;
const TIMEOUT_MS = 30_000;

type Asked = {
  surface: Exclude<AiSurface, "explain">;
  /** The learners on the sheet, in its order. */
  learners: readonly string[];
};
/** A class a teacher asks about, as the route found it. The demo school's
 * has its own part of the day's budget. */
export type AskedClass = { classId: string; demo?: boolean };
const classSurface = ({ demo }: AskedClass) => (demo ? "demo" : "class");
/** What a question is asked over: a family's records, or a class's. */
type Records = Asked & {
  /** A class's students as its screens know them, in the sheet's order. */
  people?: readonly string[];
  sheet: (conversation: Conversation) => RecordsSheet;
  /** AMP's own words, when there is no AI answer. */
  inWords: () => string;
};

/** The question in words, written here unless someone typed it. Who it is
 * about must be among `learners`, the ones this adult may read, and is said
 * by label. Null: it follows an answer that is no longer whole. */
export function questionInWords(
  question: InsightQuestion,
  earlier: InsightAsk["earlier"],
  learners: readonly string[],
): string | null {
  if (typeof question === "string") return question;
  if ("follow" in question)
    return earlier.at(-1)?.reply.next[question.follow] ?? null;
  if (question.ready === "everyone" || question.ready === "pull-aside")
    return readyWords(question, "");
  const at = learners.indexOf(question.learner);
  if (at < 0 || (question.ready === "help" && !order.has(question.skill)))
    throw new FamilyError(404, "not_found");
  return readyWords(
    question,
    `Student ${at + 1}`,
    question.ready === "help" ? inSentence(skillTitle(question.skill)) : "",
  );
}

/** A question AMP wrote about a student: a class's screens name them by
 * person, the sheet by learner. Refused for anyone not in the class now,
 * whatever a page left open still shows. */
function ofStudentHere(
  input: InsightAsk,
  { people = [], learners }: Records,
): InsightAsk {
  const { question } = input;
  if (typeof question === "string" || !("learner" in question)) return input;
  const learner = learners[people.indexOf(question.learner)];
  if (!learner || (question.ready === "help" && !order.has(question.skill)))
    throw new SchoolError(404, "not_found");
  return { ...input, question: { ...question, learner } };
}

/** The people an answer numbered, in order: how many, and a hash of their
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

  const ofFamily = async (
    account: string,
    family: string,
  ): Promise<Records> => {
    const { today, children } = await familyRecords(pool, account, family);
    return {
      surface: "family",
      learners: children.map((child) => child.learnerId),
      sheet: (conversation) => familySheet(today, children, conversation),
      inWords: () => weekInWords(children),
    };
  };
  /** The route has checked the teacher; `classRecords` checks the class. */
  const ofClass = async (asked: AskedClass, now?: Date): Promise<Records> => {
    const records = await classRecords(pool, asked.classId, now);
    return {
      surface: classSurface(asked),
      learners: records.students.map((student) => student.learnerId),
      people: records.students.map((student) => student.personId),
      sheet: (conversation) => classSheet(records, conversation),
      inWords: () => classInWords(records),
    };
  };

  /** Without a plan a family has a few questions, ever. A plan for any child
   * is the family's. A class has no such limit. */
  async function questionsEver({ surface, learners }: Asked) {
    if (surface !== "family") return null;
    const access = await accessGrantsFor(pool, learners);
    return access.grants.some((grant) => grantInForce(grant, access.now))
      ? null
      : FREE_QUESTIONS;
  }

  /** What this account may still ask. */
  async function limits(
    account: string,
    asked: Asked,
  ): Promise<InsightStatus & { daily: number | null; total: number | null }> {
    if (!(await available(account)))
      throw asked.surface === "family"
        ? new FamilyError(404, "insights_unavailable")
        : new SchoolError(404, "not_found");
    const free = await questionsEver(asked);
    const { rows } = await pool.query<{
      today: number;
      ever: number;
      all: string;
      demo: string;
    }>(
      `WITH mine AS (SELECT * FROM amp_ai_usage WHERE owner=$1 AND surface=$2)
       SELECT (SELECT COALESCE(sum(GREATEST(calls,unshown)),0) FROM mine
           WHERE day=(now() AT TIME ZONE 'UTC')::date)::int AS today,
         (SELECT COALESCE(sum(calls),0) FROM mine)::int AS ever,
         COALESCE(sum(cost_micros),0)::text AS all,
         COALESCE(sum(cost_micros) FILTER (WHERE surface='demo'),0)::text AS demo
       FROM amp_ai_usage WHERE day=(now() AT TIME ZONE 'UTC')::date`,
      [account, asked.surface],
    );
    const { today, ever, all, demo } = rows[0]!;
    const unmetered = await internal(account);
    const daily = unmetered ? null : FAMILY_QUESTIONS_A_DAY;
    const total = unmetered ? null : free;
    const limit = { daily, total };
    if (total !== null && ever >= total)
      return { ...limit, left: 0, none: "free" };
    const spent = { all: Number(all), demo: Number(demo) };
    if (budgetSpent(asked.surface, spent, config.dailyBudgetMicros))
      return { ...limit, left: 0, none: "paused" };
    if (daily === null) return { ...limit, left: null, none: null };
    const left = Math.max(
      0,
      Math.min(daily - today, total === null ? daily : total - ever),
    );
    return { ...limit, left, none: left ? null : "today" };
  }

  async function statusOf(
    account: string,
    asked: Asked,
  ): Promise<InsightStatus> {
    const { left, none } = await limits(account, asked);
    return { left, none };
  }

  /** Nothing asked or answered is stored, and nothing of it is logged. */
  async function askOf(
    account: string,
    records: Records,
    input: InsightAsk,
    show?: (part: InsightPart) => void,
  ): Promise<InsightAnswer> {
    const { daily, total } = await limits(account, records);
    const ids = records.learners;
    /** What to show, with what is left once this question is counted. */
    const answer = async (
      shown: Partial<InsightAnswer> = {},
    ): Promise<InsightAnswer> => {
      const { left, none } = await limits(account, records);
      return {
        reply: null,
        asked: null,
        records: records.inWords(),
        suggestion: null,
        actions: [],
        ...shown,
        next: left === 0 ? [] : (shown.next ?? []),
        people: peopleStamp(ids),
        left,
        none,
      };
    };
    // Someone removed since moves the numbers: "Student 2" of an earlier
    // answer would be someone else, so that turn is left out.
    const earlier = input.earlier.filter((turn) =>
      samePeople(turn.people, ids),
    );
    const dropped = input.earlier.at(-1) !== earlier.at(-1);
    const words = questionInWords(input.question, dropped ? [] : earlier, ids);
    if (!ids.length || words === null) return answer();
    const { sheet, targets } = records.sheet({ question: words, earlier });
    // One of an answer's own questions names a skill by its id.
    const question =
      typeof input.question === "string"
        ? words
        : words.replace(
            /\{(s\d+)\}/gi,
            (_, id: string) =>
              sheet.skills.find((skill) => skill.id === id.toLowerCase())
                ?.title ?? "",
          );
    const owner = { surface: records.surface, owner: account } as const;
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
      system: insightsSystemFor(sheet.scope),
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
    const read = hideNames(question, sheet.people);
    return answer({
      reply,
      asked: read === input.question ? null : read,
      records: closed(fill(reply.records)),
      suggestion: reply.suggestion && closed(fill(reply.suggestion)),
      actions: reply.actions.flatMap((id) => targets.get(id) ?? []).slice(0, 3),
      next:
        input.earlier.length + 1 < MAX_INSIGHT_TURNS
          ? reply.next.slice(0, 3).map(fill)
          : [],
    });
  }

  return {
    available,
    status: async (account: string, family: string) =>
      statusOf(account, await ofFamily(account, family)),
    ask: async (
      account: string,
      family: string,
      input: InsightAsk,
      show?: (part: InsightPart) => void,
    ) => askOf(account, await ofFamily(account, family), input, show),
    /** A class's teacher asks about the class (docs/ai-help.md). */
    classStatus: async (account: string, asked: AskedClass) => {
      if (!(await aiMayReadRecords(pool, asked.classId)))
        throw new SchoolError(404, "not_found");
      return statusOf(account, { surface: classSurface(asked), learners: [] });
    },
    askClass: async (
      account: string,
      asked: AskedClass,
      input: InsightAsk,
      show?: (part: InsightPart) => void,
      now?: Date,
    ) => {
      const records = await ofClass(asked, now);
      return askOf(account, records, ofStudentHere(input, records), show);
    },
  };
}
