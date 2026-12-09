import type { PointPlotResponse } from "./point-plot";
import { shuffle, type Random } from "./distribution-practice";
import { lineTable, scene } from "./scene/author";
import type { Scene } from "./scene/spec";

/** Two equivalent-ratio recipes, plotted or compared at one water amount. */
export type RatioTask = "plot-table-pairs" | "compare-two-tables";
export type RatioRow = readonly [number, number];
export type RatioModel = {
  task: RatioTask;
  recipeA: readonly [RatioRow, RatioRow];
  recipeB: readonly [RatioRow, RatioRow];
  water: number;
};

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
const cups = (n: number) => `${n} ${n === 1 ? "cup" : "cups"}`;

export type RatioStatement = {
  label: string;
  correct?: true;
  /** True concentrate amounts the sentence claims, in recipe order A, B. */
  claimed: readonly [number, number];
  winner: "A" | "B";
  /** The sentence's own comparison word. Every sentence's numbers agree
   * with it, so no option can be ruled out by its arithmetic alone. */
  relation: "greater" | "less";
};

export function ratioFacts(model: RatioModel) {
  const [a1, a2] = model.recipeA;
  const [b1, b2] = model.recipeB;
  const rateA = a1[1] / a1[0];
  const rateB = b1[1] / b1[0];
  const concentrateA = rateA * model.water;
  const concentrateB = rateB * model.water;
  return { rateA, rateB, concentrateA, concentrateB };
}

/** Four sentences of one shape. Two name each recipe, and each sentence's
 * numbers agree with its own "greater" or "less". Only the keyed sentence
 * has both the true concentrate amounts and the stronger recipe. */
export function ratioStatements(model: RatioModel): RatioStatement[] {
  const { concentrateA, concentrateB } = ratioFacts(model);
  const [a1] = model.recipeA;
  const [b1] = model.recipeB;
  const water = model.water;
  const stronger: "A" | "B" = concentrateA > concentrateB ? "A" : "B";
  const weaker: "A" | "B" = stronger === "A" ? "B" : "A";
  const amount = (recipe: "A" | "B") =>
    recipe === "A" ? concentrateA : concentrateB;
  const say = (
    recipe: "A" | "B",
    own: number,
    relation: "greater" | "less",
    other: "A" | "B",
    their: number,
  ) =>
    `Recipe ${recipe}, because ${cups(own)} of concentrate per ${cups(water)} of water is ${relation} than Recipe ${other}'s ${their}`;
  const inverse = (recipe: "A" | "B") => {
    const row = recipe === "A" ? a1 : b1;
    return (water * row[0]) / row[1];
  };
  const total = (recipe: "A" | "B") => water + amount(recipe);
  const pair = (r: "A" | "B", own: number, other: number) =>
    (r === "A" ? [own, other] : [other, own]) as [number, number];
  return [
    {
      label: say(stronger, amount(stronger), "greater", weaker, amount(weaker)),
      correct: true,
      claimed: [concentrateA, concentrateB],
      winner: stronger,
      relation: "greater",
    },
    // Right amounts, but less concentrate taken as the stronger flavor.
    {
      label: say(weaker, amount(weaker), "less", stronger, amount(stronger)),
      claimed: [concentrateA, concentrateB],
      winner: weaker,
      relation: "less",
    },
    // Water per concentrate written as concentrate: the weaker recipe wins.
    {
      label: say(weaker, inverse(weaker), "greater", stronger, inverse(stronger)),
      claimed: pair(weaker, inverse(weaker), inverse(stronger)),
      winner: weaker,
      relation: "greater",
    },
    // The whole batch counted as concentrate: right recipe, wrong amounts.
    {
      label: say(stronger, total(stronger), "greater", weaker, total(weaker)),
      claimed: pair(stronger, total(stronger), total(weaker)),
      winner: stronger,
      relation: "greater",
    },
  ];
}

function scales(water: number, concentrate: number) {
  const out: number[] = [];
  for (let factor = 1; factor <= 4; factor++) {
    const w = factor * water;
    const c = factor * concentrate;
    if (w >= 1 && w <= 12 && c >= 1 && c <= 12) out.push(factor);
  }
  return out;
}

