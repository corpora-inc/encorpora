import { gcd, mixedTex, pick } from "../chain-kit";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, numberTask, type TestGapEntry } from "./kit";

/**
 * Lengths and areas under a scale that is a mixed number, a fraction, a
 * root or a multiple of a letter (7.G.A.1; G-SRT.A.2 and G-C.A.1; the SAT's
 * and ACT's scale items).
 */
const mixed = (n: number, d: number) => {
  const g = gcd(n, d);
  const [p, q] = [n / g, d / g];
  return q === 1
    ? `${p}`
    : p < q
      ? `\\frac{${p}}{${q}}`
      : mixedTex(Math.floor(p / q), p % q, q);
};

const PLANS = [
  {
    on: "a map",
    small: "inch",
    smalls: "inches",
    big: "miles",
    thing: "a road",
  },
  {
    on: "a floor plan",
    small: "inch",
    smalls: "inches",
    big: "feet",
    thing: "a hallway",
  },
  {
    on: "a map",
    small: "centimeter",
    smalls: "centimeters",
    big: "kilometers",
    thing: "a trail",
  },
  {
    on: "a garden plan",
    small: "centimeter",
    smalls: "centimeters",
    big: "meters",
    thing: "a fence",
  },
] as const;
function mixedScale(r: Random) {
  const s = pick(r, PLANS);
  // a/b on paper stands for c/d; a length of e/f is measured.
  const [a, b] = pick(r, [
    [1, 2],
    [1, 4],
    [3, 4],
    [3, 2],
    [5, 4],
    [5, 2],
  ] as const);
  const [c, d] = pick(r, [
    [3, 1],
    [5, 1],
    [6, 1],
    [8, 1],
    [12, 1],
    [5, 2],
    [7, 2],
    [9, 2],
    [15, 2],
  ] as const);
  const [e, f] = pick(r, [
    [5, 2],
    [7, 2],
    [9, 2],
    [11, 2],
    [9, 4],
    [13, 4],
    [15, 4],
    [19, 4],
    [21, 4],
  ] as const);
  // e/f ÷ a/b × c/d
  const [n, m] = [e * b * c, f * a * d];
  need(m / gcd(n, m) <= 4 && n / m < 150 && n / m > 1.2 * (c / d));
  const right = mixed(n, m);
  const tag = (t: string) => `$${t}$ ${s.big}`;
  const unit = a / b === 1 ? s.small : a > b ? s.smalls : s.small;
  const scale = `${a > b ? `$${mixed(a, b)}$ ${unit} represent` : `$${mixed(a, b)}$ ${unit} represents`} $${mixed(c, d)}$ ${s.big}`;
  const measured = `$${mixed(e, f)}$ ${s.smalls}`;
  return choiceTask(r, {
    prompt: `On ${s.on}, ${scale}. On the drawing ${s.thing} is ${measured} long. What is its actual length?`,
    correct: tag(right),
    wrong: [
      {
        label: tag(mixed(e * c, f * d)),
        feedback: `This would be right if 1 ${s.small} stood for $${mixed(c, d)}$ ${s.big}. The scale is for $${mixed(a, b)}$.`,
      },
      {
        label: tag(mixed(e * a * c, f * b * d)),
        feedback: `This multiplies by $${mixed(a, b)}$. To see how many times $${mixed(a, b)}$ fits in $${mixed(e, f)}$, divide.`,
      },
      {
        label: tag(mixed(e * b, f * a)),
        feedback: `This is how many times $${mixed(a, b)}$ fits in $${mixed(e, f)}$. Each time stands for $${mixed(c, d)}$ ${s.big}.`,
      },
      {
        label: tag(mixed(n * d + c * m, m * d)),
        feedback: `This is one step of $${mixed(c, d)}$ ${s.big} too many.`,
      },
      {
        label: tag(mixed(e * d + c * f, f * d)),
        feedback: "This adds two lengths. A scale multiplies.",
      },
      {
        label: tag(mixed(Math.floor(e / f) * b * c * 4, a * d * 4)),
        feedback: `This leaves out the fraction part of $${mixed(e, f)}$.`,
      },
    ],
    hint: `How many times does $${mixed(a, b)}$ fit in $${mixed(e, f)}$? Each time stands for $${mixed(c, d)}$ ${s.big}.`,
    explanation: [
      `Write the numbers as fractions. The measured length is $\\frac{${e}}{${f}}$ and the scale is $\\frac{${a}}{${b}}$ for $${d === 1 ? c : `\\frac{${c}}{${d}}`}$.`,
      `Divide to see how many times the scale length fits: $\\frac{${e}}{${f}} \\div \\frac{${a}}{${b}} = ${mixed(e * b, f * a)}$.`,
      `Each time stands for $${mixed(c, d)}$ ${s.big}: $${mixed(e * b, f * a)} \\times ${mixed(c, d)} = ${right}$ ${s.big}.`,
    ],
  });
}

