import { act, lessonStep, table } from "./scene/author";
import type { Scene } from "./scene/spec";
import type { Random } from "./variation/axes";

export type Task = {
  id: string;
  title: string;
  skill: string;
  archetype: string;
  offset?: number;
  shown?: boolean;
  goal: string;
  reasoning: string;
  summary: string;
  question: string;
  intuition: string;
  method: string[];
  watch: string;
  contrast: string;
  rule: string;
  coach: string;
  targets: [string, string];
  make: (
    rng: Random,
    second: boolean,
  ) => {
    prompt: string;
    answer: number;
    hint: string;
    explanation: string[];
    given?: Scene;
    walkthrough: Scene;
  };
};

type Row = [number | string, ...(string | number)[]];

// Each column after the givens appears with its own explanation. For assessment
// build a separate table containing only known quantities, never masked answers.
export function grid(
  title: string,
  [corner, ...columns]: [string, ...string[]],
  data: Row[],
  captions?: string[],
): Scene {
  const rows = data.map(([label, ...cells]) => ({
    label: String(label),
    cells,
  }));
  const steps = captions?.map((text, col) =>
    lessonStep(
      text,
      ...rows.map((_, j) =>
        col === 0
          ? act.highlight(`t.cell.${j}.0`)
          : act.appear(`t.cell.${j}.${col}`),
      ),
    ),
  );
  return table({ id: "t", corner, columns, rows }).scene({
    title,
    ...(steps ? { steps } : {}),
    width: 360,
    maxHeight: 360,
  });
}

export const tex = String.raw;
export const signed = (n: number) => (n < 0 ? `-${-n}` : `+${n}`);
