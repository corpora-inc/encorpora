/** The models AI help may use, and what a call costs. A model that is not
 * here cannot be called. Fable and Mythos stay out: they require 30-day
 * retention, so they cannot run with retention off. */
export const aiModels = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, read: 0.01, write: 0.125 },
  "claude-sonnet-4-6": { input: 3, output: 15, read: 0.3, write: 3.75 },
  "claude-sonnet-5-5": { input: 2, output: 10, read: 0.1, write: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, read: 0.2, write: 5 },
} as const;
export type AiModel = keyof typeof aiModels;

/** Bedrock's regional endpoints may add 10% to list price. Counting it keeps
 * the daily cap a true ceiling. */
const REGIONAL = 1.1;

export type AiUsage = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};
export const noUsage: AiUsage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
};

/** Prices are dollars per million tokens, so tokens × price is already in
 * millionths of a dollar. Rounded up. */
export function costMicros(model: AiModel, usage: AiUsage): number {
  const price = aiModels[model];
  const micros =
    REGIONAL *
    (usage.input * price.input +
      usage.output * price.output +
      usage.cacheRead * price.read +
      usage.cacheWrite * price.write);
  // Drop floating-point noise first, or 220.00000000000003 becomes 221.
  return Math.ceil(Number(micros.toFixed(6)));
}
