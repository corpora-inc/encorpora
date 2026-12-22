import { chainFamily, choiceSurface, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need } from "./curriculum-gap-kit";
import { defineAxis } from "./variation/axes";

/**
 * In a triangle the longer side is opposite the larger angle: order the sides
 * from two angles (the third is left to find), or the angles from three
 * sides (HSG.CO.C.10). The wrong orders sort correctly but pair an angle with
 * a side that touches it, or run the wrong way.
 */
export const triangleSideAngleOrderTemplate: TemplateMetadata = {
  id: "triangle-side-angle-order",
  version: 1,
  title: "Order a triangle's sides or angles",
  skillId: "triangle-proofs",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  description:
    "Order the sides of a triangle from two of its angles, after finding the third, or order its angles from its three side lengths.",
  glossarySenses: { side: "side", sides: "side" },
  glossaryNoLink: ["opposite", "order"],
};

const names = ["ABC", "PQR", "JKL", "DEF", "XYZ", "RST", "MNP", "GHK"] as const;
const units = [
  ["cm", "centimeters"],
  ["m", "meters"],
  ["ft", "feet"],
  ["in", "inches"],
] as const;

export const triangleSideAngleOrder = chainFamily({
  template: triangleSideAngleOrderTemplate,
  axes: {
    task: defineAxis("task", ["sides", "angles"] as const, {
      legacy: "sides",
      weights: [3, 2],
    }),
    direction: defineAxis("direction", ["up", "down"] as const),
  },
  model: (r, axes) => {
    const angles = [r(25, 110), r(25, 110)];
    angles.push(180 - angles[0]! - angles[1]!);
    const sides = [r(5, 24), r(5, 24), r(5, 24)];
    const values = axes.task === "sides" ? angles : sides;
    const sorted = [...values].sort((a, b) => a - b) as [
      number,
      number,
      number,
    ];
    if (axes.task === "sides") {
      need(sorted[0] >= 20);
      need(sorted[1] - sorted[0] >= 3 && sorted[2] - sorted[1] >= 3);
    } else {
      need(new Set(sorted).size === 3);
      need(sorted[0] + sorted[1] > sorted[2]);
    }
    return {
      task: axes.task,
      /** Measures by vertex: the angle there, or the side opposite it. */
      values,
      name: pick(r, names),
      unit: pick(r, units),
      hidden: r(0, 2),
    };
  },
  variant: (m) => m.task,
  render: (m, axes, r) => {
    const { name, values, hidden } = m;
    const up = axes.direction === "up";
    const side = (i: number) => [...name].filter((_, j) => j !== i).join("");
    const angle = (i: number) => `\\angle ${name[i]}`;
    const order = [0, 1, 2].sort((a, b) =>
      up ? values[a]! - values[b]! : values[b]! - values[a]!,
    );
    const bySides = m.task === "sides";
    const show = (indices: number[]) =>
      indices.map((i) => `$${bySides ? side(i) : angle(i)}$`).join(", ");
    /** Pair each vertex with the next or the previous one: a side that
     * touches the angle, not the one across from it. */
    const shift = (by: number) => order.map((i) => (i + by) % 3);
    const ends = bySides
      ? up
        ? ["shortest", "longest"]
        : ["longest", "shortest"]
      : up
        ? ["smallest", "largest"]
        : ["largest", "smallest"];
    const [first, , last] = order as [number, number, number];
    const across = `Side $${side(first)}$ is opposite $${angle(first)}$, because it does not touch vertex $${name[first]}$.`;
    const touching = bySides
      ? `This pairs each angle with a side that touches it. ${across}`
      : `This pairs each side with an angle at one of its ends. ${across}`;
    // The reverse of the answer is one choice, so the reverse of a wrong order
    // is another: no two choices stand out as the only mirrored pair.
    const turned = shift(r(1, 2));
    const mirrored = [...turned].reverse();
    const held = mirrored.findIndex((v, at) => v === order[at]);
    const [p, q] = [0, 1, 2]
      .filter((at) => at !== held)
      .map((at) => order[at]!) as [number, number];
    const named = (i: number) => (bySides ? side(i) : angle(i));
    const facing = (i: number) => (bySides ? angle(i) : side(i));
    const oneRight = `$${named(order[held]!)}$ is in the right place, but the other two are switched. $${named(p)}$ is opposite $${facing(p)}$, and $${named(q)}$ is opposite $${facing(q)}$.`;
    const options = [
      { label: show(order), correct: true as const },
      {
        label: show([...order].reverse()),
        feedback: `This runs from ${ends[1]} to ${ends[0]}. The question asks for ${ends[0]} first.`,
      },
      { label: show(turned), feedback: touching },
      { label: show(mirrored), feedback: oneRight },
    ];
    const deg = (i: number) => `${values[i]}^\\circ`;
    const pairs = order.map((i) => `$${side(i)}$ is opposite $${angle(i)}$`);
    const chain = (part: (i: number) => string) =>
      order.map(part).join(up ? " < " : " > ");
    if (bySides) {
      const known = [0, 1, 2].filter((i) => i !== hidden) as [number, number];
      const [u, v] = known;
      return choiceSurface(r, {
        prompt: `In triangle $${name}$, $${angle(u)} = ${deg(u)}$ and $${angle(v)} = ${deg(v)}$. Which lists the sides from ${ends[0]} to ${ends[1]}?`,
        label: "Choose the order",
        options,
        hint: `The angles of a triangle add to $180^\\circ$. Use $${deg(u)}$ and $${deg(v)}$ to find $${angle(hidden)}$. Then ask which side is across from each angle.`,
        explanation: [
          `Find the third angle: $${angle(hidden)} = 180^\\circ - ${deg(u)} - ${deg(v)} = ${deg(hidden)}$.`,
          `Put the angles in order: $${chain((i) => deg(i))}$, so $${chain(angle)}$.`,
          `In a triangle, a larger angle opens to a longer opposite side. A side is opposite the angle whose vertex it does not touch: ${pairs[0]}, ${pairs[1]} and ${pairs[2]}.`,
          `So the sides from ${ends[0]} to ${ends[1]} are ${show(order)}.`,
        ],
      });
    }
    const [short, long] = m.unit;
    return choiceSurface(r, {
      prompt: `In triangle $${name}$, ${[2, 0, 1]
        .map(
          (i, at) =>
            `${at === 2 ? "and " : ""}$${side(i)} = ${values[i]}$ ${short}`,
        )
        .join(", ")
        .replace(
          ", and",
          " and",
        )}. Which lists the angles from ${ends[0]} to ${ends[1]}?`,
      label: "Choose the order",
      options,
      hint: `Start with the ${ends[0] === "smallest" ? "shortest" : "longest"} side, ${values[first]} ${long}. Which angle is across from it, at the vertex it does not touch?`,
      explanation: [
        `Put the sides in order: $${chain((i) => String(values[i]))}$, so $${chain(side)}$.`,
        `In a triangle, a longer side is opposite a larger angle. An angle is opposite the side that does not touch its vertex: ${pairs[0]}, ${pairs[1]} and ${pairs[2]}.`,
        `So the angles from ${ends[0]} to ${ends[1]} are ${show(order)}. The ${ends[1]} angle, $${angle(last)}$, is across from the ${ends[1] === "largest" ? "longest" : "shortest"} side.`,
      ],
    });
  },
});

export const triangleSideAngleOrderTemplates = [
  triangleSideAngleOrderTemplate,
] as const;
export const generateTriangleSideAngleOrder = dispatch(
  triangleSideAngleOrderTemplates,
  {
    "triangle-side-angle-order": (seed) =>
      triangleSideAngleOrder.generate(seed).problem,
  },
);
