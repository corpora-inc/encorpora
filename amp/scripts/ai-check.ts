/** The model check: the same made-up cases through two or more models, side
 * by side, with the checks AMP runs on every reply (docs/ai-help.md).
 *
 *   npx tsx scripts/ai-check.ts --dry
 *     Prints one request of each kind and its size. Calls nothing.
 *   npx tsx scripts/ai-check.ts [--models claude-haiku-5-5,claude-sonnet-5-5] [--only explain|insights] [--max-usd 2]
 *     Needs AMP_AI_BEDROCK_API_KEY and AMP_AI_BEDROCK_REGION. Writes
 *     artifacts/ai-check/report.md and stops at the dollar limit.
 */
import { mkdir, writeFile } from "node:fs/promises";
import {
  bedrockClient,
  type AiClient,
  type AiMessage,
  type AiResult,
} from "../src/ai/client";
import { aiConfiguration } from "../src/ai/config";
import { explainProblem, followUps } from "../src/ai/explain/check";
import { explainSystem } from "../src/ai/explain/prompt";
import {
  explainMessages,
  explainQuestions,
  explainReplySchema,
  type ExplainTurn,
} from "../src/ai/explain/request";
import {
  fillIn,
  insightMessages,
  insightProblem,
  insightReplySchema,
  type InsightTurn,
} from "../src/ai/insights/answer";
import { insightsSystem } from "../src/ai/insights/prompt";
import { aiModels, type AiModel } from "../src/ai/models";
import { explainCases, insightCases } from "../tests/fixtures/ai-cases";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? undefined : args[i + 1];
};
const models = (flag("models") ?? "claude-haiku-5-5,claude-sonnet-5-5").split(
  ",",
) as AiModel[];
for (const model of models)
  if (!(model in aiModels)) throw new Error(`Unknown model ${model}`);
const only = flag("only");
if (only && only !== "explain" && only !== "insights")
  throw new Error("--only takes explain or insights");
const maxMicros = Number(flag("max-usd") ?? 2) * 1_000_000;
if (!(maxMicros > 0)) throw new Error("--max-usd must be positive");

const size = (system: string, messages: AiMessage[]) =>
  system.length + messages.reduce((n, m) => n + m.content.length, 0);
if (args.includes("--dry")) {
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
    ["insights", insightsSystem, insight],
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
  ms: number[];
  failed: string[];
};
const tallies = new Map<string, Tally>();
let spent = 0;
function count(
  model: string,
  id: string,
  result: AiResult<unknown>,
  problem: string | null,
) {
  const tally: Tally = tallies.get(model) ?? {
    calls: 0,
    shown: 0,
    micros: 0,
    ms: [],
    failed: [],
  };
  tallies.set(model, tally);
  tally.calls++;
  tally.micros += result.costMicros;
  tally.ms.push(result.ms);
  spent += result.costMicros;
  const why = result.ok
    ? problem
    : `${result.reason}${result.detail ? ` (${result.detail})` : ""}`;
  if (why) tally.failed.push(`${id}: ${why}`);
  else tally.shown++;
  return why ? `**Not shown: ${why}**` : "Passes every check.";
}
const within = () => {
  if (spent < maxMicros) return true;
  console.error(`Stopped at the dollar limit (${(spent / 1e6).toFixed(2)}).`);
  return false;
};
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
        const result: AiResult<ExplainTurn["reply"]> = await client.ask({
          model,
          system: explainSystem,
          messages: explainMessages(c.answered, turns, question),
          schema: explainReplySchema,
          maxTokens: 2000,
          timeoutMs: 30_000,
        });
        const verdict = count(
          model,
          c.id,
          result,
          result.ok ? explainProblem(c.answered, result.value) : null,
        );
        out.push(
          `\n### ${model}: ${question}\n\n${result.ok ? result.value.text : ""}\n\n${verdict} ${result.ms} ms`,
        );
        if (!result.ok) break;
        const next = followUps(result.value, [
          ...turns.map((t) => t.question),
          question,
        ]);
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
        const result = await client.ask({
          model,
          system: insightsSystem,
          messages: insightMessages(c.sheet, turns, question),
          schema: insightReplySchema,
          maxTokens: 4000,
          timeoutMs: 45_000,
        });
        const verdict = count(
          model,
          c.id,
          result,
          result.ok ? insightProblem(c.sheet, result.value) : null,
        );
        out.push(`\n### ${model}: ${question}\n`);
        if (result.ok)
          out.push(
            `From records: ${fillIn(c.sheet, result.value.records)}\n`,
            `AI suggestion: ${result.value.suggestion ? fillIn(c.sheet, result.value.suggestion) : "none"}\n`,
            `Actions: ${result.value.actions.join(", ") || "none"}. Next: ${result.value.next.map((q) => fillIn(c.sheet, q)).join(" / ")}\n`,
          );
        out.push(`${verdict} ${result.ms} ms`);
        if (!result.ok) break;
        turns.push({ question, reply: result.value });
      }
    }
  }

const summary = [...tallies].map(([model, t]) => {
  const ms = [...t.ms].sort((a, b) => a - b);
  return `- ${model}: ${t.shown} of ${t.calls} shown, $${(t.micros / 1e6).toFixed(4)} in all, median ${ms[Math.floor(ms.length / 2)]} ms, slowest ${ms.at(-1)} ms${t.failed.map((f) => `\n  - ${f}`).join("")}`;
});
const directory = new URL("../artifacts/ai-check/", import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(
  new URL("report.md", directory),
  `# Model check\n\n${summary.join("\n")}\n${out.join("\n")}\n`,
);
console.log(
  `${summary.join("\n")}\n\n${new URL("report.md", directory).pathname}`,
);
