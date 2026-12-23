import { withArticle } from "./agreement";
import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import {
  exactDecimal,
  forcingLegacySurfaces,
  sweepChoose,
  sweepVariant,
  type SweepAxes,
} from "./number-domain-axes";
import { chooseAxes, defineAxis } from "./variation/axes";

export const circleMeasurementTemplates: readonly TemplateMetadata[] = [
  [
    "circle-circumference-coefficient",
    "Circle circumference",
    "circle-measurement",
    "Find an exact circumference from a radius or diameter, or go back from a circumference to a radius or diameter.",
  ],
  [
    "circle-area-coefficient",
    "Circle area",
    "circle-measurement",
    "Find an exact circle area from a radius or diameter, or go back from an area to a radius or diameter.",
  ],
  [
    "arc-length-coefficient",
    "Arc length",
    "arc-sector-measure",
    "Find an exact arc length from a radius or diameter and a central angle in degrees.",
  ],
  [
    "sector-area-coefficient",
    "Sector area",
    "arc-sector-measure",
    "Find an exact sector area from a radius or diameter and a central angle in degrees.",
  ],
].map(([id, title, skillId, description]) => ({
  id: id!,
  title: title!,
  skillId: skillId!,
  description: description!,
  // 2: some circle items go back from the measure to the length.
  version: skillId === "circle-measurement" ? 2 : 1,
  ...(skillId === "circle-measurement" ? { reprintsFrom: 1 } : {}),
  gradeBand: skillId === "circle-measurement" ? "6–8" : "9–12",
}));

type Q = { n: number; d: number };
function q(n: number, d = 1): Q {
  let a = Math.abs(n),
    b = d;
  while (b) [a, b] = [b, a % b];
  return { n: n / a, d: d / a };
}
const multiply = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const divide = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
const plain = (a: Q) => (a.d === 1 ? String(a.n) : `${a.n}/${a.d}`);
const tex = (a: Q) => (a.d === 1 ? String(a.n) : `\\frac{${a.n}}{${a.d}}`);
const pi = (a: Q) => (a.n === a.d ? "\\pi" : `${tex(a)}\\pi`);
function random(id: string, seed: string) {
  let counter = 0;
  return (lo: number, hi: number) => {
    const span = hi - lo + 1,
      limit = Math.floor(0x100000000 / span) * span;
    let value: number;
    do
      value = createHash("sha256")
        .update(JSON.stringify([id, 1, seed, counter++]))
        .digest()
        .readUInt32BE(0);
    while (value >= limit);
    return lo + (value % span);
  };
}
const angles = [
  30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330,
];

/** `piAxes` selects the pi form of the area family. Printed worksheets omit
 * it and keep the original exact-coefficient problems. */