export function drawRatios(r: Random): Omit<RatioModel, "task"> {
  for (let attempt = 0; attempt < 80; attempt++) {
    const aw = r(1, 5);
    const ac = r(1, 5);
    const bw = r(1, 5);
    const bc = r(1, 5);
    if (aw * bc === bw * ac) continue;
    const aFactors = scales(aw, ac);
    const bFactors = scales(bw, bc);
    if (aFactors.length < 2 || bFactors.length < 2) continue;
    const aPick = aFactors[r(0, aFactors.length - 1)]!;
    const aOther = aFactors.filter((factor) => factor !== aPick);
    const bPick = bFactors[r(0, bFactors.length - 1)]!;
    const bOther = bFactors.filter((factor) => factor !== bPick);
    const af = [aPick, aOther[r(0, aOther.length - 1)]!].sort((x, y) => x - y);
    const bf = [bPick, bOther[r(0, bOther.length - 1)]!].sort((x, y) => x - y);
    const recipeA: [RatioRow, RatioRow] = [
      [af[0]! * aw, af[0]! * ac],
      [af[1]! * aw, af[1]! * ac],
    ];
    const recipeB: [RatioRow, RatioRow] = [
      [bf[0]! * bw, bf[0]! * bc],
      [bf[1]! * bw, bf[1]! * bc],
    ];
    const points = [...recipeA, ...recipeB];
    if (new Set(points.map((p) => `${p[0]},${p[1]}`)).size !== 4) continue;
    const water = lcm(aw, bw);
    if (water > 24) continue;
    const concentrateA = (ac * water) / aw;
    const concentrateB = (bc * water) / bw;
    if (
      !Number.isInteger(concentrateA) ||
      !Number.isInteger(concentrateB) ||
      concentrateA > 24 ||
      concentrateB > 24 ||
      concentrateA < 1 ||
      concentrateB < 1
    )
      continue;
    const inverseA = (water * aw) / ac;
    const inverseB = (water * bw) / bc;
    if (!Number.isInteger(inverseA) || !Number.isInteger(inverseB)) continue;
    const model = { recipeA, recipeB, water };
    const statements = ratioStatements({ ...model, task: "compare-two-tables" });
    if (new Set(statements.map((s) => s.label)).size !== 4) continue;
    const trueOnes = statements.filter(
      (s) =>
        s.claimed[0] === concentrateA &&
        s.claimed[1] === concentrateB &&
        s.winner === (concentrateA > concentrateB ? "A" : "B"),
    );
    if (trueOnes.length !== 1 || !trueOnes[0]!.correct) continue;
    return model;
  }
  throw new Error("No pair of juice recipes in range");
}

const SECOND_TABLE = 168;

function stacked(model: Omit<RatioModel, "task">): Scene {
  const one = (
    name: string,
    rows: readonly [RatioRow, RatioRow],
    letters: [string, string],
    id: string,
    below?: number,
  ) =>
    lineTable(
      [
        [`Recipe ${name}`, "Water (cups)", "Concentrate (cups)"],
        [letters[0], String(rows[0][0]), String(rows[0][1])],
        [letters[1], String(rows[1][0]), String(rows[1][1])],
      ],
      { header: "row", ...(below ? { below } : {}) },
    ).id(id);
  return scene(
    one("A", model.recipeA, ["A", "B"], "recipe-a").element(),
    one("B", model.recipeB, ["C", "D"], "recipe-b", SECOND_TABLE).element(),
  ).build({
    width: 360,
    maxHeight: 480,
    title: "Two juice recipes",
    note: "Each row is one mix of water and the same concentrate.",
  });
}

export type RatioSurface = {
  prompt: string;
  response:
    | PointPlotResponse
    | { kind: "choice"; label: string; options: { id: string; label: string }[] };
  answer: string;
  hint: string;
  explanation: string[];
  figure: { kind: "scene"; scene: Scene };
  choiceFeedback?: Record<string, string>;
  pointGrading?: { mode: "exact" };
  model: RatioModel;
};