const MODELS = [
  {
    thing: "a rectangular park",
    model: "model of the park",
    unit: "square meters",
  },
  {
    thing: "the floor of a hall",
    model: "model of the hall",
    unit: "square feet",
  },
  { thing: "a stage", model: "model of the stage", unit: "square feet" },
  { thing: "a sail", model: "model of the sail", unit: "square feet" },
] as const;
function modelArea(r: Random) {
  const s = pick(r, MODELS);
  const [n, d] = pick(r, [
    [1, 5],
    [1, 8],
    [1, 10],
    [1, 12],
    [1, 15],
    [1, 20],
    [2, 5],
    [3, 10],
    [3, 4],
    [2, 3],
  ] as const);
  const area = d * d * r(2, 30);
  const answer = (area * n * n) / (d * d);
  need(area >= 100 && area <= 9000 && answer !== n && answer !== d);
  return numberTask({
    prompt: `The area of ${s.thing} is ${area} ${s.unit}. Each length in a scale ${s.model} is $\\frac{${n}}{${d}}$ of the actual length. What is the area of the ${s.model}, in ${s.unit}?`,
    answer,
    label: `Area (${s.unit})`,
    hint: `An area has two directions. The length is multiplied by $\\frac{${n}}{${d}}$. What about the width?`,
    explanation: [
      `Both directions are multiplied by $\\frac{${n}}{${d}}$. So the area is multiplied by $\\frac{${n}}{${d}} \\times \\frac{${n}}{${d}} = \\frac{${n * n}}{${d * d}}$.`,
      `The area of the model is $\\frac{${n * n}}{${d * d}} \\times ${area} = ${answer}$ ${s.unit}.`,
    ],
  });
}

function possibleEnlargement(r: Random) {
  const larger = r(0, 1) === 1;
  const d = pick(r, [3, 4, 5, 6, 7, 8, 9, 10]);
  const below = r(1, d - 1);
  const above = d + r(1, d - 1);
  need(gcd(below, d) === 1 && gcd(above, d) === 1);
  const names = pick(r, [
    ["ABC", "DEF"],
    ["PQR", "STU"],
    ["JKL", "MNO"],
    ["RST", "XYZ"],
  ] as const);
  const lab = (n: number, e: number) => `$\\frac{${n}}{${e}}$`;
  const [right, other] = larger ? [above, below] : [below, above];
  // A second number on the wrong side of 1, with another denominator.
  const e = pick(r, [3, 4, 5, 6, 7, 8, 9, 10]);
  const more = larger ? r(1, e - 1) : e + r(1, e - 1);
  const f = pick(r, [3, 4, 5, 6, 7, 8, 9, 10]);
  need(e !== d && f !== d && f !== e && gcd(more, e) === 1);
  const word = larger ? "enlargement" : "reduction";
  const why = larger
    ? "is less than 1, so it would make every side shorter"
    : "is more than 1, so it would make every side longer";
  return choiceTask(r, {
    prompt: `Triangle $${names[1]}$ is ${larger ? "an" : "a"} ${word} of triangle $${names[0]}$: the triangles are similar, and each side of triangle $${names[1]}$ is ${larger ? "longer" : "shorter"} than the matching side of triangle $${names[0]}$. Which could be the scale factor from triangle $${names[0]}$ to triangle $${names[1]}$?`,
    correct: lab(right, d),
    keep: true,
    wrong: [
      { label: lab(other, d), feedback: `The number ${lab(other, d)} ${why}.` },
      { label: lab(more, e), feedback: `The number ${lab(more, e)} ${why}.` },
      {
        label: lab(f, f),
        feedback:
          "This fraction equals 1, so every side would keep its length.",
      },
    ],
    hint: `Try each number on a side of length 60. Is the new side ${larger ? "longer" : "shorter"} than 60?`,
    explanation: [
      "Each new side is the old side times the scale factor.",
      `A factor more than 1 makes every side longer. A factor between 0 and 1 makes every side shorter.`,
      `The new triangle is ${larger ? "larger" : "smaller"}, so the factor must be ${larger ? "more" : "less"} than 1. Only ${lab(right, d)} is: compare ${right} with ${d}.`,
    ],
  });
}

