import {
  choice,
  math as m,
  pick,
  picture,
  scene,
  type ClauseExtension,
  type ClauseSurface,
} from "./clause-kit";
import { triangle } from "./scene/author";
import {
  figureName,
  figureRightMark,
  figureSegment,
} from "./geometry-teaching-figures";
import type { Random } from "./variation/axes";
import type { Point, Element } from "./scene/spec";

const segmentLabel = (
  id: string,
  text: string,
  a: Point,
  b: Point,
  normal: Point,
): Element => ({
  type: "text",
  id,
  text,
  at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
  font: "math",
  halo: true,
  offset: [normal[0] * 13, -normal[1] * 13],
});

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const thousands = (s: string, separator: string) =>
  s.replace(
    /(^|[^\w.])(\d{4,})(?![\w.])/g,
    (_match, lead: string, digits: string) =>
      lead + digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator),
  );
export function formatTask(s: ClauseSurface): ClauseSurface {
  const prose = (text: string) =>
    text
      .split("$")
      .map((part, i) => thousands(part, i % 2 ? "{,}" : ","))
      .join("$");
  return {
    ...s,
    prompt: prose(s.prompt),
    hint: prose(s.hint),
    explanation: s.explanation.map(prose),
    ...(s.response.kind === "choice"
      ? {
          response: {
            ...s.response,
            options: s.response.options.map((o) => ({
              ...o,
              label: prose(o.label),
            })),
          },
        }
      : {}),
    ...(s.choiceFeedback
      ? {
          choiceFeedback: Object.fromEntries(
            Object.entries(s.choiceFeedback).map(([id, text]) => [
              id,
              prose(text),
            ]),
          ),
        }
      : {}),
  };
}
export const ratioText = (n: number, d = 1) => {
  const g = gcd(n, d);
  return d === g ? String(n / g) : `\\frac{${n / g}}{${d / g}}`;
};
/** Positive square root, with all square factors removed and rational denominator. */
export function rootText(n: number, denominator = 1): string {
  let out = 1;
  for (let f = 2; f * f <= n; f++)
    while (n % (f * f) === 0) {
      n /= f * f;
      out *= f;
    }
  const g = gcd(out, denominator);
  out /= g;
  denominator /= g;
  if (n === 1) return ratioText(out, denominator);
  const top = `${out === 1 ? "" : out}\\sqrt{${n}}`;
  return denominator === 1 ? top : `\\frac{${top}}{${denominator}}`;
}
const triples = [
  [3, 4, 5],
  [5, 12, 13],
  [8, 15, 17],
  [7, 24, 25],
  [20, 21, 29],
  [12, 35, 37],
] as const;
type Copy = Pick<ClauseSurface, "prompt" | "hint" | "explanation" | "figure">;
/** Each alternative carries its own misconception; equality is checked before construction. */
export function explainedChoice(
  r: Random,
  copy: Copy,
  correct: string,
  wrong: readonly [string, string][],
): ClauseSurface {
  if (
    wrong.length !== 3 ||
    new Set([correct, ...wrong.map(([s]) => s)]).size !== 4
  )
    throw new Error("Need four distinct choices");
  const s = choice(
    r,
    copy.prompt,
    m(correct),
    wrong.map(([s]) => m(s)),
    copy.explanation,
    copy.hint,
    copy.figure,
  );
  if (s.response.kind !== "choice") throw new Error("Expected choices");
  s.choiceFeedback = Object.fromEntries(
    s.response.options
      .filter((o) => o.id !== s.answer)
      .map((o) => [o.id, wrong.find(([label]) => m(label) === o.label)![1]]),
  );
  return s;
}
const rightTriangle = (adj: number, opp: number, angle?: string) => {
  const scale = 5 / Math.max(adj, opp);
  let t = triangle([
    [0, 0],
    [adj * scale, 0],
    [adj * scale, opp * scale],
  ])
    .names("A", "C", "B")
    .angle(1, { mark: "right" });
  if (angle) t = t.angle(0, { mark: "arc", label: angle });
  return t;
};

