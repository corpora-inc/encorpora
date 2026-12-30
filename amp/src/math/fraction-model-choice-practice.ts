import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { problemOf, type Candidate } from "./figure-choice-practice";
import { random, type Random } from "./distribution-practice";
import { scene } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import { chooseAxes, defineAxis } from "./variation/axes";

/**
 * Choose the picture of a fraction: an area model, a set, a strip equal to
 * a stated fraction, or a group equal to a drawn group.
 */

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const need = (ok: boolean) => {
  if (!ok) throw new Error("Need three retries");
};
const pick = <T>(r: Random, items: readonly T[]): T =>
  items[r(0, items.length - 1)]!;

const CARD = { width: 280, maxHeight: 180 } as const;

export const fractionModelChoiceTemplate: TemplateMetadata = {
  id: "fraction-model-choice",
  version: 1,
  requiredResponseCapability: "figure-choice-v1",
  requiredFigureCapability: "scenes-v1",
  title: "Choose the picture of a fraction",
  skillId: "fraction-model",
  gradeBand: "3–5",
  // The strip and the group need an equivalent fraction, later in grade 3.
  difficultyOffset: 0.5,
  description:
    "Choose the drawing that shades a stated fraction of a shape, a stated fraction of a set, the same amount as a stated fraction, or a group equivalent to a drawn group.",
};

const kinds = ["area", "set", "strip", "group"] as const;
const axes = { kind: defineAxis("kind", kinds) };
type Kind = (typeof kinds)[number];

function build(elements: Element[]): Scene {
  return scene(...elements).build(CARD);
}

function equalParts(
  parts: number,
  shaded: number,
  prefix: string,
): Element[] {
  const piece = 6 / parts;
  const out: Element[] = [];
  for (let i = 0; i < parts; i++)
    out.push({
      type: "rect",
      id: `${prefix}${i}`,
      at: [i * piece, 0.3],
      size: [piece * 0.9, 1.4],
      fill: i < shaded ? "accent-fill" : "paper",
      stroke: "ink",
      width: 2,
    });
  return out;
}

function wedge(parts: number, index: number, shaded: boolean): Element[] {
  const sweep = 360 / parts;
  const from = index * sweep - 90;
  return [
    {
      type: "arc",
      id: `w${index}`,
      center: [1.8, 1.2],
      r: 1.05,
      from,
      to: from + sweep,
      fill: shaded ? "accent-fill" : "paper",
      stroke: "ink",
      width: 1.5,
    },
  ];
}

function circleParts(parts: number, shaded: number): Element[] {
  const pieces = Array.from({ length: parts }, (_, i) =>
    wedge(parts, i, i < shaded),
  ).flat();
  pieces.push({
    type: "circle",
    id: "rim",
    center: [1.8, 1.2],
    r: 1.05,
    fill: "none",
    stroke: "ink",
    width: 2,
  });
  return pieces;
}

function unequalParts(parts: number, shaded: number): Element[] {
  const widths = Array.from({ length: parts }, (_, i) => (i === parts - 1 ? 3 : 1));
  const unit = 6 / widths.reduce((s, w) => s + w, 0);
  const out: Element[] = [];
  let x = 0;
  for (let i = 0; i < parts; i++) {
    const w = widths[i]! * unit;
    out.push({
      type: "rect",
      id: `u${i}`,
      at: [x, 0.3],
      size: [w * 0.94, 1.4],
      fill: i < shaded ? "accent-fill" : "paper",
      stroke: "ink",
      width: 2,
    });
    x += w;
  }
  return out;
}

