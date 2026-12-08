import { pick, picture, type ClauseSurface } from "./clause-kit";
import { triangle } from "./scene/author";
import {
  explainedChoice,
  formatTask,
  rootText,
} from "./right-triangle-test-clauses";
import { chooseAxes, defineAxis, type Random } from "./variation/axes";
import { random } from "./distribution-practice";
import { finish } from "./number-geometry-clause-kit";
import type { TemplateMetadata } from "./contracts";

export const cofunctionTasks = [
  "product-sum-rewrite",
  "radical-transfer",
] as const;

export function cofunctionExpressions(r: Random, task: string): ClauseSurface {
  if (task === "product-sum-rewrite") {
    let a = r(10, 80);
    while (a === 45) a = r(10, 80);
    const b = 90 - a,
      correct = `\\cos^2 ${b}^\\circ+\\cos^2 ${a}^\\circ`;
    return explainedChoice(
      r,
      {
        prompt: `Which expression is equivalent to $\\sin ${a}^\\circ\\cos ${b}^\\circ+\\cos ${a}^\\circ\\sin ${b}^\\circ$?`,
        hint: `The angles ${a}° and ${b}° add to 90°. Replace each sine with the cosine of its complementary angle.`,
        explanation: [
          `Complementary angles add to 90°, so $\\sin ${a}^\\circ=\\cos ${b}^\\circ$ and $\\sin ${b}^\\circ=\\cos ${a}^\\circ$.`,
          `Substitute in each product separately: $\\cos ${b}^\\circ\\cos ${b}^\\circ+\\cos ${a}^\\circ\\cos ${a}^\\circ$.`,
          `Each product repeats one factor, giving $${correct}$.`,
        ],
      },
      correct,
      [
        [
          `2\\sin ${a}^\\circ\\cos ${b}^\\circ`,
          "The two original products need not be equal. Rewrite each before combining.",
        ],
        [
          `2\\cos ${b}^\\circ+2\\cos ${a}^\\circ`,
          "Multiplying a value by itself gives its square, not twice that value.",
        ],
        // The suggested mixed-square sum equals the first distractor exactly.
        [
          `\\cos^2 ${b}^\\circ-\\cos^2 ${a}^\\circ`,
          "Replacing a factor using a complementary angle keeps the original addition sign.",
        ],
      ],
    );
  }
  if (task === "radical-transfer") {
    let n: number, d: number, den: number;
    do {
      n = r(1, 5);
      // Square-free radicands through 15, the range released items use.
      d = pick(r, [2, 3, 5, 6, 7, 10, 11, 13, 14, 15]);
      den = r(2, 20);
    } while (n * n * d >= den * den || 2 * n * n * d === den * den);
    const q = rootText(n * n * d, den),
      rest = den * den - n * n * d,
      reverse = Boolean(r(0, 1));
    const given = reverse ? "\\cos B" : "\\sin A",
      asked = reverse ? "\\sin A" : "\\cos B";
    return explainedChoice(
      r,
      {
        prompt: `In right triangle $ABC$, $C$ is the right angle and $${given}=${q}$. What is $${asked}$? Choose the exact value.`,
        hint: `The given $${given}=${q}$ compares a leg with the hypotenuse. Since $A+B=90^\\circ$, identify that same leg from the other acute angle.`,
        explanation: [
          "The two acute angles add to 90°, so they are complementary. Sine is opposite leg divided by hypotenuse; cosine is adjacent leg divided by hypotenuse.",
          "The leg opposite $A$ is adjacent to $B$. Both ratios use that same leg and hypotenuse.",
          `Therefore $${asked}=${given}=${q}$.`,
        ],
        figure: picture(
          triangle([
            [0, 0],
            [(5 * Math.sqrt(rest)) / den, 0],
            [(5 * Math.sqrt(rest)) / den, (5 * n * Math.sqrt(d)) / den],
          ])
            .names("A", "C", "B")
            .angle(1, { mark: "right" })
            .scene({
              title: "Right triangle ABC with no side lengths labeled",
            }),
        ),
      },
      q,
      [
        [
          rootText(den * den * d, n * d),
          "This takes the reciprocal. The complementary sine and cosine compare the same sides in the same order.",
        ],
        [
          rootText(rest, den),
          "This is the other leg divided by the hypotenuse, giving the same-angle cofunction instead of the complementary-angle value.",
        ],
        [
          rootText(n * n * d * rest, rest),
          "This divides one leg by the other and gives tangent, not the requested sine or cosine.",
        ],
      ],
    );
  }
  throw new Error(`Unknown cofunction task ${task}`);
}

/** A separate version-3 axis never changes the version-2 clause draw. */
export function cofunctionProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
) {
  if (
    meta.id !== "complementary-trig" ||
    (force &&
      !cofunctionTasks.includes(force as (typeof cofunctionTasks)[number]))
  )
    return null;
  const selected =
    force ??
    chooseAxes(meta.id, seed, {
      task: defineAxis("task", ["legacy", ...cofunctionTasks], {
        since: 3,
        silentLegacy: true,
        weights: [2, 1, 1],
        needs: {
          "product-sum-rewrite": "scenes-v1",
          "radical-transfer": "scenes-v1",
        },
      }),
    }).task;
  if (selected === "legacy") return null;
  const surface = formatTask(
    cofunctionExpressions(
      random(`${meta.id}:task:${selected}`, seed),
      selected,
    ),
  );
  const result = finish({ ...meta, version: 3 }, seed, selected, surface);
  return {
    ...result,
    variant: { id: selected, axes: { task: selected, clause: selected } },
  };
}
