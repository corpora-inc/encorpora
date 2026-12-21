import type { Pool } from "pg";
import { skills } from "../../curriculum/catalog.js";
import { SchoolError } from "../../schools/contracts.js";
import { aiAudience } from "../audience.js";
import type { AiClient } from "../client.js";
import type { AiConfiguration } from "../config.js";
import { settleCall, takeCall } from "../usage.js";
import {
  type ClassAnswer,
  type ClassQuestion,
  teachingIdea,
} from "./class-contracts.js";
import { FAMILY_QUESTIONS_A_DAY } from "./contracts.js";

const tasks = {
  reteach:
    "Show a quick way to reteach this skill with one concrete example. Include a question and what a correct explanation would sound like.",
  check:
    "Write one short exit question for this skill, with the correct answer and a way to distinguish reasoning from a guess.",
  practice:
    "Give a quiet, private check-in a math teacher can use to help someone start independent practice. Separate access obstacles from math difficulty.",
  reflect:
    "Give a short end-of-week reflection a teacher can use to find out which math students can now do independently. Use a problem they have already practiced.",
};
const system = `You help a math teacher plan a classroom activity. You know no facts about the class. Do not claim to know what a student did or why. In "try" give the teacher an exact prompt or action. In "listen" give the teacher a concrete response to listen for and what it reveals. Each field should be one or two short sentences. Use plain text, readable math symbols, no Markdown, no LaTeX and no heading. Never ask for a name or a record.`;

/** Construct the prompt entirely from AMP's own words. Even the skill title
 * comes from the published catalog, never from a request or a class record. */
export function classPrompt(input: ClassQuestion) {
  const task = tasks[input.task];
  if (!("skill" in input)) return task;
  const skill = skills.find((s) => s.id === input.skill);
  if (!skill) throw new SchoolError(400, "invalid_school_request");
  return [task, skill.title, skill.description].join("\n");
}

export type ClassInsights = ReturnType<typeof classInsights>;
export function classInsights({
  pool,
  client,
  config,
}: {
  pool: Pool;
  client: AiClient;
  config: Pick<AiConfiguration, "audience" | "dailyBudgetMicros" | "models">;
}) {
  const { available, internal } = aiAudience(pool, config);
  async function ask(
    account: string,
    input: ClassQuestion,
    /** The demo school has its own part of the day's budget. */
    demo = false,
  ): Promise<ClassAnswer> {
    const content = classPrompt(input);
    const owner = {
      surface: demo ? "demo" : "class",
      owner: account,
    } as const;
    const taken = await takeCall(pool, {
      ...owner,
      daily: (await internal(account)) ? null : FAMILY_QUESTIONS_A_DAY,
      dailyBudgetMicros: config.dailyBudgetMicros,
    });
    if (!taken.ok) return { status: taken.reason };
    const result = await client.ask({
      model: config.models.insights,
      system,
      messages: [{ role: "user", content }],
      schema: teachingIdea,
      maxTokens: 4000,
      timeoutMs: 30_000,
    });
    await settleCall(pool, {
      ...owner,
      day: taken.day,
      costMicros: result.costMicros,
      shown: result.ok,
    });
    if (!result.ok) {
      console.error(
        JSON.stringify({
          classInsight: result.reason,
          ms: result.ms,
          micros: result.costMicros,
        }),
      );
      return { status: "unavailable" };
    }
    return { status: "answered", idea: result.value };
  }
  return { available, ask };
}
