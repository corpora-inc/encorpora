import type { SemanticFigure, TemplateMetadata } from "../contracts";
import {
  cardSurface,
  need,
  notPrinted,
  type Card,
} from "../curriculum-gap-kit";
import { shuffle } from "../distribution-practice";
import { table } from "../scene/author";
import type { Point, Scene } from "../scene/spec";
import type { Random } from "../variation/axes";
import type { ClauseSurface } from "../clause-kit";

/** Tasks a released test asks and the type's first generator did not. Each
 * entry adds tasks to an existing type; the type keeps its id, its skill and,
 * below `since`, every problem it drew before. */
export interface TestGapEntry {
  /** The first template version that draws these tasks. Fixed once shipped. */
  since: number;
  tasks: readonly string[];
  capabilities: readonly NonNullable<
    TemplateMetadata["requiredResponseCapability"]
  >[];
  /** Some tasks of a type that was answered by choosing are typed. */
  numeric?: true;
  build: (r: Random, task: string) => ClauseSurface;
}

export { need, notPrinted };

/** Redraw a model until it holds: `need` throws, and the next draw is taken. */
export function drawn<T>(r: Random, build: (r: Random) => T): T {
  for (let i = 0; i < 2000; i++)
    try {
      return build(r);
    } catch (error) {
      if (!(error instanceof Error && error.message.startsWith("Need")))
        throw error;
    }
  throw new Error("Need another model");
}

export const picture = (scene: Scene): SemanticFigure => ({
  kind: "scene",
  scene,
});

export interface Wrong {
  label: string;
  feedback: string;
}

/** The parts of a choice: numbers with their sign, letters and words. */
export const labelParts = (label: string): string[] =>
  label
    .replace(/([+-]) (?=[\d\\a-z(])/g, "$1")
    .match(
      /[+-]?\d+(?:\.\d+)?|[+-]?\\?[A-Za-z]+(?:\^\{?-?\w+\}?)?|\\?[<>=]/g,
    ) ?? [];
/** How much of a choice also appears in the other choices, per part. */
export function agreement(labels: readonly string[]): number[] {
  const parts = labels.map(labelParts);
  return parts.map((own, i) => {
    const shared = own.reduce(
      (n, part) =>
        n + parts.filter((other, j) => j !== i && other.includes(part)).length,
      0,
    );
    return own.length ? shared / own.length : 0;
  });
}
const rankOf = (values: number[]) =>
  values.slice(1).filter((v) => v > values[0]!).length +
  values.slice(1).filter((v) => v === values[0]!).length / 2;

/** Pick three wrong choices so the right one is not known by its looks: how
 * much it shares with the others, and how long it is, fall anywhere from
 * first to last. */
export function fairWrongs(r: Random, correct: string, wrongs: Wrong[]) {
  const seen = new Set([correct]);
  const pool = wrongs.filter((w) => {
    if (seen.has(w.label)) return false;
    seen.add(w.label);
    return true;
  });
  need(pool.length >= 3);
  const triples: Wrong[][] = [];
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++)
      for (let k = j + 1; k < pool.length; k++)
        triples.push([pool[i]!, pool[j]!, pool[k]!]);
  const share = r(0, 3);
  const size = r(0, 3);
  const scored = shuffle(r, triples).map((triple) => {
    const labels = [correct, ...triple.map((w) => w.label)];
    return {
      triple,
      off:
        3 * Math.abs(rankOf(agreement(labels)) - share) +
        2 * Math.abs(rankOf(labels.map((l) => l.length)) - size),
    };
  });
  return scored.reduce((best, s) => (s.off < best.off ? s : best)).triple;
}

export interface ChoiceSpec {
  prompt: string;
  correct: string;
  wrong: Wrong[];
  hint: string;
  explanation: string[];
  figure?: SemanticFigure;
  /** Show these wrong choices as given: the set is already even. */
  keep?: true;
  /** Choices with a natural order (numbers) are listed in it. */
  order?: (a: string, b: string) => number;
}
export function choiceTask(r: Random, s: ChoiceSpec): ClauseSurface {
  const wrong = s.keep ? s.wrong : fairWrongs(r, s.correct, s.wrong);
  need(new Set([s.correct, ...wrong.map((w) => w.label)]).size === 4);
  const labels = shuffle(r, [s.correct, ...wrong.map((w) => w.label)]);
  if (s.order) labels.sort(s.order);
  const id = (label: string) => `option-${"abcd"[labels.indexOf(label)]}`;
  return {
    prompt: s.prompt,
    response: {
      kind: "choice",
      label: "Choose one answer",
      options: labels.map((label) => ({ id: id(label), label })),
    },
    answer: id(s.correct),
    hint: s.hint,
    explanation: s.explanation,
    choiceFeedback: Object.fromEntries(
      wrong.map((w) => [id(w.label), w.feedback]),
    ),
    ...(s.figure ? { figure: s.figure } : {}),
  };
}

export function numberTask(s: {
  prompt: string;
  answer: number | string;
  label: string;
  hint: string;
  explanation: string[];
  figure?: SemanticFigure;
}): ClauseSurface {
  notPrinted(Number(s.answer), s.prompt, s.hint);
  return {
    prompt: s.prompt,
    response: { kind: "number", label: s.label },
    answer: String(s.answer),
    hint: s.hint,
    explanation: s.explanation,
    ...(s.figure ? { figure: s.figure } : {}),
  };
}

/** Four small tables of x and y; one is right. */
export function tableTask(
  r: Random,
  s: {
    prompt: string;
    correct: Point[];
    wrong: { rows: Point[]; feedback: string }[];
    hint: string;
    explanation: (name: string) => string[];
  },
): ClauseSurface {
  const card = (rows: Point[], feedback?: string): Card => ({
    description: `x and y pairs: ${rows.map(([x, y]) => `(${x}, ${y})`).join(", ")}`,
    scene: table({
      corner: "x",
      columns: ["y"],
      rows: rows.map(([x, y]) => ({ label: `${x}`, cells: [y] })),
      math: true,
    }).scene({ width: 180 }),
    ...(feedback ? { feedback } : {}),
  });
  return cardSurface(r, {
    prompt: s.prompt,
    label: "Choose the table",
    noun: "Table",
    correct: card(s.correct),
    wrong: s.wrong.map((w) => card(w.rows, w.feedback)),
    hint: s.hint,
    explanation: s.explanation,
  });
}
