/** The model check: the same made-up cases through two or more models, side
 * by side, to read (docs/ai-help.md). Run in an isolated checkout only.
 *
 *   npx tsx scripts/ai-check.ts --dry
 *     Prints one request of each kind and its size. Calls nothing.
 *   npx tsx scripts/ai-check.ts [--models claude-haiku-5-5,claude-sonnet-5-5] [--only explain|insights] [--max-usd 2]
 *     Needs AMP_AI_BEDROCK_API_KEY and AMP_AI_BEDROCK_REGION. Writes
 *     artifacts/ai-check/report.md and checks spending before each call.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import {
  bedrockClient,
  type AiClient,
  type AiMessage,
  type AiResult,
} from "../src/ai/client";
import { aiConfiguration } from "../src/ai/config";
import {
  EXPLAIN_PROMPT_VERSION,
  explainSystem,
} from "../src/ai/explain/prompt";
import type { ExplainTurn } from "../src/ai/explain/request";
import {
  fillIn,
  insightMessages,
  insightReplySchema,
  type InsightReply,
  type InsightTurn,
} from "../src/ai/insights/answer";
import {
  INSIGHTS_PROMPT_VERSION,
  insightsSystemFor,
} from "../src/ai/insights/prompt";
import type { Sheet } from "../src/ai/insights/sheet";
import { soFar } from "../src/ai/so-far";
import { aiModels, type AiModel } from "../src/ai/models";
import { shapeFaults } from "./answer-shape";

// The math catalog takes substantial memory. Check the environment before
// importing either the catalog or any code that loads it, even for --dry.
if (
  process.env.NODE_ENV === "production" ||
  process.env.AMP_HOSTED_PILOT_READY === "true"
)
  throw new Error("Run the model check in an isolated development checkout.");
const { values } = parseArgs({
  options: {
    dry: { type: "boolean" },
    models: { type: "string", default: "claude-haiku-5-5,claude-sonnet-5-5" },
    only: { type: "string" },
    "max-usd": { type: "string", default: "2" },
  },
});
const models = values.models.split(",") as AiModel[];
for (const model of models)
  if (!Object.hasOwn(aiModels, model))
    throw new Error(`Unknown model ${model}`);
const only = values.only;
if (only !== undefined && only !== "explain" && only !== "insights")
  throw new Error("--only takes explain or insights");
const maxMicros = Number(values["max-usd"]) * 1_000_000;
if (!Number.isFinite(maxMicros) || maxMicros <= 0)
  throw new Error("--max-usd must be finite and positive");

const { explainCases, insightCases } =
  await import("../tests/fixtures/ai-cases");
const { explainMessages, explainQuestions, explainReplySchema } =
  await import("../src/ai/explain/request");

const size = (system: string, messages: AiMessage[]) =>
  system.length + messages.reduce((n, m) => n + m.content.length, 0);
if (values.dry) {
  const explain = explainCases.map((c) =>
    explainMessages(c.answered, [], explainQuestions[c.question]),
  );
  const insight = insightCases.map((c) =>
    insightMessages(c.sheet, [], c.questions[0]!),
  );
  console.log(
    `${explain[0]![0]!.content}\n\n---\n\n${insight[0]![0]!.content}`,
  );
  for (const [name, system, all] of [
    ["explain", explainSystem, explain],
    ["insights", insightsSystemFor("family"), insight],
  ] as const)
    console.log(
      `\n${name}: ${all.length} cases, ${Math.min(...all.map((m) => size(system, m)))}–${Math.max(...all.map((m) => size(system, m)))} characters each`,
    );
  process.exit(0);
}

const config = aiConfiguration();
if (!config)
  throw new Error(
    "Set AMP_AI_BEDROCK_API_KEY and AMP_AI_BEDROCK_REGION, or use --dry",
  );
const client: AiClient = bedrockClient(config);
type Tally = {
  calls: number;
  shown: number;
  micros: number;
  first: number[];
  ms: number[];
  failed: string[];
};
const tallies = new Map<string, Tally>();
let spent = 0;
// Count a complete, renderable word rather than the opening JSON syntax.
function timer(field: "text" | "records") {
  const start = performance.now();
  let first: number | undefined;
  return {
    onText(json: string) {
      if (first === undefined && soFar(json, field)) {
        first = Math.round(performance.now() - start);
      }
    },
    get first() {
      return first;
    },
  };
}
function count(
  surface: "Explain" | "Insights",
  model: string,
  id: string,
  result: AiResult<unknown>,
  first: number | undefined,
) {
  const key = `${surface} · ${model}`;
  const tally: Tally = tallies.get(key) ?? {
    calls: 0,
    shown: 0,
    micros: 0,
    first: [],
    ms: [],
    failed: [],
  };
  tallies.set(key, tally);
  tally.calls++;
  tally.micros += result.costMicros;
  if (result.ok) {
    tally.ms.push(result.ms);
    if (first !== undefined) tally.first.push(first);
  }
  spent += result.costMicros;
  const why = result.ok
    ? null
    : `${result.reason}${result.detail ? ` (${result.detail})` : ""}`;
  if (why) tally.failed.push(`${id}: ${why}`);
  else tally.shown++;
  return why
    ? `**No completed reply: ${why}**`
    : `First words: ${first ?? "n/a"} ms.`;
}
const within = () => {
  if (spent < maxMicros) return true;
  console.error(`Stopped at the dollar limit (${(spent / 1e6).toFixed(2)}).`);
  return false;
};
const reads = (sheet: Sheet, question: string, reply: InsightReply) =>
  shapeFaults(
    question,
    {
      records: fillIn(sheet, reply.records),
      suggestion: reply.suggestion && fillIn(sheet, reply.suggestion),
    },
    sheet.people.map(({ name }) => name),
  );
const out: string[] = [];

if (only !== "insights")
  for (const c of explainCases) {
    const p = c.answered.problem;
    out.push(
      `\n## ${c.id}\n\n${p.public.prompt}\n\nAnswer: ${p.answer}. Given: ${c.answered.response ?? "skipped"}${c.error ? ` (${c.error})` : ""}`,
    );
    for (const model of models) {
      const turns: ExplainTurn[] = [];
      let question: string | undefined = explainQuestions[c.question];
      for (let n = 0; question && n < (c.followUp ? 2 : 1) && within(); n++) {
        const messages = explainMessages(c.answered, turns, question);
        const clock = timer("text");
        const result: AiResult<ExplainTurn["reply"]> = await client.ask({
          model,
          system: explainSystem,
          messages,
          schema: explainReplySchema,
          maxTokens: 2000,
          timeoutMs: 15_000,
          onText: clock.onText,
        });
        const verdict = count("Explain", model, c.id, result, clock.first);
        out.push(
          `\n### ${model}: ${question}\n\n${result.ok ? result.value.text : ""}\n\n${verdict} ${result.ms} ms`,
        );
        if (!result.ok) break;
        const next: string[] = result.value.next;
        out.push(...next.map((q) => `- ${q}`));
        turns.push({ question, reply: result.value });
        question = next[0];
      }
    }
  }
if (only !== "explain")
  for (const c of insightCases) {
    out.push(`\n## ${c.id}`);
    for (const model of models) {
      const turns: InsightTurn[] = [];
      for (const question of c.questions) {
        if (!within()) break;
        const messages = insightMessages(c.sheet, turns, question);
        const clock = timer("records");
        const result = await client.ask({
          model,
          system: insightsSystemFor(c.sheet.scope),
          messages,
          schema: insightReplySchema,
          maxTokens: 4000,
          timeoutMs: 30_000,
          onText: clock.onText,
        });
        const verdict = count("Insights", model, c.id, result, clock.first);
        out.push(`\n### ${model}: ${question}\n`);
        if (result.ok)
          out.push(
            `From records: ${fillIn(c.sheet, result.value.records)}\n`,
            `AI suggestion: ${result.value.suggestion ? fillIn(c.sheet, result.value.suggestion) : "none"}\n`,
            `Reads wrong: ${reads(c.sheet, question, result.value).join("; ") || "nothing found"}\n`,
            `Actions: ${result.value.actions.join(", ") || "none"}. Next: ${result.value.next.map((q) => fillIn(c.sheet, q)).join(" / ")}\n`,
          );
        out.push(`${verdict} ${result.ms} ms`);
        if (!result.ok) break;
        turns.push({ question, reply: result.value });
      }
    }
  }

const median = (values: number[]) => {
  if (!values.length) return "n/a";
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return `${(sorted[mid]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2} ms`;
};
const summary = [...tallies].map(([key, t]) => {
  const perThousand = t.shown
    ? `$${(t.micros / (1_000 * t.shown)).toFixed(2)}`
    : "n/a";
  return `- ${key}: ${t.shown}/${t.calls} completed. $${(t.micros / 1e6).toFixed(4)} total, ${perThousand} per 1,000 completed replies. Median first words ${median(t.first)} (n=${t.first.length}), median completion ${median(t.ms)}.${t.failed.map((f) => `\n  - ${f}`).join("")}`;
});
const directory = new URL("../artifacts/ai-check/", import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(
  new URL("report.md", directory),
  `# Model check\n\n${new Date().toISOString()} · ${EXPLAIN_PROMPT_VERSION} · ${INSIGHTS_PROMPT_VERSION}\n\nCompletion measures delivery. Review the text against each case for mathematical accuracy and unsupported claims. Cost estimates include failed requests.\n\n${summary.join("\n")}\n${out.join("\n")}\n`,
);
console.log(
  `${summary.join("\n")}\n\n${new URL("report.md", directory).pathname}`,
);