/** Shaded share of a picture, as a reduced fraction. Unequal parts use width. */
export function pictureShare(picture: Scene): { n: number; d: number } {
  const rects = picture.elements.filter(
    (e): e is Extract<Element, { type: "rect" }> =>
      e.type === "rect" && /^[peu]/.test(e.id ?? ""),
  );
  if (rects.length) {
    const width = (e: Extract<Element, { type: "rect" }>) =>
      Math.round(e.size[0] * 1000);
    const shaded = rects
      .filter((e) => e.fill === "accent-fill")
      .reduce((s, e) => s + width(e), 0);
    const total = rects.reduce((s, e) => s + width(e), 0);
    const g = gcd(shaded, total) || 1;
    return { n: shaded / g, d: total / g };
  }
  const arcs = picture.elements.filter((e) => e.type === "arc");
  if (arcs.length) {
    const shaded = arcs.filter((e) => e.fill === "accent-fill").length;
    const g = gcd(shaded, arcs.length) || 1;
    return { n: shaded / g, d: arcs.length / g };
  }
  const stars = picture.elements.filter((e) => (e.id ?? "").startsWith("star")).length;
  const disks = picture.elements.filter((e) => (e.id ?? "").startsWith("disk")).length;
  const marks = picture.elements.filter((e) => (e.id ?? "").startsWith("mark")).length;
  const heads = picture.elements.filter((e) => (e.id ?? "").startsWith("head")).length;
  if (stars + disks > 0) {
    const g = gcd(stars, stars + disks) || 1;
    return { n: stars / g, d: (stars + disks) / g };
  }
  const g = gcd(marks, marks + heads) || 1;
  return { n: marks / g, d: (marks + heads) / g };
}

const same = (a: { n: number; d: number }, b: { n: number; d: number }) =>
  a.n * b.d === b.n * a.d;

type Built = {
  prompt: string;
  correct: Candidate;
  distractors: Candidate[];
  hint: string;
  steps: string[];
  figure?: Scene;
};

function area(r: Random): Built {
  const b = pick(r, [2, 3, 4, 5, 6, 8]);
  let a = r(1, b - 1);
  if (2 * a === b) a = a === 1 ? 2 : a - 1;
  need(2 * a !== b && a >= 1 && a < b);
  const circle = r(0, 1) === 0;
  const shape = circle ? "circle" : "rectangle";
  const target = { n: a, d: b };
  const equalScene = circle
    ? build(circleParts(b, a))
    : build(equalParts(b, a, "p"));
  const complementScene = circle
    ? build(circleParts(b, b - a))
    : build(equalParts(b, b - a, "p"));
  const extraScene = circle
    ? build(circleParts(a + b, a))
    : build(equalParts(a + b, a, "p"));
  const uneven = build(unequalParts(b, a));
  const share = (s: Scene) => pictureShare(s);
  need(!same(share(uneven), target));
  need(!same(share(complementScene), target));
  need(!same(share(extraScene), target));
  need(same(share(equalScene), target));
  const word = (count: number, parts: number, equal: boolean) =>
    `A ${shape} divided into ${parts} ${equal ? "equal parts" : "parts of different widths"}, with ${count} ${count === 1 ? "part" : "parts"} shaded.`;
  return {
    prompt: `Which picture shows $\\frac{${a}}{${b}}$ of the shape shaded?`,
    hint: `The denominator ${b} is the number of equal parts in the whole. Count the shaded parts.`,
    steps: [
      `The denominator ${b} counts the equal parts in the whole.`,
      `The numerator ${a} is the number of shaded parts.`,
      `The picture with ${a} shaded ${equalWord(a)} out of ${b} equal parts shows $\\frac{${a}}{${b}}$.`,
    ],
    correct: {
      description: word(a, b, true),
      scene: equalScene,
    },
    distractors: [
      {
        description: word(a, b, false),
        scene: uneven,
        feedback: () =>
          "Those parts are not equal. A fraction counts equal parts of the whole.",
      },
      {
        description: word(b - a, b, true),
        scene: complementScene,
        feedback: () =>
          `That shades the other ${b - a} ${b - a === 1 ? "part" : "parts"}, not the ${a} the numerator names.`,
      },
      {
        description: word(a, a + b, true),
        scene: extraScene,
        feedback: () =>
          `That uses ${a + b} parts. The denominator is ${b}, not the numerator added to the denominator.`,
      },
    ],
  };
}

function equalWord(n: number) {
  return n === 1 ? "part" : "parts";
}

function star(cx: number, cy: number, i: number): Element {
  const points: [number, number][] = [];
  for (let k = 0; k < 10; k++) {
    const rad = k % 2 === 0 ? 0.34 : 0.14;
    const ang = -Math.PI / 2 + (k * Math.PI) / 5;
    points.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]);
  }
  return {
    type: "polygon",
    id: `star${i}`,
    points,
    fill: "accent-fill",
    stroke: "ink",
    width: 1.5,
  };
}