function rootFactor(r: Random) {
  const k = pick(r, [2, 3, 5, 6, 7, 10]);
  const c = pick(r, [1, 1, 2, 3]);
  const area = r(3, 30);
  const by = c * c * k;
  const rad = (n: number) => `$${n === 1 ? "" : n}\\sqrt{${k}}$`;
  const factor = `${c === 1 ? "" : c}\\sqrt{${k}}`;
  need(area !== by && area * by < 1500);
  const what = pick(r, ["triangle", "rectangle", "parallelogram", "pentagon"]);
  if (r(0, 1)) {
    // The first area has the root, and the factor is a whole number.
    const m = r(2, 6);
    const n = r(2, 12);
    const old = `${n}\\sqrt{${k}}`;
    need(n !== m && m !== k);
    return choiceTask(r, {
      prompt: `The area of a ${what} is $${old}$ square centimeters. Every side is multiplied by ${m} to make a similar ${what}. What is the area of the new ${what}, in square centimeters?`,
      correct: rad(m * m * n),
      wrong: [
        {
          label: rad(m * n),
          feedback: `This multiplies the area by ${m} once. The area grows in two directions.`,
        },
        {
          label: rad(2 * m * n),
          feedback: `Square the ${m}. Doubling it is not the same.`,
        },
        {
          label: `$${m * m * n * k}$`,
          feedback: `Only the ${m} is squared. The root in the first area stays.`,
        },
        {
          label: `$${n * m * k}$`,
          feedback: `The root in the first area stays, and the ${m} is squared.`,
        },
        {
          label: rad(m * m + n),
          feedback: `Multiply the area by ${m * m}. This adds.`,
        },
        {
          label: `$${n * m}\\sqrt{${m * k}}$`,
          feedback: `The ${m} multiplies the area twice. It does not go under the root.`,
        },
      ],
      hint: `When every side is multiplied by ${m}, the area is multiplied by ${m} twice. What happens to the ${n} in $${old}$?`,
      explanation: [
        "When every length is multiplied by a factor, the area is multiplied by the square of the factor.",
        `$${m}^2 = ${m * m}$, so the new area is $${m * m} \\times ${old}$.`,
        `Multiply the whole numbers: $${m * m} \\times ${n} = ${m * m * n}$. The root stays. The new area is ${rad(m * m * n)} square centimeters.`,
      ],
    });
  }
  return choiceTask(r, {
    prompt: `The area of a ${what} is ${area} square centimeters. Every side is multiplied by $${factor}$ to make a similar ${what}. What is the area of the new ${what}, in square centimeters?`,
    correct: `$${area * by}$`,
    wrong: [
      {
        label: rad(area * c),
        feedback: `This multiplies the area by $${factor}$ once. The area grows in two directions.`,
      },
      {
        label: `$${area * by * by}$`,
        feedback: `$(${factor})^2$ is ${by}. This squares ${by} again.`,
      },
      {
        label: `$${2 * area * by}$`,
        feedback: `$(${factor})^2 = ${by}$, not ${2 * by}.`,
      },
      {
        label: rad(2 * area * c),
        feedback: "Square the factor. Doubling it is not the same.",
      },
      {
        label: rad(area * by),
        feedback: `$\\sqrt{${k}} \\times \\sqrt{${k}} = ${k}$, so no root is left.`,
      },
      {
        label: `$${area + by}$`,
        feedback: `The area is multiplied by ${by}. It is not added.`,
      },
      {
        label: `$${area * (by + 1)}$`,
        feedback: `This adds the old area to the new one.`,
      },
      ...(c > 1
        ? [
            {
              label: `$${area * c * k}$`,
              feedback: `Square the ${c} too: $(${factor})^2 = ${c * c} \\times ${k}$.`,
            },
          ]
        : []),
    ],
    hint: `When every side is multiplied by a number, the area is multiplied by that number twice. What is $${factor} \\times ${factor}$?`,
    explanation: [
      `When every length is multiplied by a factor, the area is multiplied by the square of the factor.`,
      `$(${factor})^2 = ${c > 1 ? `${c * c} \\times ${k} = ` : ""}${by}$.`,
      `The new area is $${by} \\times ${area} = ${area * by}$ square centimeters.`,
    ],
  });
}