export function ratioTablePlot(r: Random, task: string, fixed?: RatioModel): RatioSurface {
  const model: RatioModel =
    fixed ??
    ({
      ...drawRatios(r),
      task: task === "compare-two-tables" ? "compare-two-tables" : "plot-table-pairs",
    } as RatioModel);
  const points: [number, number][] = [
    [...model.recipeA[0]],
    [...model.recipeA[1]],
    [...model.recipeB[0]],
    [...model.recipeB[1]],
  ];
  const { concentrateA, concentrateB } = ratioFacts(model);
  const figure = { kind: "scene" as const, scene: stacked(model) };
  if (model.task === "plot-table-pairs") {
    const response: PointPlotResponse = {
      kind: "point-plot",
      label: "Plot points $A$, $B$, $C$, and $D$",
      grid: {
        xMin: 0,
        xMax: 12,
        yMin: 0,
        yMax: 12,
        step: 1,
        xLabel: "Water (cups)",
        yLabel: "Concentrate (cups)",
      },
      pointCount: 4,
      ordered: true,
      pointLabels: ["A", "B", "C", "D"],
      connect: "none",
    };
    return {
      prompt:
        "The tables show water and juice concentrate in two recipes. Both recipes use the same concentrate. Plot the four rows. Water is on the $x$-axis and concentrate is on the $y$-axis. Points $A$ and $B$ are Recipe A's rows. Points $C$ and $D$ are Recipe B's rows.",
      response,
      answer: JSON.stringify(points),
      pointGrading: { mode: "exact" },
      hint: "Read each row as (water, concentrate). The first number is the $x$-coordinate.",
      explanation: [
        `Recipe A pairs water with concentrate in one ratio. Row A is $(${points[0]![0]}, ${points[0]![1]})$ and row B is $(${points[1]![0]}, ${points[1]![1]})$. Both come from multiplying that ratio by a whole number.`,
        `Recipe B is a different ratio: ${cups(points[2]![0])} of water with ${points[2]![1]}, and ${points[3]![0]} with ${points[3]![1]}. Plot $(${points[2]![0]}, ${points[2]![1]})$ as $C$ and $(${points[3]![0]}, ${points[3]![1]})$ as $D$.`,
        `Point $A$ is $(${points[0]![0]}, ${points[0]![1]})$, $B$ is $(${points[1]![0]}, ${points[1]![1]})$, $C$ is $(${points[2]![0]}, ${points[2]![1]})$, and $D$ is $(${points[3]![0]}, ${points[3]![1]})$.`,
      ],
      figure,
      model,
    };
  }
  const statements = shuffle(r, ratioStatements(model));
  const options = statements.map((statement, index) => ({
    id: `option-${"abcd"[index]}`,
    label: statement.label,
  }));
  const answer = options[statements.findIndex((statement) => statement.correct)]!.id;
  const choiceFeedback = Object.fromEntries(
    options
      .filter((option) => option.id !== answer)
      .map((option) => {
        const statement = statements.find((item) => item.label === option.label)!;
        const feedback =
          statement.claimed[0] === concentrateA &&
          statement.claimed[1] === concentrateB
            ? `The concentrate amounts are right, but less concentrate for the same water makes a weaker flavor, so Recipe ${statement.winner} is not the stronger one.`
            : statement.claimed[0] === model.water + concentrateA
              ? "Those amounts are the whole mixture, water plus concentrate. Concentration compares the concentrate only, at the same water."
              : "Those amounts swap water per concentrate into the concentrate column. Compare concentrate for the same water.";
        return [option.id, feedback];
      }),
  );
  const stronger = concentrateA > concentrateB ? "A" : "B";
  return {
    prompt: `Both recipes use the same concentrate. A juice flavor is stronger when there is more concentrate for the same amount of water. Which recipe has the stronger juice flavor?`,
    response: { kind: "choice", label: "Choose one answer", options },
    answer,
    choiceFeedback,
    hint: "Make the water amounts equal, then compare the concentrate.",
    explanation: [
      `Recipe A's rows share one ratio, and Recipe B's rows share another. At ${cups(model.water)} of water, Recipe A uses ${cups(concentrateA)} of concentrate and Recipe B uses ${cups(concentrateB)}.`,
      `Compare those concentrate amounts. Recipe ${stronger} has more concentrate for the same water, so its flavor is stronger.`,
      `A larger batch is not a stronger flavor: the total of water and concentrate counts the water too. The reciprocal, water per concentrate, is a different rate.`,
    ],
    figure,
    model,
  };
}