function disk(cx: number, cy: number, i: number): Element {
  return {
    type: "circle",
    id: `disk${i}`,
    center: [cx, cy],
    r: 0.28,
    fill: "paper",
    stroke: "ink",
    width: 2,
  };
}

function groupScene(stars: number, circles: number): Scene {
  const total = stars + circles;
  const cols = Math.min(6, total);
  const elements: Element[] = [];
  for (let i = 0; i < total; i++) {
    const x = (i % cols) * 0.9 + 0.4;
    const y = 1.5 - Math.floor(i / cols) * 0.9;
    elements.push(i < stars ? star(x, y, i) : disk(x, y, i));
  }
  return build(elements);
}

function setChoice(r: Random): Built {
  const size = r(4, 10);
  let a = r(1, size - 1);
  if (2 * a === size) a = a === 1 ? 2 : 1;
  need(2 * a !== size);
  const partTotal = a + size;
  need(partTotal <= 16);
  const misOthers = size + 1 - a === size ? size + 2 - a : size + 1 - a;
  const scenes = {
    right: groupScene(a, size - a),
    swapped: groupScene(size - a, a),
    extra: groupScene(a, size),
    mis: groupScene(a, misOthers),
  };
  const target = { n: a, d: size };
  need(same(pictureShare(scenes.right), target));
  need(!same(pictureShare(scenes.swapped), target));
  need(!same(pictureShare(scenes.extra), target));
  need(!same(pictureShare(scenes.mis), target));
  const say = (stars: number, circles: number) =>
    `${stars} ${stars === 1 ? "star" : "stars"} and ${circles} ${circles === 1 ? "circle" : "circles"}.`;
  return {
    prompt: `In which group are $\\frac{${a}}{${size}}$ of the shapes stars?`,
    hint: `The denominator ${size} is the number of shapes in the group. Count the stars.`,
    steps: [
      `A group of ${size} shapes has the denominator ${size}.`,
      a === 1 ? `1 of those shapes is a star.` : `${a} of those shapes are stars.`,
      `That group is $\\frac{${a}}{${size}}$ stars.`,
    ],
    correct: { description: say(a, size - a), scene: scenes.right },
    distractors: [
      {
        description: say(size - a, a),
        scene: scenes.swapped,
        feedback: () =>
          `That counts the circles as the numerator. $\\frac{${a}}{${size}}$ counts the stars.`,
      },
      {
        description: say(a, size),
        scene: scenes.extra,
        feedback: () =>
          `That is ${a} ${a === 1 ? "star" : "stars"} out of ${a + size} shapes. The extra shapes were added to the whole.`,
      },
      {
        description: say(a, misOthers),
        scene: scenes.mis,
        feedback: () =>
          `That group has ${a + misOthers} shapes. The denominator ${size} means the whole group has ${size} shapes.`,
      },
    ] satisfies Candidate[],
  };
}

function stripBar(parts: number, shaded: number): Scene {
  return build(equalParts(parts, shaded, "p"));
}