export function circleMeasurementPrintCase(
  id: string,
  seed: string,
  piAxes?: SweepAxes<"circle-area-coefficient">,
): {
  problem: GeneratedProblem;
  tags: string[];
  caseKey: string;
  angle: number | null;
} {
  const metadata = circleMeasurementTemplates.find((t) => t.id === id);
  if (!metadata) throw new Error(`Unknown circle-measurement template ${id}`);
  if (typeof seed !== "string" || seed.length < 1 || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  const r = random(id, seed),
    given = q(r(1, 24), r(1, 2)),
    isRadius = r(0, 1) === 0;
  if (piAxes?.["pi-form"] === "pi-3-14") {
    // A numeric area with pi taken as 3.14. A whole radius keeps the area to
    // two decimal places.
    const whole = r(2, 15);
    const shown = isRadius ? whole : 2 * whole;
    const dimension = isRadius ? "radius" : "diameter";
    const area = exactDecimal(314 * whole * whole, 100);
    return {
      tags: [dimension, "approximate"],
      caseKey: JSON.stringify([whole, "pi-3-14"]),
      angle: null,
      problem: {
        public: {
          id: createHash("sha256")
            .update(JSON.stringify([id, 1, seed]))
            .digest("hex"),
          templateId: id,
          templateVersion: 1,
          seed,
          skillId: metadata.skillId,
          prompt: `A circle has ${withArticle(dimension)} of ${shown} cm. Use 3.14 for $\\pi$. What is its area, in square centimeters?`,
          response: { kind: "number", label: "Area in square centimeters" },
        },
        answer: area,
        hint: isRadius
          ? `The area is $A = \\pi r^2$, and the radius is ${shown} cm. Square the radius, then multiply by 3.14.`
          : `The area is $A = \\pi r^2$, and $r$ is half the diameter. Halve ${shown} cm first, square it, then multiply by 3.14.`,
        explanation: [
          `The radius is the distance from the center of a circle to its edge. The diameter goes all the way across, so it is two radii.`,
          isRadius
            ? `The given length is the radius: $r = ${whole}$ cm.`
            : `So the radius is half the diameter: $r = ${shown} \\div 2 = ${whole}$ cm.`,
          `A circle's area is $\\pi$ times the radius times itself: $A = \\pi r^2$. Here $\\pi$ (pi) is a fixed number, a little more than 3.`,
          `Square the radius, which means multiply it by itself: $${whole} \\times ${whole} = ${whole * whole}$.`,
          `Use 3.14 for $\\pi$: $A \\approx 3.14 \\times ${whole * whole} = ${area}$.`,
          `The area is about ${area} square centimeters.`,
        ],
        variant: sweepVariant("pi-3-14", piAxes),
      },
    };
  }
  const radius = isRadius ? given : divide(given, q(2)),
    diameter = multiply(radius, q(2));
  const isArc = id === "arc-length-coefficient",
    isSector = id === "sector-area-coefficient",
    isArea = id === "circle-area-coefficient" || isSector;
  const angle = isArc || isSector ? angles[r(0, angles.length - 1)]! : null;
  const full = isArea ? multiply(radius, radius) : diameter;
  const part = angle === null ? q(1) : q(angle, 360),
    coefficient = multiply(full, part);
  const dimension = isRadius ? "radius" : "diameter",
    unit = isArea ? "square centimeters" : "cm";
  const opening = `A circle has ${withArticle(dimension)} of ${plain(given)} cm.`;
  const prompt =
    angle === null
      ? `${opening} Its ${isArea ? "area" : "circumference"} is $a\\pi$ ${unit}. What is $a$?`
      : isArc
        ? `${opening} An arc corresponds to a central angle of ${angle} degrees. Its length is $a\\pi$ cm. What is $a$?`
        : `${opening} A sector has a central angle of ${angle} degrees. Its area is $a\\pi$ square centimeters. What is $a$?`;
  const radiusStep = isRadius
    ? `The given length is the radius: $r = ${tex(radius)}$ cm.`
    : `A diameter is twice the radius. Divide by 2: $r = ${tex(given)} \\div 2 = ${tex(radius)}$ cm.`;
  const fullStep = isArea
    ? `Square the radius: $${tex(radius)} \\times ${tex(radius)} = ${tex(full)}$. The full circle has area $A = \\pi r^2 = ${pi(full)}$ square centimeters.`
    : `Twice the radius is $d = ${tex(diameter)}$ cm. The full circumference is $C = 2\\pi r = ${pi(full)}$ cm.`;
  let explanation: string[], hint: string;
  if (angle === null) {
    explanation = [
      isArea
        ? `The radius is the distance from the center to the edge. A circle's area is $\\pi r^2$: $\\pi$ times the radius times itself.`
        : `The circumference is the distance around a circle. It is always $\\pi$ (pi) times the diameter, the distance across.`,
      radiusStep,
      fullStep,
      `The answer is written as $a\\pi$, so $a$ is the number multiplying $\\pi$ (its coefficient).`,
      isArea
        ? `Check using half the circumference times the radius: $\\frac{1}{2} \\times ${pi(diameter)} \\times ${tex(radius)} = ${pi(full)}$ square centimeters.`
        : `Check: the circumference divided by the diameter should be $\\pi$, and $${pi(full)} \\div ${tex(diameter)} = \\pi$.`,
      `The ${isArea ? "area" : "circumference"} is $${pi(full)}$ ${unit}, so $a = ${tex(coefficient)}$.`,
    ];
    hint = isArea
      ? isRadius
        ? `The area is $A = \\pi r^2$, and the radius is ${plain(given)} cm. The coefficient $a$ is the number multiplying $\\pi$: square the radius.`
        : `The area is $A = \\pi r^2$, and $r$ is half the diameter. Halve ${plain(given)} cm first, then square it.`
      : isRadius
        ? `The circumference is $C = \\pi d$, where $d$ is the diameter. The radius is ${plain(given)} cm, so first find the diameter, twice the radius.`
        : `The circumference is $C = \\pi d$, and the diameter is ${plain(given)} cm. The coefficient $a$ is the number multiplying $\\pi$.`;
  } else {
    const comparison = angle < 180 ? "<" : angle === 180 ? "=" : ">";
    const half = divide(full, q(2));
    explanation = [
      isArc
        ? "An arc is part of a circle. Its length is the same fraction of the circumference as its central angle is of 360 degrees."
        : "A sector is a pie-shaped slice of a circle. Its area is the same fraction of the circle's area as its central angle is of 360 degrees.",
      radiusStep,
      `A full turn is 360 degrees. The ${isArc ? "arc" : "sector"} covers $\\frac{${angle}}{360} = ${tex(part)}$ of the full circle.`,
      fullStep,
      `Take that same fraction of the ${isArc ? "circumference" : "circle's area"}: $${tex(part)} \\times ${pi(full)} = ${pi(coefficient)}$ ${unit}.`,
      `The coefficient is the number multiplying $\\pi$, so $a = ${tex(coefficient)}$.`,
      `Check against half the circle: $${angle} ${comparison} 180$ and $${tex(coefficient)} ${comparison} ${tex(half)}$. Both comparisons agree because the measure scales with the central angle.`,
    ];
    hint = `Find what fraction of a full turn ${angle} degrees is. Then take that fraction of the full ${isArc ? "circumference" : "area"}, found from the ${dimension} of ${plain(given)} cm as a multiple of $\\pi$.`;
  }
  const tags = [
    dimension,
    given.d === 1 ? "integer-given" : "fraction-given",
    coefficient.d === 1 ? "integer-coefficient" : "fraction-coefficient",
  ];
  if (angle !== null)
    tags.push(
      angle < 90
        ? "acute"
        : angle === 90
          ? "right"
          : angle < 180
            ? "obtuse"
            : angle === 180
              ? "straight"
              : "reflex",
    );
  return {
    tags,
    caseKey: JSON.stringify([plain(radius), angle]),
    angle,
    problem: {
      public: {
        id: createHash("sha256")
          .update(JSON.stringify([id, 1, seed]))
          .digest("hex"),
        templateId: id,
        templateVersion: 1,
        seed,
        skillId: metadata.skillId,
        prompt,
        response: { kind: "fraction", label: "Exact coefficient $a$" },
      },
      answer: plain(coefficient),
      hint,
      explanation,
      ...(piAxes ? { variant: sweepVariant("multiple-of-pi", piAxes) } : {}),
    },
  };
}

/** From a length to its circumference or area, or back. */
export const circleDirectionAxes = {
  task: defineAxis("task", ["to-measure", "to-length"] as const, {
    weights: [2, 1],
    since: 2,
    silentLegacy: true,
  }),
} as const;
/** A radius or diameter from a circumference or an area, given as a multiple
 * of pi or as a decimal found with 3.14. */
function lengthFromMeasure(
  metadata: TemplateMetadata,
  seed: string,
): GeneratedProblem {
  const r = random(`${metadata.id}#to-length`, seed);
  const isArea = metadata.id === "circle-area-coefficient";
  const radius = r(3, isArea ? 12 : 20),
    diameter = 2 * radius;
  const approximate = r(0, 1) === 0,
    // A circumference of 12π shows its diameter, so ask for the radius there.
    wantsRadius = r(0, 1) === 0 || (!isArea && !approximate);
  const wanted = wantsRadius ? "radius" : "diameter",
    answer = wantsRadius ? radius : diameter;
  const coefficient = isArea ? radius * radius : diameter;
  const decimal = exactDecimal(314 * coefficient, 100);
  const unit = isArea ? "square centimeters" : "centimeters",
    measure = isArea ? "area" : "circumference";
  const shown = approximate ? decimal : `$${coefficient}\\pi$`;
  const divided = approximate
    ? `$${decimal} \\div 3.14 = ${coefficient}$`
    : `$${coefficient}\\pi \\div \\pi = ${coefficient}$`;
  const by = approximate ? "3.14" : "$\\pi$";
  return {
    public: {
      id: createHash("sha256")
        .update(JSON.stringify([metadata.id, 1, seed]))
        .digest("hex"),
      templateId: metadata.id,
      templateVersion: 1,
      seed,
      skillId: metadata.skillId,
      prompt: `A circle has ${withArticle(measure)} of ${shown} ${unit}. ${approximate ? "Use 3.14 for $\\pi$. " : ""}What is its ${wanted}, in centimeters?`,
      response: {
        kind: "number",
        label: `${wantsRadius ? "Radius" : "Diameter"} in centimeters`,
      },
    },
    answer: `${answer}`,
    hint: isArea
      ? `The area is $A = \\pi r^2$. Divide ${shown} by ${by} to get $r^2$, the radius times itself. Then ask which number times itself gives that.`
      : `The circumference is $C = \\pi d$, where $d$ is the diameter. Divide ${shown} by ${by} to undo the multiplying.${wantsRadius ? " Then think about how a radius compares with a diameter." : ""}`,
    explanation: isArea
      ? [
          `A circle's area is $\\pi$ times the radius times itself: $A = \\pi r^2$. The area is known, so work backward.`,
          `Undo the multiplying by $\\pi$: ${divided}. So $r^2 = ${coefficient}$.`,
          `$r^2$ means $r$ times $r$. Since $${radius} \\times ${radius} = ${coefficient}$, the radius is ${radius} centimeters.`,
          ...(wantsRadius
            ? []
            : [
                `The diameter is two radii: $2 \\times ${radius} = ${diameter}$ centimeters.`,
              ]),
          `Check: a radius of ${radius} centimeters gives an area of ${approximate ? `$3.14 \\times ${coefficient} = ${decimal}$` : `$${coefficient}\\pi$`} square centimeters.`,
        ]
      : [
          `The circumference is the distance around a circle: $\\pi$ times the diameter, $C = \\pi d$. The circumference is known, so work backward.`,
          `Undo the multiplying by $\\pi$: ${divided}. So the diameter is ${diameter} centimeters.`,
          ...(wantsRadius
            ? [
                `The radius is half the diameter: $${diameter} \\div 2 = ${radius}$ centimeters.`,
              ]
            : []),
          `Check: a diameter of ${diameter} centimeters gives a circumference of ${approximate ? `$3.14 \\times ${diameter} = ${decimal}$` : `$${diameter}\\pi$`} centimeters.`,
        ],
    variant: { id: "to-length", axes: { task: "to-length" } },
  };
}

export function generateCircleMeasurementProblem(
  id: string,
  seed: string,
): GeneratedProblem {
  const metadata = circleMeasurementTemplates.find((t) => t.id === id);
  if (
    metadata?.skillId === "circle-measurement" &&
    !forcingLegacySurfaces() &&
    chooseAxes(id, seed, circleDirectionAxes).task === "to-length"
  )
    return lengthFromMeasure(metadata, seed);
  return circleMeasurementPrintCase(
    id,
    seed,
    id === "circle-area-coefficient"
      ? sweepChoose("circle-area-coefficient", seed)
      : undefined,
  ).problem;
}
