import type { Random } from "./variation/axes";
import { ledger } from "./discrete-visual";

export interface FinanceTask {
  id: string;
  skill: string;
  title: string;
  goal: string;
  reason: string;
  opening: string;
  bridge: string;
  method: string[];
  rule: string;
  pitfalls: [string, string];
  coach: string;
  video: string;
  targets: [string, string];
  difficulty?: number;
  make(r: Random, alternate: boolean): ReturnType<typeof worked>;
}

// The same ledger plays after a practice response and in the lesson. Only
// the prompt and the answer unit go to the learner before the first attempt.
export function worked(
  prompt: string,
  target: [question: string, answer: number, unit: string],
  hint: string,
  explanation: string[],
  title: string,
  [corner, ...columns]: [string, ...string[]],
  rows: [string, ...(number | string)[]][],
  captions: string[],
) {
  const [question, answer, label] = target;
  return {
    prompt: prompt + " " + question,
    answer,
    label,
    hint,
    explanation,
    walkthrough: ledger(title, corner, columns, rows, captions),
  };
}