function stripChoice(r: Random): Built {
  const q = pick(r, [4, 6, 8, 10, 12]);
  const p = r(2, q - 1);
  const g = gcd(p, q);
  const low = { n: p / g, d: q / g };
  const answer = g > 1 ? low : { n: p * 2, d: q * 2 };
  need(answer.d <= 12 && answer.d !== q);
  const largerDen = q + (q <= 8 ? 2 : -2);
  const halfTop = Math.max(1, Math.floor(p / 2));
  const shifted = { n: p - 1, d: q - 2 };
  const distractors = [
    { n: p, d: largerDen },
    { n: halfTop, d: q },
    shifted,
  ];
  const target = { n: p, d: q };
  need(distractors.every((f) => f.n >= 1 && f.d > f.n && f.d <= 12));
  need(new Set(distractors.map((f) => `${f.n}/${f.d}`)).size === 3);
  need(distractors.every((f) => !same(f, target) && !same(f, answer)));
  need(same(answer, target));
  const say = (n: number, d: number) =>
    `A strip divided into ${d} equal parts, with ${n} ${n === 1 ? "part" : "parts"} shaded.`;
  const option = (n: number, d: number, feedback?: string): Candidate => ({
    description: say(n, d),
    scene: stripBar(d, n),
    ...(feedback ? { feedback: () => feedback } : {}),
  });
  return {
    prompt: `Which strip has the same amount shaded as $\\frac{${p}}{${q}}$?`,
    hint: `Write $\\frac{${p}}{${q}}$ in other equal parts. The strip's shaded count and its equal parts must name that same amount.`,
    steps: [
      `$\\frac{${p}}{${q}}$ is the shaded amount to match.`,
      answer.d < q
        ? `Each group of ${q / answer.d} of those parts is one larger part, so the same amount is $\\frac{${answer.n}}{${answer.d}}$.`
        : `Each part splits into ${answer.d / q} smaller equal parts, so the same amount is $\\frac{${answer.n}}{${answer.d}}$.`,
      `The matching strip shades ${answer.n} of ${answer.d} equal parts.`,
    ],
    correct: option(answer.n, answer.d),
    distractors: [
      option(
        p,
        largerDen,
        `That keeps the numerator ${p} and changes the denominator. The pieces are a different size.`,
      ),
      option(
        halfTop,
        q,
        `That keeps the ${q} equal parts but shades ${halfTop}, not ${p}.`,
      ),
      option(
        shifted.n,
        shifted.d,
        `Subtracting from the top and the bottom does not keep the same amount.`,
      ),
    ],
  };
}

function triangle(x: number, y: number, i: number, shaded: boolean): Element {
  return {
    type: "polygon",
    id: shaded ? `mark${i}` : `head${i}`,
    points: [
      [x, y],
      [x + 0.7, y],
      [x + 0.35, y + 0.62],
    ],
    fill: shaded ? "accent-fill" : "paper",
    stroke: "ink",
    width: 1.5,
  };
}

function arrow(x: number, y: number, i: number, shaded: boolean): Element {
  const id = shaded ? `mark${i}` : `head${i}`;
  return {
    type: "polygon",
    id,
    points: [
      [x, y + 0.18],
      [x + 0.45, y + 0.18],
      [x + 0.45, y],
      [x + 0.75, y + 0.32],
      [x + 0.45, y + 0.64],
      [x + 0.45, y + 0.46],
      [x, y + 0.46],
    ],
    fill: shaded ? "accent-fill" : "paper",
    stroke: "ink",
    width: 1.5,
  };
}

function rowOf(
  count: number,
  shaded: number,
  draw: (x: number, y: number, i: number, shaded: boolean) => Element,
): Scene {
  const cols = Math.min(6, count);
  const elements: Element[] = [];
  for (let i = 0; i < count; i++) {
    const x = (i % cols) * 0.95 + 0.1;
    const y = 1.35 - Math.floor(i / cols) * 0.85;
    elements.push(draw(x, y, i, i < shaded));
  }
  return build(elements);
}

