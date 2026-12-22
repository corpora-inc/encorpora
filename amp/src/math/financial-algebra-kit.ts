import { table } from "./scene/author";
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
  document?: boolean;
  make(r: Random, alternate: boolean): ReturnType<typeof worked>;
}

// The public document carries givens only. The solution ledger is kept
// separate so that the answer never appears until the learner responds.
export function document(
  title: string,
  [corner, ...columns]: [string, ...string[]],
  rows: [string, ...number[]][],
) {
  return {
    kind: "scene" as const,
    scene: table({
      corner,
      columns,
      rows: rows.map(([label, ...cells]) => ({ label, cells })),
    }).scene({ title, width: 360, maxHeight: 330 }),
  };
}

export function worked(
  prompt: string,
  target: [question: string, answer: number, unit: string],
  hint: string,
  explanation: string[],
  title: string,
  [corner, ...columns]: [string, ...string[]],
  rows: [string, ...(number | string)[]][],
  captions: string[],
  figure?: ReturnType<typeof document>,
) {
  const [question, answer, label] = target;
  return {
    prompt: prompt + " " + question,
    answer,
    label,
    hint,
    explanation,
    figure,
    walkthrough: ledger(title, corner, columns, rows, captions),
  };
}