export function ratioTransfer(r: Random, task: string): ClauseSurface {
  if (task === "cosine-other-angle") {
    const triple = pick(r, triples),
      flip = r(0, 1),
      scale = r(2, 40);
    const adj = triple[flip],
      opp = triple[1 - flip]!,
      hyp = triple[2];
    const n = adj! * scale,
      d = hyp * scale,
      missing = opp * scale;
    return {
      prompt: `In right triangle $ABC$, $C$ is the right angle and $\\cos A=\\frac{${n}}{${d}}$. What is $\\cos B$? Enter a fraction or decimal.`,
      response: { kind: "fraction", label: "$\\cos B$" },
      answer: `${opp}/${hyp}`,
      entryPolicy: "sat-spr",
      hint: `The ratio $\\frac{${n}}{${d}}$ lets you use ${n} and ${d} as proportional adjacent and hypotenuse lengths. Find the remaining leg with the Pythagorean theorem.`,
      explanation: [
        `Cosine compares the adjacent leg with the hypotenuse, the side across from the right angle. Use proportional lengths $AC=${n}$ and $AB=${d}$.`,
        `The other leg satisfies $BC^2=${d}^2-${n}^2=${missing * missing}$, so $BC=${missing}$.`,
        `For angle $B$, that leg is adjacent. Thus $\\cos B=\\frac{${missing}}{${d}}=${ratioText(opp, hyp)}$.`,
      ],
      figure: picture(
        rightTriangle(adj!, opp).scene({
          title: "Right triangle ABC; no side lengths are given",
        }),
      ),
    };
  }
  if (task === "special-angle-tangent") {
    const angle = pick(r, [30, 60]),
      hyp = r(8, 400) / 2,
      other = Boolean(r(0, 1));
    const givenAngle = other ? 90 - angle : angle,
      givenVertex = other ? "B" : "A";
    const opp = hyp * Math.sin((angle * Math.PI) / 180),
      adj = hyp * Math.cos((angle * Math.PI) / 180);
    const correct = angle === 60 ? rootText(3) : rootText(3, 3);
    const sine = angle === 60 ? rootText(3, 2) : ratioText(1, 2);
    // Using the opposite side itself is the hypotenuse-scaled sine misconception.
    const side =
      angle === 60 ? rootText(3 * (hyp * 2) ** 2, 4) : ratioText(hyp * 2, 4);
    return explainedChoice(
      r,
      {
        prompt: `Triangle $ABC$ has a right angle at $C$, $\\angle ${givenVertex}=${givenAngle}^\\circ$, and hypotenuse $AB=${hyp}$. What is $\\tan A$?`,
        hint: `The two acute angles add to 90°. Use the given ${givenAngle}° angle and hypotenuse ${hyp} to identify the legs opposite and adjacent to $A$.`,
        explanation: [
          `The acute angles add to 90°, so $\\angle A=${angle}^\\circ$. A right triangle with a 30° angle has sides $s$, $s\\sqrt{3}$, and $2s$. Here $s=${hyp}/2$.`,
          `For angle $A$, $\\tan A=${angle === 60 ? "s\\sqrt{3}/s" : "s/(s\\sqrt{3})"}=${correct}$.`,
          "The scale cancels because both legs have the same length factor.",
        ],
        figure: picture(
          rightTriangle(adj, opp)
            .angle(other ? 2 : 0, { mark: "arc", label: `${givenAngle}°` })
            .side(2, { label: String(hyp) })
            .scene(),
        ),
      },
      correct,
      [
        [
          angle === 60 ? rootText(3, 3) : rootText(3),
          "This reverses the opposite and adjacent legs.",
        ],
        [
          sine,
          "This is sine: opposite divided by hypotenuse. Tangent uses the adjacent leg.",
        ],
        [
          side,
          "This is the opposite side's length. Divide it by the adjacent leg to find tangent.",
        ],
      ],
    );
  }
  if (task === "similar-sine") {
    const [a, b, h] = pick(r, triples),
      swap = r(0, 1),
      opp = swap ? b : a,
      adj = swap ? a : b;
    const [kn, kd] = pick(r, [
      [1, 3],
      [1, 2],
      [2, 1],
      [3, 1],
      [5, 1],
    ] as const);
    const names = pick(r, [
      ["A", "B", "C", "D", "E", "F"],
      ["P", "Q", "R", "X", "Y", "Z"],
      ["L", "M", "N", "U", "V", "W"],
    ] as const);
    const sides = r(0, 1),
      scale = r(2, 25),
      // The right angle and the named acute angle sit at any position, so
      // the asked angle is found by correspondence, not by place in the name.
      right = r(0, 2),
      acute = [0, 1, 2].filter((i) => i !== right),
      at = pick(r, acute),
      far = acute.find((i) => i !== at)!;
    const first = names.slice(0, 3),
      second = names.slice(3);
    const A = first[at]!,
      D = second[at]!;
    const segment = (i: number, j: number) =>
      `${first[Math.min(i, j)]}${first[Math.max(i, j)]}`;
    const correct = ratioText(opp, h),
      scaled = ratioText(opp * kn, h * kd);
    // A scale can turn one leg ratio into the other; redraw this model instead of padding choices.
    if (opp * kn === adj * kd) return ratioTransfer(r, task);
    return explainedChoice(
      r,
      {
        prompt: `Triangle $${first.join("")}$ is similar to triangle $${second.join("")}$. Vertices $${first.join(", ")}$ correspond to $${second.join(", ")}$, respectively; angles $${first[right]}$ and $${second[right]}$ are right angles. The scale factor from the first triangle to the second is $${ratioText(kn, kd)}$. ${sides ? `$${segment(right, far)}=${opp * scale}$ and $${segment(at, far)}=${h * scale}$.` : `$\\sin ${A}=${correct}$.`} What is $\\sin ${D}$?`,
        hint: `The corresponding angles $${A}$ and $${D}$ are equal. Consider what the scale factor $${ratioText(kn, kd)}$ does to both lengths in the sine ratio.`,
        explanation: [
          "Similar triangles have equal corresponding angles. Their corresponding lengths share one scale factor.",
          `Sine is opposite leg divided by hypotenuse. In the first triangle it is $${correct}$.`,
          `Both lengths are multiplied by $${ratioText(kn, kd)}$, so the factor cancels and $\\sin ${D}=${correct}$.`,
        ],
      },
      correct,
      [
        [
          scaled,
          "The scale factor multiplies both sides of the ratio, so it cancels.",
        ],
        [
          ratioText(h, opp),
          "Sine is opposite divided by hypotenuse; this ratio is reversed.",
        ],
        [
          ratioText(adj, h),
          "This uses the other leg and gives the sine of the other acute angle.",
        ],
      ],
    );
  }
  if (task === "hypotenuse-expression") {
    let angle = r(15, 75);
    while (angle === 45) angle = r(15, 75);
    const leg = r(0, 1) ? r(2, 200) : r(20, 2000) / 10,
      symbolic = Boolean(r(0, 1));
    const theta = symbolic ? "\\theta" : `${angle}^\\circ`;
    return explainedChoice(
      r,
      {
        prompt: `In right triangle $ABC$, $C$ is the right angle, $BC=${leg}$, and $\\angle A=${theta}$. ${symbolic ? "$0<\\theta<90^\\circ$ and $\\theta\\ne45^\\circ$. " : ""}Which expression gives hypotenuse $AB$?`,
        hint: `The side $BC=${leg}$ is opposite angle $A$. Write sine as opposite divided by hypotenuse, then isolate the hypotenuse.`,
        explanation: [
          `The hypotenuse $AB$ lies across from the right angle. The opposite leg for angle $A$ is $BC=${leg}$.`,
          `$\\sin ${theta}=\\frac{${leg}}{AB}$. Multiplying by $AB$ and dividing by $\\sin ${theta}$ gives $AB=\\frac{${leg}}{\\sin ${theta}}$.`,
          "An acute angle has a sine between zero and one, so the hypotenuse is longer than the given leg.",
        ],
        figure: picture(
          rightTriangle(
            leg / Math.tan((angle * Math.PI) / 180),
            leg,
            symbolic ? "θ" : `${angle}°`,
          )
            .side(1, { label: String(leg) })
            .scene({
              title: symbolic
                ? "Schematic right triangle; not to scale"
                : "Right triangle ABC",
            }),
        ),
      },
      `\\frac{${leg}}{\\sin ${theta}}`,
      [
        [
          `${leg}\\sin ${theta}`,
          "Multiplying by sine would find a leg from a hypotenuse, reversing the known and unknown sides.",
        ],
        [
          `${leg}\\cos ${theta}`,
          "Cosine uses the adjacent leg, and multiplication would give a shorter length.",
        ],
        [
          `\\frac{${leg}}{\\cos ${theta}}`,
          "The given leg is opposite this angle, so the ratio must use sine.",
        ],
      ],
    );
  }
  if (task === "altitude-tangent") {
    const [pn, hn] = pick(r, [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 3],
      [3, 2],
      [5, 4],
      [4, 5],
    ] as const);
    const denominator = pick(r, [1, 2]),
      scale = r(4, Math.floor((1000 * denominator) / Math.max(pn, hn)));
    const p = (pn * scale) / denominator,
      h = (hn * scale) / denominator,
      db = (h * h) / p;
    const f = 6 / (p + db),
      A: Point = [0, 0],
      D: Point = [p * f, 0],
      B: Point = [6, 0],
      C: Point = [p * f, h * f];
    const correct = ratioText(pn, hn),
      len2 = pn * pn + hn * hn;
    return explainedChoice(
      r,
      {
        prompt: `In right triangle $ABC$, $C$ is the right angle. Point $D$ lies on hypotenuse $AB$, and $CD$ is perpendicular to $AB$. Given $AD=${p}$ and $CD=${h}$, what is $\\tan B$?`,
        hint: `The altitude $CD=${h}$ forms two smaller right triangles. Use their similarity to relate $AD=${p}$, $CD$, and $DB$.`,
        explanation: [
          `The smaller right triangles are similar to the whole triangle. Their side ratios give $CD^2=AD\\cdot DB$.`,
          `Therefore $DB=\\frac{${h}^2}{${p}}$. For angle $B$ in triangle $BCD$, tangent is opposite $CD$ divided by adjacent $DB$.`,
          `$\\tan B=\\frac{CD}{DB}=\\frac{CD}{CD^2/AD}=\\frac{AD}{CD}=\\frac{${p}}{${h}}=${correct}$.`,
        ],
        figure: picture(
          scene(
            [
              figureSegment("ab", A, B),
              figureSegment("ac", A, C),
              figureSegment("bc", B, C),
              figureSegment("cd", C, D),
              figureRightMark("right-c", C, A, B, 0.22),
              figureRightMark("right-d", D, C, B, 0.22),
              figureName("a", "A", A, [-1, -1]),
              figureName("b", "B", B, [1, -1]),
              figureName("c", "C", C, [0, 1]),
              figureName("d", "D", D, [0, -1]),
              segmentLabel("ad", String(p), A, D, [0, -1]),
              segmentLabel("height", String(h), D, C, [-1, 0]),
            ],
            "Right triangle with altitude to the hypotenuse",
          ),
        ),
      },
      correct,
      [
        [
          ratioText(hn, pn),
          "This is tangent of the other acute angle; use the sides opposite and adjacent to angle $B$.",
        ],
        [
          rootText(pn * pn * len2, len2),
          "This uses the hypotenuse of a smaller triangle and gives sine, not tangent.",
        ],
        [
          rootText(len2, hn),
          "This divides a hypotenuse by a leg. Tangent compares the two legs.",
        ],
      ],
    );
  }
  throw new Error(`Unknown ratio transfer task ${task}`);
}

export const rightTriangleTestExtensions: Record<string, ClauseExtension> = {
  "trig-ratio": {
    variants: [
      "cosine-other-angle",
      "special-angle-tangent",
      "similar-sine",
      "hypotenuse-expression",
      "altitude-tangent",
    ],
    capability: "single-choice-v1",
    build: (r, task) => formatTask(ratioTransfer(r, task)),
  },
};