function groupChoice(r: Random): Built {
  const factor = pick(r, [2, 3, 4]);
  const unitN = r(1, 3);
  const unitD = unitN + r(1, 3);
  const m = unitD * factor;
  const s = unitN * factor;
  need(m <= 12 && s < m && gcd(s, m) > 1);
  const scales = [2, 3, 4].map((k) => unitD * k).filter((size) => size !== m && size <= 12);
  need(scales.length >= 1);
  const m2 = pick(r, scales);
  const s2 = (unitN * m2) / unitD;
  need(Number.isInteger(s2) && s2 >= 1 && s2 < m2);
  const k = r(1, 3);
  const added = { n: s + k, d: m + k };
  const sameCount = { n: s, d: m2 };
  const target = { n: s, d: m };
  // When half is shaded, the other part is the same share; the wrong group
  // then keeps the triangles' unshaded count instead.
  const half = 2 * s === m;
  const complement = half
    ? { n: m2 - (m - s), d: m2 }
    : { n: m - s, d: m };
  const answer = { n: s2, d: m2 };
  need(complement.n >= 1 && complement.n < complement.d);
  need(!same(sameCount, target) && !same(complement, target) && !same(added, target));
  need(same(answer, target));
  need(added.n < added.d && added.d <= 12);
  const say = (n: number, d: number, shape: string) =>
    `${n} of ${d} ${shape} shaded.`;
  const arrows = (n: number, d: number) => rowOf(d, n, arrow);
  return {
    prompt: `The triangles show a shaded fraction. Which group of arrows has the same fraction shaded?`,
    figure: rowOf(m, s, triangle),
    hint: `Count the shaded triangles and all the triangles. Find the arrow group with that same share, even if the group is a different size.`,
    steps: [
      `The triangles shade ${s} out of ${m}, which is $\\frac{${s}}{${m}}$.`,
      `$\\frac{${s}}{${m}}$ is the same amount as $\\frac{${answer.n}}{${answer.d}}$.`,
      `The matching arrows shade ${answer.n} out of ${answer.d}.`,
    ],
    correct: {
      description: say(answer.n, answer.d, "arrows"),
      scene: arrows(answer.n, answer.d),
    },
    distractors: [
      {
        description: say(sameCount.n, sameCount.d, "arrows"),
        scene: arrows(sameCount.n, sameCount.d),
        feedback: () =>
          `That copies the shaded count ${s} into a group of ${m2}. The share changes.`,
      },
      {
        description: say(complement.n, complement.d, "arrows"),
        scene: arrows(complement.n, complement.d),
        feedback: () =>
          half
            ? `That keeps ${m - s} unshaded, as the triangles do, in a group of ${m2}. The share changes.`
            : `That shades the other part of the same-size group, $\\frac{${complement.n}}{${complement.d}}$.`,
      },
      {
        description: say(added.n, added.d, "arrows"),
        scene: arrows(added.n, added.d),
        feedback: () =>
          `Adding ${k} to the shaded count and to the group does not keep the same fraction.`,
      },
    ] satisfies Candidate[],
  };
}

function attempt(kind: Kind, seed: string): GeneratedProblem {
  const r = random(fractionModelChoiceTemplate.id, seed);
  let last = "";
  for (let i = 0; i < 40; i++)
    try {
      const made =
        kind === "area"
          ? area(r)
          : kind === "set"
            ? setChoice(r)
            : kind === "strip"
              ? stripChoice(r)
              : groupChoice(r);
      const problem = problemOf(fractionModelChoiceTemplate, seed, r, {
        prompt: made.prompt,
        label: "Choose the picture",
        noun: "Picture",
        ...(made.figure
          ? { figure: { kind: "scene" as const, scene: made.figure } }
          : {}),
        correct: made.correct,
        distractors: made.distractors,
        hint: made.hint,
        explanation: (name) => [...made.steps, `${name} is the matching picture.`],
        walkthrough: made.correct.scene,
      });
      const options =
        problem.public.response.kind === "figure-choice"
          ? problem.public.response.options
          : [];
      const shares = options.map((o) => pictureShare(o.scene));
      const keyed = options.find((o) => o.id === problem.answer)!;
      const target = pictureShare(keyed.scene);
      const hits = shares.filter((s) => same(s, target));
      need(hits.length === 1);
      if (made.figure) need(same(pictureShare(made.figure), target));
      return problem;
    } catch (error) {
      if (
        !(error instanceof Error) ||
        (!error.message.startsWith("Need") &&
          !error.message.includes("distinct figures"))
      )
        throw error;
      last = error.message;
    }
  throw new Error(`fraction-model-choice ${kind}: ${last}`);
}

export function generateFractionModelChoice(
  _templateId: string,
  seed: string,
): GeneratedProblem {
  const kind = chooseAxes(fractionModelChoiceTemplate.id, seed, axes).kind;
  const problem = attempt(kind, seed);
  return {
    ...problem,
    public: {
      ...problem.public,
      id: createHash("sha256")
        .update(JSON.stringify([fractionModelChoiceTemplate.id, 1, seed]))
        .digest("hex"),
    },
    variant: { id: kind, axes: { kind } },
  };
}

export const fractionModelChoiceTemplates = [fractionModelChoiceTemplate] as const;
