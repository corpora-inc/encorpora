import { chainFamily, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { shuffle } from "./distribution-practice";
import { sceneFigure } from "./geometry-teaching-figures";
import type { Point } from "./scene/spec";
import {
  ang,
  assemble,
  type Case,
  figure,
  given,
  letterSets,
  math,
  overline,
  ratio,
  REASONS,
  tri,
} from "./similarity-proof-practice";
import { proofWork, workModeAxis, workSurface } from "./structured-work-kit";
import { defineAxis, type Random } from "./variation/axes";

export const similarityTheoremProofTemplates: readonly TemplateMetadata[] = [
  {
    id: "similarity-theorem-proof",
    version: 1,
    title: "Prove a theorem with similar triangles",
    skillId: "similarity-theorems",
    gradeBand: "9–12",
    difficultyOffset: 0.6,
    requiredResponseCapability: "structured-work-v1",
    requiredFigureCapability: "scenes-v1",
    description:
      "Use similar triangles to prove proportional side segments, the converse parallel-line result, or the Pythagorean theorem. Build a proof, fill its reasons, or order its lines.",
  },
];

type Config = "side-splitter" | "converse" | "pythagorean";
type TheoremCase = Case & {
  reasonsByKey: Record<string, string>;
  placement: string;
};

function theoremCase(r: Random, config: Config): TheoremCase {
  // Shuffle names as well as the banks: no fixed letter identifies a role.
  const names = shuffle(r, [...pick(r, letterSets)]);
  const [A, B, C, D, E] = names as [string, string, string, string, string];
  const L = { A, B, C, D, E };
  const reasonsByKey: Record<string, string> = {
    ...REASONS,
    parallelConverse:
      "If corresponding angles are congruent, then the lines are parallel",
    midsegment: "Midsegment theorem",
    pythagorean: "Pythagorean theorem",
    sasIncluded:
      "SAS similarity: two pairs of sides are proportional and the included angles are congruent",
    similarAngles: "Corresponding angles of similar triangles are congruent",
    segmentSubstitution: `Segment addition: $${A}${B}=${A}${D}+${D}${B}$ and $${A}${C}=${A}${E}+${E}${C}$`,
    splitSubtract:
      "Split each fraction, subtract 1 from each side, and take reciprocals",
    reverseAlgebra:
      "Take reciprocals, add 1 to each side, and use segment addition",
    aaA: `AA: both triangles have a right angle, and they share $${ang(B, A, C)}$`,
    aaB: `AA: both triangles have a right angle, and they share $${ang(A, B, C)}$`,
    // One reason for both legs: the learner finds the proportion each
    // similarity gives instead of matching the letters of a written one.
    legRatio:
      "Corresponding sides of similar triangles are proportional; cross-multiply",
    addFactor: `Add the two equations and factor out $${A}${B}$`,
    segmentSum: `Segment addition: $${A}${D}+${B}${D}=${A}${B}$`,
  };
  const turn = r(0, 3);
  const reflect = r(0, 1) ? -1 : 1;
  const transform = (at: Record<string, Point>): Record<string, Point> =>
    Object.fromEntries(
      Object.entries(at).map(([key, p]) => {
        let [x, y] = [p[0] * reflect, p[1]];
        for (let i = 0; i < turn; i++) [x, y] = [-y, x];
        return [key, [x, y] as Point];
      }),
    );

  if (config === "pythagorean") {
    const x = pick(r, [1.2, 4.8]);
    const at = transform({ A: [0, 0], B: [6, 0], C: [x, 2.4], D: [x, 0] });
    const first = math(`${tri(A, C, D)}\\sim${tri(A, B, C)}`);
    const second = math(`${tri(C, B, D)}\\sim${tri(A, B, C)}`);
    const squareA = `${A}${C}^2`;
    const squareB = `${B}${C}^2`;
    const goal = math(`${squareA}+${squareB}=${A}${B}^2`);
    return {
      config,
      reasonsByKey,
      placement: `$${D}$ lies between $${A}$ and $${B}$ on $${overline(A, B)}$.`,
      given: [
        math(`${ang(A, C, B)}=90^\\circ`),
        math(`${overline(C, D)}\\perp${overline(A, B)}`),
      ],
      goalTex: goal,
      goal: "goal",
      statements: [
        { key: "simA", tex: first, claim: { aaA: [[]] } },
        { key: "simB", tex: second, claim: { aaB: [[]] } },
        {
          key: "legA",
          tex: math(`${squareA}=${A}${B}\\cdot ${A}${D}`),
          claim: { legRatio: [["simA"]] },
        },
        {
          key: "legB",
          tex: math(`${squareB}=${A}${B}\\cdot ${B}${D}`),
          claim: { legRatio: [["simB"]] },
        },
        {
          key: "sum",
          tex: math(`${squareA}+${squareB}=${A}${B}(${A}${D}+${B}${D})`),
          claim: { addFactor: [["legA", "legB"]] },
        },
        { key: "goal", tex: goal, claim: { segmentSum: [["sum"]] } },
        {
          key: "altitudeForLeg",
          tex: math(`${squareA}=${A}${D}\\cdot ${D}${B}`),
          claim: {},
        },
        {
          key: "congruent",
          tex: math(`${tri(A, C, D)}\\cong${tri(C, B, D)}`),
          claim: {},
        },
        {
          key: "unsquared",
          tex: math(`${A}${C}+${B}${C}=${A}${B}`),
          claim: {},
        },
      ],
      reasons: [
        "aaA",
        "aaB",
        "legRatio",
        "addFactor",
        "segmentSum",
        "pythagorean",
        "sas",
        "isosceles",
        "corresponding",
      ],
      path: [
        ["simA", "aaA"],
        ["simB", "aaB"],
        ["legA", "legRatio"],
        ["legB", "legRatio"],
        ["sum", "addFactor"],
        ["goal", "segmentSum"],
      ],
      scene: figure(
        `Right triangle ${A}${B}${C} with altitude ${C}${D} to hypotenuse ${A}${B}`,
        at,
        L,
        {
          segments: [
            ["A", "B"],
            ["B", "C"],
            ["A", "C"],
            ["C", "D"],
          ],
          right: [
            ["A", "C", "B"],
            ["A", "D", "C"],
          ],
        },
      ),
      hint: `From the $90^\\circ$ corner at $${C}$, altitude $${overline(C, D)}$ cuts $${tri(A, B, C)}$ into two smaller right triangles. Each shares an acute angle with $${tri(A, B, C)}$.`,
      why: [
        "Each small triangle is similar to the large one. Each leg squared equals the hypotenuse times the piece next to that leg. The two pieces add up to the hypotenuse.",
        `From $${tri(A, C, D)}\\sim${tri(A, B, C)}$, $${ratio(`${A}${C}`, `${A}${B}`, `${A}${D}`, `${A}${C}`)}$. From $${tri(C, B, D)}\\sim${tri(A, B, C)}$, $${ratio(`${B}${C}`, `${A}${B}`, `${B}${D}`, `${B}${C}`)}$.`,
      ],
    };
  }

  // Avoid midpoints: the half-base distractor must be false in the figure,
  // and the segment must not look like a midsegment (3 : 7, not 2 : 3).
  const t = pick(r, [0.3, 0.7]);
  const at = transform({
    A: [2.2, 4.5],
    B: [0, 0],
    C: [6, 0],
    D: [2.2 * (1 - t), 4.5 * (1 - t)],
    E: [2.2 + 3.8 * t, 4.5 * (1 - t)],
  });
  const parallel = math(`${overline(D, E)}\\parallel${overline(B, C)}`);
  const parts = math(ratio(`${A}${D}`, `${D}${B}`, `${A}${E}`, `${E}${C}`));
  const whole = math(ratio(`${A}${B}`, `${A}${D}`, `${A}${C}`, `${A}${E}`));
  const sim = math(`${tri(A, D, E)}\\sim${tri(A, B, C)}`);
  const corresponding = `${ang(A, D, E)}\\cong${ang(A, B, C)}`;
  const common = {
    config,
    reasonsByKey,
    placement: `$${D}$ lies between $${A}$ and $${B}$ on $${overline(A, B)}$, and $${E}$ lies between $${A}$ and $${C}$ on $${overline(A, C)}$.`,
    scene: figure(
      `Triangle ${A}${B}${C} with interior segment ${D}${E}`,
      at,
      L,
      {
        segments: [
          ["A", "B"],
          ["B", "C"],
          ["A", "C"],
          ["D", "E"],
        ],
        ...(config === "side-splitter"
          ? {
              parallel: [
                ["D", "E", 1],
                ["B", "C", 1],
              ] as [string, string, number][],
            }
          : {}),
      },
    ),
    goal: "goal",
  };
  if (config === "converse")
    return {
      ...common,
      given: [parts],
      goalTex: parallel,
      statements: [
        given("g", parts),
        { key: "whole", tex: whole, claim: { reverseAlgebra: [["g"]] } },
        {
          key: "shared",
          tex: math(`${ang(D, A, E)}\\cong${ang(B, A, C)}`),
          claim: { reflexive: [[]] },
        },
        { key: "sim", tex: sim, claim: { sasIncluded: [["whole", "shared"]] } },
        {
          key: "angles",
          tex: math(corresponding),
          claim: { similarAngles: [["sim"]] },
        },
        {
          key: "goal",
          tex: parallel,
          claim: { parallelConverse: [["angles"]] },
        },
        {
          key: "congruent",
          tex: math(`${tri(A, D, E)}\\cong${tri(A, B, C)}`),
          claim: {},
        },
        {
          key: "partWhole",
          tex: math(ratio(`${A}${D}`, `${A}${B}`, `${A}${E}`, `${E}${C}`)),
          claim: {},
        },
        {
          key: "midsegment",
          tex: math(`${D}${E}=\\frac{1}{2}${B}${C}`),
          claim: {},
        },
      ],
      reasons: [
        "given",
        "reverseAlgebra",
        "reflexive",
        "sasIncluded",
        "similarAngles",
        "parallelConverse",
        "aa",
        "corresponding",
        "midsegment",
      ],
      path: [
        ["g", "given"],
        ["whole", "reverseAlgebra"],
        ["shared", "reflexive"],
        ["sim", "sasIncluded"],
        ["angles", "similarAngles"],
        ["goal", "parallelConverse"],
      ],
      hint: `Parallel lines are what you must prove. Which triangles have proportional sides around their shared angle at $${A}$? Start with $${ratio(`${A}${D}`, `${D}${B}`, `${A}${E}`, `${E}${C}`)}$.`,
      why: [
        "Convert the given proportion into proportional whole sides. SAS similarity gives equal corresponding angles. Equal corresponding angles force the lines to be parallel.",
      ],
    };
  return {
    ...common,
    given: [parallel],
    goalTex: parts,
    statements: [
      given("g", parallel),
      {
        key: "angles",
        tex: math(
          `${corresponding}\\text{ and }${ang(A, E, D)}\\cong${ang(A, C, B)}`,
        ),
        claim: { corresponding: [["g"]] },
      },
      { key: "sim", tex: sim, claim: { aa: [["angles"]] } },
      { key: "whole", tex: whole, claim: { ratio: [["sim"]] } },
      {
        key: "split",
        tex: math(
          ratio(
            `${A}${D}+${D}${B}`,
            `${A}${D}`,
            `${A}${E}+${E}${C}`,
            `${A}${E}`,
          ),
        ),
        claim: { segmentSubstitution: [["whole"]] },
      },
      { key: "goal", tex: parts, claim: { splitSubtract: [["split"]] } },
      {
        key: "wrongOrder",
        tex: math(`${tri(A, D, E)}\\sim${tri(A, C, B)}`),
        claim: {},
      },
      {
        key: "partWhole",
        tex: math(ratio(`${A}${D}`, `${D}${B}`, `${A}${E}`, `${A}${C}`)),
        claim: {},
      },
      { key: "equalSides", tex: math(`${D}${E}=${B}${C}`), claim: {} },
    ],
    reasons: [
      "given",
      "corresponding",
      "aa",
      "ratio",
      "segmentSubstitution",
      "splitSubtract",
      "altInt",
      "sas",
      "parallelConverse",
    ],
    path: [
      ["g", "given"],
      ["angles", "corresponding"],
      ["sim", "aa"],
      ["whole", "ratio"],
      ["split", "segmentSubstitution"],
      ["goal", "splitSubtract"],
    ],
    hint: `$${overline(D, E)}\\parallel${overline(B, C)}$, so $${overline(A, B)}$ and $${overline(A, C)}$ cross both parallel lines. Which two triangles share $${ang(B, A, C)}$, and what do their sides give you?`,
    why: [
      "Parallel lines give two pairs of equal angles, so the small triangle is a scaled copy of the large one. Write each whole side as part plus part. Then subtract 1 from both fractions and take reciprocals.",
    ],
  };
}

const family = chainFamily({
  template: similarityTheoremProofTemplates[0]!,
  axes: {
    config: defineAxis("config", [
      "side-splitter",
      "converse",
      "pythagorean",
    ] as const),
    mode: workModeAxis,
  },
  model: (r, axes) => theoremCase(r, axes.config),
  render: (c, axes, r) => {
    const model = assemble(
      r,
      { ...c, reasons: shuffle(r, c.reasons) },
      c.reasonsByKey,
    );
    const built = proofWork(
      model,
      axes.mode,
      r,
      axes.mode === "order" ? "Order the proof" : "Your proof",
    );
    const task =
      axes.mode === "build"
        ? "Build the proof: choose a statement and a reason for each line."
        : axes.mode === "fill"
          ? "The statements of a proof are shown. Choose the reason for each blank line."
          : "The lines of a proof are shown out of order. Put them in order.";
    return workSurface(built, {
      prompt: `Use the figure. ${c.placement} Given: ${c.given.join(" and ")}. Prove: ${c.goalTex}. ${task}`,
      figure: sceneFigure(c.scene),
      hint: c.hint,
      explanation: [
        ...c.why,
        "A complete proof:",
        ...c.path.map(
          ([s, reason], i) =>
            `${i + 1}. ${c.statements.find((x) => x.key === s)!.tex} — ${c.reasonsByKey[reason]}.`,
        ),
      ],
    });
  },
  variant: (c) => c.config,
});

export const similarityTheoremProofCases = family.generate;
export const similarityTheoremProofGenerate = dispatch(
  similarityTheoremProofTemplates,
  {
    "similarity-theorem-proof": (seed) => family.generate(seed).problem,
  },
);
