import { choice, pick, type ClauseExtension, type ClauseSurface } from "./clause-kit";
import type { Random } from "./variation/axes";

type Pt = [number, number];
const turn = ([x, y]: Pt, quarter: number): Pt =>
  ([[x, y], [-y, x], [-x, -y], [y, -x]] as Pt[])[quarter]!;
const add = ([x, y]: Pt, [a, b]: Pt): Pt => [x + a, y + b];
const named = (pts: Pt[], names: string[]) =>
  pts.map(([x, y], i) => `$${names[i]}(${x},${y})$`).join(", ");
const affine = (base: number, coefficient: number) =>
  coefficient === 0 ? String(base) : `${base}${coefficient > 0 ? "+" : "-"}u`;

export function parameterCoordinateAngles(r: Random): ClauseSurface {
  const center: Pt = [r(-12, 12), r(-12, 12)];
  const a = r(2, 12), quarter = r(0, 3);
  const directions = [turn([0, 1], quarter), turn([1, 0], quarter)];
  const ends = directions.map(([x, y]) => add(center, [a * x, a * y]));
  const symbolic = ends.map(([x, y], i) =>
    `$${["D", "E"][i]}(${affine(x, directions[i]![0])},${affine(y, directions[i]![1])})$`);
  const explanation = [
    `Subtract the coordinates of $A$ from those of $B$ and $C$. The two legs have length $${a}$ and meet at a right angle.`,
    `The legs from $A$ to $D$ and $E$ each have length $${a}+u$. They also meet at a right angle.`,
    "Equal legs give equal opposite angles. Each triangle's two acute angles therefore measure 45°.",
    "The acute angles add to 90°, so the requested angle is $(90-t)^\\circ$. Changing a length does not add degrees to an angle.",
  ];
  const p = choice(r,
    `Triangles $ABC$ and $ADE$ have coordinates ${named([center, ...ends], ["A", "B", "C"])}, ${symbolic.join(" and ")}, where $u>0$. If $\\angle ABC=t^\\circ$, which expression gives $\\angle AED$?`,
    "$(90-t)^\\circ$",
    ["$(90-t+u)^\\circ$", "$(90-t-u)^\\circ$", "$(90+u)^\\circ$"],
    explanation,
    `Subtract $A${`(${center.join(",")})`}$ from $B${`(${ends[0]!.join(",")})`}$ to find one leg's length. Compare the perpendicular leg.`);
  if (p.response.kind === "choice") p.choiceFeedback = Object.fromEntries(
    p.response.options.filter(o => o.id !== p.answer).map(o => [o.id,
      o.label.includes("-t+u") ? "Adding u changes a length, not an angle. Compare the two equal perpendicular legs."
      : o.label.includes("-t-u") ? "Subtracting u from an angle mixes length and angle measures. The legs grow together."
      : "The requested angle is acute. The expression 90 + u is greater than 90 because u is positive."]));
  return p;
}

export const transformationGapExtensions: Record<string, ClauseExtension> = {
  "dilation-measure": {
    axisId: "task", variants: ["parameter-coordinate-angles"],
    capability: "single-choice-v1", build: parameterCoordinateAngles,
  },
};
