import type { AiModel } from "./models";

/** Who sees AI help: accounts classified `internal`, or everyone. */
export type AiAudience = "internal" | "all";
export type AiConfiguration = {
  region: string;
  apiKey: string;
  audience: AiAudience;
  dailyBudgetMicros: number;
  models: { explain: AiModel; insights: AiModel };
};

const DEFAULT_DAILY_BUDGET_USD = 50;

/** Null when no key is set: AI help is off and no screen offers it. Half a
 * configuration stops the server, so a typo is never a silent "off". */
export function aiConfiguration(
  env: Record<string, string | undefined> = process.env,
): AiConfiguration | null {
  const apiKey = env.AMP_AI_BEDROCK_API_KEY?.trim();
  const region = env.AMP_AI_BEDROCK_REGION?.trim();
  if (!apiKey && !region) return null;
  if (!apiKey || !region)
    throw new Error(
      "AMP_AI_BEDROCK_API_KEY and AMP_AI_BEDROCK_REGION must be set together",
    );
  if (!/^[a-z]{2}-[a-z]+-\d$/.test(region))
    throw new Error("AMP_AI_BEDROCK_REGION must be an AWS region");
  const audience = env.AMP_AI_AUDIENCE?.trim() || "internal";
  if (audience !== "internal" && audience !== "all")
    throw new Error("AMP_AI_AUDIENCE must be internal or all");
  const budget = Number(
    env.AMP_AI_DAILY_BUDGET_USD?.trim() || DEFAULT_DAILY_BUDGET_USD,
  );
  if (!Number.isFinite(budget) || budget <= 0)
    throw new Error("AMP_AI_DAILY_BUDGET_USD must be a positive number");
  return {
    region,
    apiKey,
    audience,
    dailyBudgetMicros: Math.round(budget * 1_000_000),
    // Sonnet 4.6 until Sonnet 5.5 is open to us on Bedrock. In the
    // model check 3 of its 25 Explain replies gave a false reason for the
    // mistake, so AMP_AI_AUDIENCE stays `internal` with it.
    models: { explain: "claude-sonnet-4-6", insights: "claude-sonnet-4-6" },
  };
}
