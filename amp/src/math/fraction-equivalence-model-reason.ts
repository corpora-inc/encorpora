import { choice, pick, type ClauseSurface } from "./clause-kit";
import type { Random } from "./variation/axes";
import type { Element, Scene } from "./scene/spec";

export const equivalencePairs = [
  [1, 2, 2],
  [1, 2, 3],
  [1, 2, 4],
  [1, 3, 2],
  [2, 3, 2],
  [1, 4, 2],
  [3, 4, 2],
] as const;
const tex = (n: number, d: number) => `\\frac{${n}}{${d}}`;
type Pair = [number, number];

/** numberLine components have no position offset. Existing scene primitives
 * put two real, equally scaled number lines at different vertical positions. */
function alignedLines(pairs: Pair[]): Scene {
  const elements: Element[] = [];
  pairs.forEach(([n, d], row) => {
    const y = -3 * row;
    elements.push({
      type: "segment",
      id: `line-${row}`,
      from: [0, y],
      to: [8, y],
      stroke: "ink",
      arrow: "both",
    });
    elements.push({
      type: "segment",
      id: `length-${row}`,
      from: [0, y],
      to: [(8 * n) / d, y],
      stroke: "accent",
      width: 3,
    });
    for (let i = 0; i <= d; i++)
      elements.push({
        type: "tick",
        id: `tick-${row}-${i}`,
        at: [(8 * i) / d, y],
        dir: [0, 1],
        length: 12,
        stroke: "ink",
      });
    for (const value of [0, 1])
      elements.push({
        type: "text",
        at: [8 * value, y - 0.6],
        text: String(value),
      });
    elements.push({
      type: "point",
      id: `point-${row}`,
      at: [(8 * n) / d, y],
      color: "accent",
      r: 6,
    });
    elements.push({
      type: "text",
      at: [(8 * n) / d, y + 0.7],
      text: `${n}/${d}`,
      size: "lg",
    });
  });
  return {
    v: 1,
    width: 320,
    maxHeight: 230,
    title: "Two fractions on the same unit length",
    elements,
  };
}

export function fractionModelReason(
  r: Random,
  task: string,
  fixed?: { n: number; d: number; k: number; reverse: boolean },
): ClauseSurface & { walkthrough: Scene } {
  const [n, d, k]: readonly [number, number, number] = fixed
    ? [fixed.n, fixed.d, fixed.k]
    : pick(r, equivalencePairs);
  const reverse = fixed?.reverse ?? r(0, 1) === 1;
  const pairs: Pair[] = reverse
    ? [
        [n * k, d * k],
        [n, d],
      ]
    : [
        [n, d],
        [n * k, d * k],
      ];
  const line = task === "line-equality-reason";
  const names = pairs.map(([a, b]) => `$${tex(a, b)}$`);
  const scene: Scene = line
    ? alignedLines(pairs)
    : {
        v: 1,
        width: 320,
        maxHeight: 190,
        title: "Two fractions of equal wholes",
        elements: [
          {
            type: "fractionBar",
            bars: pairs.map(([shaded, parts]) => ({
              shaded,
              parts,
              label: `${shaded}/${parts}`,
              color: "accent" as const,
            })),
          },
        ],
      };
  const key = line
    ? "The unit lengths match, and the points are at the same place."
    : "The wholes have equal lengths, and the shaded lengths also match.";
  const wrong = line
    ? [
        "The written fractions match, and their total tick counts also match.",
        "The points have equal tick counts, and each small step has equal length.",
        "The unit lengths differ, and the finer line's point is farther from zero.",
      ]
    : [
        "The shaded counts are the same, and the small pieces have equal sizes.",
        "The whole piece counts match, and the shaded piece counts also match.",
        "The finer bar has more pieces, and its shaded length is also greater.",
      ];
  const result = choice(
    r,
    `These ${line ? "number lines" : "bars"} show ${names[0]} and ${names[1]}. Why do the fractions name the same amount?`,
    key,
    wrong,
    [
      `Both ${line ? "lines use the same distance from 0 to 1" : "bars have the same whole length"}.`,
      `Each $${tex(1, d)}$ piece contains ${k} equal $${tex(1, d * k)}$ pieces. The grouping in the model shows these smaller pieces inside one larger piece.`,
      reverse
        ? `Group ${n * k} selected small pieces into groups of ${k}. They fill ${n} larger ${n === 1 ? "piece" : "pieces"}; the whole groups from ${d * k} pieces into ${d}.`
        : `Splitting each piece into ${k} makes ${d * k} pieces in the whole and ${n * k} in the selected part.`,
      `The ${line ? "distance from 0 and the point's location" : "shaded length"} stays the same: $${tex(n, d)}=${tex(n * k, d * k)}$. More pieces means smaller pieces, not a greater amount.`,
    ],
    `Compare the whole lengths for ${names[0]} and ${names[1]}. Then compare ${line ? "the distances from 0 to the points" : "just the shaded lengths"}.`,
    { kind: "scene", scene },
  );
  if (result.response.kind === "choice")
    result.choiceFeedback = Object.fromEntries(
      result.response.options
        .filter((o) => o.id !== result.answer)
        .map((o) => [
          o.id,
          o.label === wrong[0]
            ? `The fractions have different ${line ? "written names and tick counts" : "shaded counts and piece sizes"}. Compare the length they represent.`
            : o.label === wrong[1]
              ? `The finer model has ${k} times as many equal pieces. Each piece is ${["", "", "half", "a third", "a fourth"][k]} as long, so counts alone cannot compare the lengths.`
              : line
                ? "Both lines use the same distance from 0 to 1. The points are at the same place, not farther from zero."
                : "More, smaller pieces fill the same length. The endpoint and the selected amount do not move farther from the start.",
        ]),
    );
  const fineRow = reverse ? 0 : 1;
  const walkthrough: Scene = structuredClone(scene);
  const below = line || fineRow === 1;
  const y = line ? -fineRow * 3 - 1 : fineRow === 0 ? 0 : -3.9;
  const width = line ? 8 : 10;
  // The bracket encloses exactly k fine intervals, one coarse interval.
  walkthrough.elements.push({
    type: "brace",
    id: "grouping",
    from: [below ? width / d : 0, y],
    to: [below ? 0 : width / d, y],
    label: `${k} × 1/${d * k}`,
  });
  walkthrough.maxHeight = line ? 300 : 230;
  return { ...result, walkthrough };
}