const JOBS = [
  { what: "seed", unit: "grams of seed", a: "bed", b: "beds" },
  { what: "paint", unit: "milliliters of paint", a: "panel", b: "panels" },
  { what: "fabric dye", unit: "milliliters of dye", a: "cloth", b: "cloths" },
  { what: "tile glue", unit: "grams of glue", a: "patio", b: "patios" },
] as const;
function splitByArea(r: Random) {
  const s = pick(r, JOBS);
  const [p, q] = pick(r, [
    [2, 1],
    [3, 1],
    [4, 1],
    [5, 1],
    [3, 2],
    [4, 3],
    [5, 2],
    [5, 3],
  ] as const);
  const unit = r(3, 40);
  const total = unit * (p * p + q * q);
  const large = r(0, 1) === 1;
  const answer = unit * (large ? p * p : q * q);
  need(total <= 2000 && answer !== p && answer !== q);
  return numberTask({
    prompt: `Two square ${s.b} get the same amount of ${s.what} for each square meter. Each side of the larger ${s.a} is $${q === 1 ? p : `\\frac{${p}}{${q}}`}$ times as long as a side of the smaller ${s.a}. Together they take ${total} ${s.unit}. How many ${s.unit} does the ${large ? "larger" : "smaller"} ${s.a} take?`,
    answer,
    label: `Amount (${s.unit})`,
    hint: `The amount goes with the area. If a side is $${q === 1 ? p : `\\frac{${p}}{${q}}`}$ times as long, how many times as large is the area?`,
    explanation: [
      `The sides are in the ratio ${p} to ${q}, so the areas are in the ratio $${p}^2$ to $${q}^2$, which is ${p * p} to ${q * q}.`,
      `The ${total} ${s.unit} make $${p * p} + ${q * q} = ${p * p + q * q}$ equal parts. One part is $${total} \\div ${p * p + q * q} = ${unit}$.`,
      `The ${large ? "larger" : "smaller"} ${s.a} takes ${large ? p * p : q * q} parts: $${large ? p * p : q * q} \\times ${unit} = ${answer}$ ${s.unit}.`,
    ],
  });
}

function lettered(r: Random) {
  const v = pick(r, ["n", "k", "a", "w"]);
  const small = r(2, 12);
  const [p, q] = pick(r, [
    [2, 1],
    [3, 1],
    [4, 1],
    [5, 1],
    [7, 1],
    [9, 1],
    [11, 1],
    [12, 1],
    [3, 2],
    [5, 2],
    [5, 3],
    [4, 3],
  ] as const);
  need(small % q === 0);
  const big = (small * p) / q;
  const ask = r(0, 1) === 1;
  const [from, to] = ask ? [p, q] : [q, p];
  const names = r(0, 1) ? ["A", "B"] : ["B", "A"];
  const frac = (n: number, d: number) => {
    const g = gcd(n, d);
    return d === g ? `$${n / g}$` : `$\\frac{${n / g}}{${d / g}}$`;
  };
  // How many times the area of `names[0]` is the area of `names[1]`?
  const [first, second] = ask ? [big, small] : [small, big];
  return choiceTask(r, {
    prompt: `Circle $${names[0]}$ has a radius of $${first}${v}$ and circle $${names[1]}$ has a radius of $${second}${v}$, where $${v} > 0$. The area of circle $${names[1]}$ is how many times the area of circle $${names[0]}$?`,
    correct: frac(to * to, from * from),
    wrong: [
      {
        label: frac(to, from),
        feedback:
          "This compares the radii. An area uses the radius twice, so square this number.",
      },
      {
        label: frac(from * from, to * to),
        feedback: `This compares the other way: circle $${names[0]}$ to circle $${names[1]}$.`,
      },
      {
        label: frac(2 * to, from),
        feedback: "Square the ratio of the radii. Do not double it.",
      },
      {
        label: frac(from, to),
        feedback: `This compares radii, and the other way round.`,
      },
      {
        label: frac(to * to, from),
        feedback: "Square both numbers of the ratio.",
      },
      {
        label: frac(to ** 3, from ** 3),
        feedback: "An area uses the radius twice, not three times.",
      },
      {
        label: `$${Math.abs(big - small) ** 2}$`,
        feedback: "Divide the radii to compare them. This subtracts.",
      },
    ],
    hint: `The area of a circle is $\\pi$ times the radius squared. Write both areas, with $(${first}${v})^2$ and $(${second}${v})^2$, and divide.`,
    explanation: [
      `Circle $${names[0]}$ has area $\\pi(${first}${v})^2 = ${first * first}\\pi ${v}^2$. Circle $${names[1]}$ has area $\\pi(${second}${v})^2 = ${second * second}\\pi ${v}^2$.`,
      `Divide the second by the first. The $\\pi ${v}^2$ cancels: $\\frac{${second * second}}{${first * first}}$${gcd(first, second) > 1 ? `, which is ${frac(to * to, from * from)}` : ""}.`,
      `This is the square of the ratio of the radii, ${frac(to, from)}.`,
    ],
  });
}

export const scaleTasks: Record<string, TestGapEntry> = {
  "scale-drawing": {
    since: 2,
    tasks: ["mixed-number-scale", "scale-model-area"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "mixed-number-scale" ? mixedScale : modelArea),
  },
  "dilation-scale-factor": {
    since: 3,
    tasks: ["possible-scale-factor"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, possibleEnlargement),
  },
  "similar-triangle-side": {
    since: 3,
    tasks: ["root-scale-area", "split-by-area"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "root-scale-area" ? rootFactor : splitByArea),
  },
  "circle-dilation-scaling": {
    since: 2,
    tasks: ["lettered-radii-area"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, lettered),
  },
};
