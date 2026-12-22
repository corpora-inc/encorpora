import {
  complexCircle,
  complexMidpoint,
  circleReading,
  displacement,
  conic,
} from "./trig-walkthroughs";
import { withArticle } from "./agreement";
import { createHash } from "node:crypto";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { clauseFamily } from "./clause-family";
import { assemble, random, type Random } from "./distribution-practice";
import { graph, scene as composeScene } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import { generatingVersion, walkthroughSince } from "./variation/axes";

/**
 * Complex plane, polar coordinates, parametric motion and conics. Each template
 * is a deliberately varied single-choice family; the case model is private and
 * only the prompt and shuffled labels reach the learner.
 */
const meta = (
  id: string,
  title: string,
  skillId: string,
  difficultyOffset: number,
  description: string,
  figure = false,
  version = 1,
): TemplateMetadata => ({
  id,
  version,
  ...(version > 1 ? { reprintsFrom: 1 as const } : {}),
  title,
  skillId,
  gradeBand: "9–12",
  difficultyOffset,
  requiredResponseCapability: "single-choice-v1",
  ...(figure ? { requiredFigureCapability: "scenes-v1" as const } : {}),
  description,
});

export const complexConicsTemplates: readonly TemplateMetadata[] = [
  meta(
    "complex-plane-forms",
    "Complex plane, modulus and polar form",
    "complex-plane",
    0.5,
    "Read a point as $a+bi$, find a modulus, add as vectors, and convert between $a+bi$ and $r(\\cos\\theta+i\\sin\\theta)$ for special angles.",
    true,
    2,
  ),
  meta(
    "complex-conjugate-division",
    "Conjugates and complex division",
    "complex-conjugates",
    0.6,
    "Use the conjugate: write $z\\bar{z}=|z|^2$, find conjugates, and divide complex numbers into exact standard form.",
  ),
  meta(
    "complex-distance-midpoint",
    "Distance and midpoint of complex numbers",
    "complex-distance",
    0.45,
    "Find |z − w|, the midpoint (z + w)/2, a missing endpoint, and the circle |z − w| = r.",
    false,
    2,
  ),
  meta(
    "complex-quadratic-factors",
    "Factor and solve over the complex numbers",
    "complex-factorization",
    0.55,
    "Factor $x^2+k^2$ as $(x+ki)(x-ki)$, solve quadratics with negative discriminant in $a\\pm bi$ form, and rebuild a quadratic from conjugate roots.",
  ),
  {
    ...meta(
      "polynomial-root-count",
      "Count the roots of a polynomial",
      "fundamental-theorem-algebra",
      0.7,
      "Count complex roots with multiplicity from degree, and use conjugate pairs to bound or locate nonreal roots of real polynomials. A quadratic is shown in all three discriminant cases.",
    ),
    version: 2,
    reprintsFrom: 1,
  },
  meta(
    "polar-cartesian-conversion",
    "Polar and Cartesian coordinates",
    "polar-coordinates",
    0.5,
    "Convert between polar and Cartesian coordinates at special angles, including negative $r$, and recognize equivalent polar names.",
  ),
  meta(
    "parametric-linear-motion",
    "Linear parametric motion",
    "parametric-models",
    0.55,
    "Evaluate position from $x(t)$, $y(t)$, eliminate the parameter, find speed and timing, and read direction from signs.",
  ),
  meta(
    "conic-standard-form",
    "Conic sections from equations",
    "conic-sections",
    0.6,
    "Identify circles, ellipses, parabolas and hyperbolas from equations, read centers and vertices, and complete squares in general form.",
  ),
  meta(
    "parabola-focus-directrix",
    "Parabolas from focus and directrix",
    "parabola-locus",
    0.6,
    "Use the vertex as the midpoint of focus and directrix, the distance $p$, and $(x - h)^2 = 4p(y - k)$ in both directions.",
  ),
];
const byId = new Map(complexConicsTemplates.map((t) => [t.id, t]));

// ---------------------------------------------------------------- formatting
type Term = { neg: boolean; body: string };
const T = (neg: boolean, body: string): Term => ({ neg, body });
const isZero = (t: Term) => t.body === "0";
const tInt = (n: number): Term => T(n < 0, String(Math.abs(n)));
const signed = (t: Term) => (t.neg && !isZero(t) ? "-" : "") + t.body;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
/** Reduced fraction n/d as a term (d may be negative). */
function tFrac(n: number, d: number): Term {
  const g = gcd(n, d) || 1;
  let [a, b] = [n / g, d / g];
  if (b < 0) [a, b] = [-a, -b];
  return T(
    a < 0,
    b === 1 ? String(Math.abs(a)) : `\\frac{${Math.abs(a)}}{${b}}`,
  );
}
/** m·√rad (rad = 1 means a plain integer). */
function tRad(m: number, rad: number): Term {
  if (m === 0) return T(false, "0");
  const a = Math.abs(m);
  const body =
    rad === 1 ? String(a) : a === 1 ? `\\sqrt{${rad}}` : `${a}\\sqrt{${rad}}`;
  return T(m < 0, body);
}
function simplifyRoot(n: number) {
  let k = 1;
  let m = n;
  for (let f = 2; f * f <= m; f++)
    while (m % (f * f) === 0) {
      m /= f * f;
      k *= f;
    }
  return { k, m };
}
/** Positive √n in simplest radical form, as a term. */
function sqrtTerm(n: number): Term {
  const { k, m } = simplifyRoot(n);
  return tRad(k, m);
}
const sqrtTex = (n: number) => signed(sqrtTerm(n));
/** a + bi from real and imaginary terms (b's magnitude is the coefficient of i). */
function cx(re: Term, im: Term): string {
  const imag = (t: Term) => (t.body === "1" ? "i" : `${t.body}i`);
  if (isZero(im)) return signed(re);
  if (isZero(re)) return (im.neg ? "-" : "") + imag(im);
  return `${signed(re)} ${im.neg ? "-" : "+"} ${imag(im)}`;
}
const cxInt = (a: number, b: number) => cx(tInt(a), tInt(b));
const pt = (x: Term | number, y: Term | number) =>
  `(${signed(typeof x === "number" ? tInt(x) : x)}, ${signed(typeof y === "number" ? tInt(y) : y)})`;
const M = (s: string) => `$${s}$`;
/** Plain meanings repeated at first use in every explanation. */
const COMPLEX =
  "A complex number $a+bi$ has a real part $a$ and an imaginary part $b$. The letter $i$ stands for the number whose square is $-1$: $i^2=-1$.";
const PLANE =
  "In the complex plane, the real part is the horizontal coordinate and the imaginary part is the vertical coordinate.";
const CONJUGATE =
  "The conjugate of $c+di$ is $c-di$: the same number with the sign of the imaginary part reversed.";
const POLAR =
  "Polar coordinates $(r,\\theta)$ name a point by its distance $r$ from the origin and its angle $\\theta$, measured counterclockwise from the positive $x$-axis.";
const PARAMETRIC =
  'Parametric equations give each coordinate as its own function of time $t$: $x(t)$, read "$x$ of $t$", is the $x$-coordinate at time $t$, and likewise $y(t)$.';
const CONIC =
  "A conic section is a curve made by slicing a cone: a circle, an ellipse (an oval), a parabola (a U-shaped curve) or a hyperbola (two opposite curves).";
const PARABOLA =
  "A parabola is every point that is the same distance from a fixed point, the focus, and a fixed line, the directrix. The vertex, its turning point, is halfway between them.";
const PARABOLA_FORM =
  "In $(x-h)^2=4p(y-k)$, the vertex is $(h,k)$ and $p$ is the signed distance from the vertex to the focus.";
const MODULUS =
  "The modulus $|z|$ is the distance from $z$ to 0 in the complex plane.";
const shift = (v: string, h: number) =>
  h === 0 ? v : `${v}${h > 0 ? "-" : "+"}${Math.abs(h)}`;
const sq = (v: string, h: number) =>
  h === 0 ? `${v}^2` : `(${shift(v, h)})^2`;
/** c0 + c1·v, constant first: "2+3t", "-1-t", "3t". */
function constFirst(c0: number, c1: number, v: string) {
  const lin = `${Math.abs(c1) === 1 ? "" : Math.abs(c1)}${v}`;
  if (c0 === 0) return `${c1 < 0 ? "-" : ""}${lin}`;
  return `${c0}${c1 < 0 ? "-" : "+"}${lin}`;
}
/** x^2 + bx + c as TeX. */
function monic(b: number, c: number) {
  return `x^2${b === 0 ? "" : `${b < 0 ? "-" : "+"}${Math.abs(b) === 1 ? "" : Math.abs(b)}x`}${c === 0 ? "" : `${c < 0 ? "-" : "+"}${Math.abs(c)}`}`;
}
const piTex = (deg: number) => {
  const d = deg;
  if (d === 0) return "0";
  const g = gcd(d, 180);
  const [n, m] = [d / g, 180 / g];
  if (m === 1) return n === 1 ? "\\pi" : `${n}\\pi`;
  return n === 1 ? `\\frac{\\pi}{${m}}` : `\\frac{${n}\\pi}{${m}}`;
};
const polarTex = (r: number, deg: number) =>
  `${r}(\\cos ${piTex(deg)}+i\\sin ${piTex(deg)})`;
const pick = <T>(r: Random, items: readonly T[]) =>
  items[r(0, items.length - 1)]!;
const nonzero = (r: Random, max: number) => r(1, max) * (r(0, 1) ? 1 : -1);
const mod360 = (d: number) => ((d % 360) + 360) % 360;

// --------------------------------------------------------------- trig values
type RR = { k: number; rad: number }; // k/2 · √rad
const REF: Record<number, [RR, RR]> = {
  0: [
    { k: 2, rad: 1 },
    { k: 0, rad: 1 },
  ],
  30: [
    { k: 1, rad: 3 },
    { k: 1, rad: 1 },
  ],
  45: [
    { k: 1, rad: 2 },
    { k: 1, rad: 2 },
  ],
  60: [
    { k: 1, rad: 1 },
    { k: 1, rad: 3 },
  ],
  90: [
    { k: 0, rad: 1 },
    { k: 2, rad: 1 },
  ],
};
function trig(deg: number) {
  const d = mod360(deg);
  const rho = d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
  const [c, s] = REF[rho]!;
  const cs = d > 90 && d < 270 ? -1 : 1;
  const ss = d > 180 ? -1 : 1;
  return { c: { k: c.k * cs, rad: c.rad }, s: { k: s.k * ss, rad: s.rad } };
}
/** cos or sin value k/2·√rad as TeX. */
function trigTex({ k, rad }: RR) {
  if (k === 0) return "0";
  const s = k < 0 ? "-" : "";
  const a = Math.abs(k);
  if (rad === 1) return a === 2 ? `${s}1` : `${s}\\frac{1}{2}`;
  return `${s}\\frac{\\sqrt{${rad}}}{2}`;
}
const scaled = (r: number, t: RR) => tRad(t.k * (r / 2), t.rad);
const ANGLES = [
  0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330,
] as const;
const OBLIQUE = ANGLES.filter((a) => a % 90 !== 0);
/** r·(cos, sin) at a special angle, for even r. */
const rect = (r: number, deg: number) => {
  const t = trig(deg);
  return { x: scaled(r, t.c), y: scaled(r, t.s) };
};

// ---------------------------------------------------------------- case model
type Wrong = [label: string, feedback: string];
type Spec = {
  walkthrough?: Scene;
  variant: number;
  prompt: string;
  hint: string;
  explanation: string[];
  correct: string;
  wrong: Wrong[];
  figure?: Scene;
};
export type ComplexConicsCase = {
  variant: number;
  correct: string;
  problem: GeneratedProblem;
};
function finish(
  template: TemplateMetadata,
  seed: string,
  r: Random,
  spec: Spec,
): ComplexConicsCase {
  const seen = new Set([spec.correct]);
  const wrong = spec.wrong.filter(([label]) => {
    if (seen.has(label)) return false;
    seen.add(label);
    return true;
  });
  if (wrong.length < 3)
    throw new Error(
      `Insufficient distinct choices: ${template.id} variant ${spec.variant}: ${spec.correct} | ${spec.wrong.map((w) => w[0]).join(" | ")}`,
    );
  const problem = assemble(template, seed, r, {
    prompt: spec.prompt,
    walkthrough: spec.walkthrough,
    answer: "",
    hint: spec.hint,
    explanation: spec.explanation,
    ...(spec.figure
      ? { figure: { kind: "scene" as const, scene: spec.figure } }
      : {}),
    choices: [
      { label: spec.correct, correct: true },
      ...wrong.slice(0, 3).map(([label, feedback]) => ({ label, feedback })),
    ],
  });
  return { variant: spec.variant, correct: spec.correct, problem };
}

// ------------------------------------------------------------- complex plane
function planeCase(r: Random): Spec {
  const variant = r(0, 4);
  const distinct = () => {
    let a: number, b: number;
    do {
      a = nonzero(r, 6);
      b = nonzero(r, 6);
    } while (Math.abs(a) === Math.abs(b));
    return [a, b] as const;
  };
  const window = (...values: number[]) => {
    const L = Math.max(...values.map(Math.abs)) + 2;
    return graph({ x: [-L, L], y: [-L, L], tick: L > 9 ? 2 : 1 });
  };
  if (variant === 0) {
    const [a, b] = distinct();
    return {
      variant,
      prompt: `The point $P$ in the complex plane represents a complex number $z$. The horizontal axis shows real parts and the vertical axis shows imaginary parts. Write $z$ in the form $a+bi$.`,
      hint: `Read how far $P$ is across the real axis first, then how far up or down it is. The across distance is the real part.`,
      explanation: [
        COMPLEX,
        PLANE,
        `$P$ is ${Math.abs(a)} unit${Math.abs(a) === 1 ? "" : "s"} ${a > 0 ? "right" : "left"} of 0, so the real part is $${a}$.`,
        `$P$ is ${Math.abs(b)} unit${Math.abs(b) === 1 ? "" : "s"} ${b > 0 ? "up" : "down"} from 0, so the imaginary part is $${b}$.`,
        `So $z=${cxInt(a, b)}$.`,
      ],
      correct: M(cxInt(a, b)),
      wrong: [
        [
          M(cxInt(b, a)),
          "The parts are swapped. The real part is the horizontal coordinate and the imaginary part is the vertical one.",
        ],
        [
          M(cxInt(-a, b)),
          "The real part has the wrong sign. Right of the vertical axis is positive; left is negative.",
        ],
        [
          M(cxInt(a, -b)),
          "The imaginary part has the wrong sign. Above the horizontal axis is positive; below is negative.",
        ],
        [
          M(cxInt(-a, -b)),
          "Both signs are reversed. Read each sign from the side of the axis the point lies on.",
        ],
      ],
      figure: window(a, b).id("g").point(a, b, "P").scene({
        title:
          "Point P in the complex plane (real axis across, imaginary axis up)",
      }),
    };
  }
  if (variant === 1) {
    const triple = r(0, 1) === 0;
    let a: number, b: number;
    if (triple) {
      const [p, q] = pick(r, [
        [3, 4],
        [4, 3],
        [5, 12],
        [12, 5],
        [6, 8],
        [8, 6],
      ] as const);
      a = p * (r(0, 1) ? 1 : -1);
      b = q * (r(0, 1) ? 1 : -1);
    } else [a, b] = distinct();
    const n = a * a + b * b;
    return {
      variant,
      prompt: `The modulus $|z|$ of a complex number is its distance from 0 in the complex plane. Find $|${cxInt(a, b)}|$ in simplest exact form.`,
      hint: `The point for ${M(cxInt(a, b))} is ${Math.abs(a)} across and ${Math.abs(b)} up or down from 0. Use the Pythagorean theorem on that right triangle.`,
      explanation: [
        MODULUS,
        `The point for $${cxInt(a, b)}$ is ${Math.abs(a)} unit${Math.abs(a) === 1 ? "" : "s"} across and ${Math.abs(b)} unit${Math.abs(b) === 1 ? "" : "s"} ${b > 0 ? "up" : "down"} from 0. Those are the legs of a right triangle.`,
        "The distance from 0 is the hypotenuse, the long side. The Pythagorean theorem says its square is the sum of the squares of the legs.",
        `So $|z|=\\sqrt{(${a})^2+(${b})^2}=\\sqrt{${a * a}+${b * b}}=\\sqrt{${n}}$.`,
        `In simplest form, $|${cxInt(a, b)}|=${sqrtTex(n)}$.`,
      ],
      correct: M(sqrtTex(n)),
      wrong: [
        [
          M(String(Math.abs(a) + Math.abs(b))),
          "This adds the two legs. The modulus is a straight-line distance: square the legs, add, then take the square root.",
        ],
        [
          M(String(n)),
          "That is $|z|^2$, the distance squared. Take the square root to get the distance.",
        ],
        [
          M(sqrtTex(Math.abs(a * a - b * b))),
          "This subtracts the squares. The Pythagorean theorem adds the squares of the two legs.",
        ],
        [
          M(sqrtTex(Math.abs(a) + Math.abs(b))),
          "This adds the parts before squaring. Square each part first, then add, then take the root.",
        ],
        [
          M(String(Math.max(Math.abs(a), Math.abs(b)))),
          "This uses only the longer leg. The distance from 0 includes both the real and imaginary parts.",
        ],
      ],
    };
  }
  if (variant === 2) {
    let a: number, b: number, c: number, d: number;
    do {
      a = nonzero(r, 4);
      b = nonzero(r, 4);
      c = nonzero(r, 4);
      d = nonzero(r, 4);
    } while (
      a + c === 0 ||
      b + d === 0 ||
      new Set(
        [
          cxInt(a - c, b - d),
          cxInt(a + d, b + c),
          cxInt(a * c, b * d),
          cxInt(a + c, 0),
          cxInt(b + d, a + c),
        ].filter((label) => label !== cxInt(a + c, b + d)),
      ).size < 3
    );
    return {
      variant,
      prompt: `The points $P$ and $Q$ represent the complex numbers $z$ and $w$. The horizontal axis shows real parts and the vertical axis shows imaginary parts. Adding complex numbers adds their arrows from 0. Choose $z+w$.`,
      hint: `Read $z$ from $P$ and $w$ from $Q$ as arrows from 0, then add the two real parts together and the two imaginary parts together.`,
      explanation: [
        COMPLEX,
        `${PLANE} So $P$ is $z=${cxInt(a, b)}$ and $Q$ is $w=${cxInt(c, d)}$.`,
        "To add complex numbers, add the real parts together and the imaginary parts together, just like combining like terms.",
        `Real parts: $${a}+(${c})=${a + c}$. Imaginary parts: $${b}+(${d})=${b + d}$.`,
        "On the graph, this places one arrow at the tip of the other. The sum is the far corner of the parallelogram built on the two arrows.",
        `So $z+w=${cxInt(a + c, b + d)}$.`,
      ],
      correct: M(cxInt(a + c, b + d)),
      wrong: [
        [
          M(cxInt(a - c, b - d)),
          "That is $z-w$, a subtraction. Adding the arrows adds both pairs of parts.",
        ],
        [
          M(cxInt(a + d, b + c)),
          "This mixes the parts. Add real part to real part and imaginary part to imaginary part.",
        ],
        [
          M(cxInt(a * c, b * d)),
          "This multiplies matching parts. Adding complex numbers adds each pair of matching parts.",
        ],
        [
          M(cxInt(a + c, 0)),
          "This drops the imaginary parts. Add the vertical coordinates too.",
        ],
        [
          M(cxInt(b + d, a + c)),
          "The parts are swapped. The real part comes from the horizontal coordinates.",
        ],
      ],
      figure: window(a, b, c, d)
        .id("g")
        .point(a, b, "P")
        .point(c, d, "Q")
        .segment([0, 0], [a, b])
        .segment([0, 0], [c, d])
        .scene({ title: "Points P and Q in the complex plane" }),
    };
  }
  const r0 = pick(r, [2, 4, 6] as const);
  const deg = pick(r, OBLIQUE);
  const t = trig(deg);
  const x = scaled(r0, t.c);
  const y = scaled(r0, t.s);
  if (variant === 3) {
    const sw = [y, x] as const;
    return {
      variant,
      prompt: `Write $${polarTex(r0, deg)}$ in the form $a+bi$, using exact values.`,
      hint: `Here $r=${r0}$ and $\\theta=${piTex(deg)}$. Find $\\cos\\theta$ and $\\sin\\theta$ on the unit circle, check their signs for the quadrant, then multiply each by ${r0}.`,
      explanation: [
        "Polar form $r(\\cos\\theta+i\\sin\\theta)$ names a complex number by its distance $r$ from 0 and its angle $\\theta$ from the positive real axis.",
        "Multiplying out gives $r\\cos\\theta+(r\\sin\\theta)i$. So the real part is $r\\cos\\theta$ and the imaginary part is $r\\sin\\theta$.",
        `For $\\theta=${piTex(deg)}$, the unit circle gives $\\cos\\theta=${trigTex(t.c)}$ and $\\sin\\theta=${trigTex(t.s)}$, with the signs of that quadrant.`,
        `Multiply each by $r=${r0}$: the real part is $${signed(x)}$ and the imaginary part is $${signed(y)}$.`,
        `So $${polarTex(r0, deg)}=${cx(x, y)}$.`,
      ],
      correct: M(cx(x, y)),
      wrong: [
        [
          M(cx(...sw)),
          "The parts are swapped. The real part uses cosine and the imaginary part uses sine.",
        ],
        [
          M(cx(T(!x.neg, x.body), y)),
          "The real part has the wrong sign. Cosine is the horizontal coordinate, so its sign comes from the angle's quadrant.",
        ],
        [
          M(cx(x, T(!y.neg, y.body))),
          "The imaginary part has the wrong sign. Sine is the vertical coordinate, so its sign comes from the angle's quadrant.",
        ],
        [
          M(cx(T(false, x.body), T(false, y.body))),
          "This makes both parts positive. The signs of cosine and sine depend on the quadrant of the angle.",
        ],
        [
          M(cx(T(!x.neg, x.body), T(!y.neg, y.body))),
          "Both signs are reversed. That point is a half turn away; read both signs from the angle's quadrant.",
        ],
      ],
    };
  }
  const R = pick(r, [2, 4, 6] as const);
  const lock = rect(R, deg);
  const alt = (d: number) => M(polarTex(R, mod360(d)));
  const rho = (() => {
    const d = mod360(deg);
    return d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
  })();
  return {
    variant: 4,
    prompt: `Write $${cx(lock.x, lock.y)}$ in polar form $r(\\cos\\theta+i\\sin\\theta)$ with $r>0$ and $0\\le\\theta<2\\pi$.`,
    hint: `First find $r=\\sqrt{a^2+b^2}$ for the real part $${signed(lock.x)}$ and imaginary part $${signed(lock.y)}$. Then choose the angle whose cosine and sine have the same signs as those parts.`,
    explanation: [
      "Polar form $r(\\cos\\theta+i\\sin\\theta)$ names a complex number by its distance $r$ from 0 and its angle $\\theta$ from the positive real axis.",
      `The distance comes from the Pythagorean theorem: $r=\\sqrt{(${signed(lock.x)})^2+(${signed(lock.y)})^2}=${R}$.`,
      `Divide each part by $r$ to get the cosine and sine: $\\cos\\theta=${trigTex(trig(deg).c)}$ and $\\sin\\theta=${trigTex(trig(deg).s)}$.`,
      `Their sizes match the reference angle $${piTex(rho)}$, the acute angle to the real axis. Their signs pick the quadrant, which gives $\\theta=${piTex(deg)}$.`,
      `So the polar form is $${polarTex(R, deg)}$.`,
    ],
    correct: M(polarTex(R, deg)),
    wrong: [
      [
        alt(rho),
        "This is only the reference angle, which ignores the quadrant. Use the signs of the real and imaginary parts to place $\\theta$.",
      ],
      [
        alt(deg + 180),
        "That angle points the opposite way, a half turn off. Both $\\cos\\theta$ and $\\sin\\theta$ would have the opposite signs.",
      ],
      [
        alt(360 - deg),
        "That angle is a reflection across the real axis, so it reverses the sign of the imaginary part.",
      ],
      [
        alt(180 - deg),
        "That angle is a reflection across the imaginary axis, so it reverses the sign of the real part.",
      ],
      [
        alt(90 - deg),
        "That angle swaps cosine and sine, so the real and imaginary parts trade places.",
      ],
    ],
  };
}

// ---------------------------------------------------------------- conjugates
function conjugateCase(r: Random): Spec {
  const variant = r(0, 4);
  const pair = () => {
    let c: number, d: number;
    do {
      c = nonzero(r, 4);
      d = nonzero(r, 4);
    } while (Math.abs(c) === Math.abs(d));
    return [c, d] as const;
  };
  const quotient = (n: number, m: number, den: number) =>
    M(cx(tFrac(n, den), tFrac(m, den)));
  if (variant === 0) {
    const [a, b] = pair();
    const n = a * a + b * b;
    return {
      variant,
      prompt: `The conjugate of $z=${cxInt(a, b)}$ is $\\bar z=${cxInt(a, -b)}$, with the sign of the imaginary part reversed. Find $z\\bar z$.`,
      hint: `Multiply $(${cxInt(a, b)})(${cxInt(a, -b)})$ term by term. Look at what happens to the two terms containing $i$ and to the product $(bi)(-bi)$.`,
      explanation: [
        CONJUGATE,
        `Multiply $(${cxInt(a, b)})(${cxInt(a, -b)})$ term by term, as with two binomials. First terms: $(${a})(${a})=${a * a}$.`,
        `The two middle terms, $${a}\\cdot(${-b}i)$ and $${b}i\\cdot${a}$, are opposites, so they cancel.`,
        `Last terms: $(${b}i)(${-b}i)=${-b * b}i^2$. Since $i^2=-1$, this is $+${b * b}$.`,
        `Add what is left: $${a * a}+${b * b}=${n}$. The $i$ is gone, so a number times its conjugate is always real.`,
        `So $z\\bar z=${n}$.`,
      ],
      correct: M(String(n)),
      wrong: [
        [
          M(String(a * a - b * b)),
          "This subtracts $b^2$. The product of the two $i$ terms is $-b^2i^2$, and $i^2=-1$ makes it $+b^2$.",
        ],
        [
          M(String((a + b) ** 2)),
          "This keeps a $2ab$ middle term. The two middle terms are opposites, so they cancel.",
        ],
        [
          M(String(-n)),
          "The sign is wrong. $i^2=-1$ turns $-b^2i^2$ into $+b^2$, so the result is positive.",
        ],
        [
          M(String((a - b) ** 2)),
          "This keeps a $-2ab$ middle term. The two middle terms cancel, leaving only $a^2+b^2$.",
        ],
      ],
    };
  }
  if (variant === 1) {
    const [c, d] = pair();
    const N = c * c + d * d;
    return {
      variant,
      prompt: `Write $\\dfrac{1}{${cxInt(c, d)}}$ in the form $a+bi$ with exact real numbers $a$ and $b$.`,
      hint: `Multiply the top and bottom by the conjugate of ${M(cxInt(c, d))}, the same number with the sign of $i$ reversed. The bottom becomes a real number.`,
      explanation: [
        CONJUGATE,
        `Multiply top and bottom by $${cxInt(c, -d)}$. This is multiplying by 1, so the value does not change.`,
        `Bottom: $(${cxInt(c, d)})(${cxInt(c, -d)})=${c * c}+${d * d}=${N}$. The $i$ terms cancel, which is why the conjugate is used.`,
        `Top: $1\\cdot(${cxInt(c, -d)})=${cxInt(c, -d)}$.`,
        `Divide each part of the top by ${N} and simplify: $\\dfrac{1}{${cxInt(c, d)}}=${cx(tFrac(c, N), tFrac(-d, N))}$.`,
      ],
      correct: quotient(c, -d, N),
      wrong: [
        [
          quotient(c, d, N),
          "The imaginary part has the wrong sign. The top becomes the conjugate, $c-di$, so the sign of $i$ reverses.",
        ],
        [
          M(cxInt(c, -d)),
          "This forgets the bottom. After multiplying by the conjugate, divide by $c^2+d^2$; it is not 1.",
        ],
        [
          M(cx(tFrac(1, c), tFrac(1, d))),
          "This flips each part separately, which is not how division works. Multiply by the conjugate to make the bottom real.",
        ],
        [
          quotient(c, -d, c * c - d * d),
          "The bottom is wrong: it is $c^2+d^2$, not $c^2-d^2$, because $-d^2i^2=+d^2$.",
        ],
      ],
    };
  }
  if (variant === 4) {
    const a = nonzero(r, 7);
    const b = nonzero(r, 7);
    const shape = r(0, 2);
    const [re, im] = shape === 0 ? [0, b] : shape === 1 ? [a, 0] : [a, b];
    return {
      variant,
      prompt: `Find the conjugate of $${cxInt(re, im)}$, the number with the sign of the imaginary part reversed.`,
      hint: `The conjugate of $${cxInt(re, im)}$ keeps the real part and changes only the sign of the imaginary part. A part that is 0 stays 0.`,
      explanation: [
        COMPLEX,
        CONJUGATE,
        `Here the real part is $${re}$ and the imaginary part is $${im}$.`,
        im === 0
          ? "There is no $i$ term, so the imaginary part is 0, and reversing 0 leaves 0."
          : `Keep the real part and reverse only the imaginary part: $${im}$ becomes $${-im}$.`,
        `The conjugate of $${cxInt(re, im)}$ is $${cxInt(re, -im)}$.`,
      ],
      correct: M(cxInt(re, -im)),
      wrong: [
        [
          M(cxInt(-re, im)),
          "This reverses the real part. The conjugate keeps the real part and reverses only the imaginary part.",
        ],
        [
          M(cxInt(-re, -im)),
          "This reverses both parts, which gives the negative. The conjugate reverses only the imaginary part.",
        ],
        [
          M(cxInt(re, im)),
          "This is the number itself. A number equals its conjugate only when its imaginary part is 0.",
        ],
        [
          M(cxInt(im, re)),
          "This swaps the parts. The real part stays in the real position.",
        ],
        [
          M(cxInt(re, -im + 1)),
          "This changes the size of the imaginary part. Reverse its sign only.",
        ],
      ],
    };
  }
  // General quotient, and a quotient that divides exactly.
  const [c, d] = pair();
  const N = c * c + d * d;
  let a: number, b: number;
  if (variant === 3) {
    let x: number, y: number;
    do {
      x = nonzero(r, 4);
      y = nonzero(r, 4);
    } while (x === c && y === -d);
    a = x * c - y * d;
    b = x * d + y * c;
    const wrong = [
      [
        M(cxInt(N * x, N * y)),
        "This forgets the bottom. After multiplying by the conjugate, divide by $c^2+d^2$.",
      ],
      [
        quotient(a * c - b * d, a * d + b * c, N),
        "This multiplies the top by $c+di$, the denominator itself. Use its conjugate, $c-di$, on top and bottom.",
      ],
      [
        M(cx(tFrac(a, c), tFrac(b, d))),
        "This divides part by part, which is not how complex division works. Multiply by the conjugate.",
      ],
      [
        quotient(a * c + b * d, a * d - b * c, N),
        "The imaginary part has the wrong sign: it is $bc-ad$.",
      ],
    ] as Wrong[];
    return quotientSpec(variant, a, b, c, d, N, M(cxInt(x, y)), wrong);
  }
  do {
    a = nonzero(r, 5);
    b = nonzero(r, 5);
  } while (false);
  const wrong = [
    [
      M(cxInt(a * c + b * d, b * c - a * d)),
      "This forgets the bottom. After multiplying by the conjugate, divide by $c^2+d^2$.",
    ],
    [
      quotient(a * c - b * d, a * d + b * c, N),
      "This multiplies the top by $c+di$, the denominator itself. Use its conjugate, $c-di$, on top and bottom.",
    ],
    [
      quotient(a * c + b * d, a * d - b * c, N),
      "The imaginary part of the top has the wrong sign: it is $bc-ad$.",
    ],
    [
      quotient(a * c + b * d, b * c - a * d, c * c - d * d),
      "The bottom is wrong: it is $c^2+d^2$, not $c^2-d^2$, because $-d^2i^2=+d^2$.",
    ],
  ] as Wrong[];
  return quotientSpec(
    variant,
    a,
    b,
    c,
    d,
    N,
    quotient(a * c + b * d, b * c - a * d, N),
    wrong,
  );
}
function quotientSpec(
  variant: number,
  a: number,
  b: number,
  c: number,
  d: number,
  N: number,
  correct: string,
  wrong: Wrong[],
): Spec {
  const re = a * c + b * d;
  const im = b * c - a * d;
  return {
    variant,
    prompt: `Divide $\\dfrac{${cxInt(a, b)}}{${cxInt(c, d)}}$ and write the exact quotient in the form $x+yi$.`,
    hint: `Multiply the top and bottom by $${cxInt(c, -d)}$, the conjugate of the denominator (the same number with the sign of $i$ reversed). The bottom then becomes a real number.`,
    explanation: [
      CONJUGATE,
      `Multiply top and bottom by $${cxInt(c, -d)}$. This is multiplying by 1, so the value does not change.`,
      `Bottom: $(${cxInt(c, d)})(${cxInt(c, -d)})=${c * c}+${d * d}=${N}$. The $i$ terms cancel, so the bottom is a real number.`,
      `Top: multiply term by term and replace $i^2$ with $-1$: $(${cxInt(a, b)})(${cxInt(c, -d)})=${cxInt(re, im)}$.`,
      `Divide each part of the top by ${N} and simplify: $${cx(tFrac(re, N), tFrac(im, N))}$.`,
      `So the quotient is $${cx(tFrac(re, N), tFrac(im, N))}$.`,
    ],
    correct,
    wrong,
  };
}

// ------------------------------------------------------------------ distance
/** Average of an integer sum, as a term: halves stay fractions. */
const avgTerm = (sum: number): Term =>
  sum % 2 === 0 ? tInt(sum / 2) : tFrac(sum, 2);
const avgCx = (sx: number, sy: number) => M(cx(avgTerm(sx), avgTerm(sy)));
/** Midpoint whose coordinate sum is odd, so the average is not an integer.
 * Classic seeds keep the even-step midpoint above. */
function wideMidpoint(r: Random): Spec {
  for (let attempt = 0; attempt < 60; attempt++) {
    const a = r(-6, 6);
    const b = r(-6, 6);
    const c = r(-6, 6);
    const d = r(-6, 6);
    const sx = a + c;
    const sy = b + d;
    if (sx === 0 || sy === 0) continue;
    if (sx % 2 === 0 && sy % 2 === 0) continue;
    if (a === c && b === d) continue;
    const correct = avgCx(sx, sy);
    const wrong: Wrong[] = [
      [
        M(cxInt(sx, sy)),
        "That is $z+w$, the sum. Divide by 2 to get the average, which is halfway.",
      ],
      [
        avgCx(c - a, d - b),
        "That is half the difference, the step to travel from $z$, not the position of the midpoint.",
      ],
      [
        M(cx(avgTerm(sx), tInt(sy))),
        "This adds the imaginary parts without halving. Divide that sum by 2 too.",
      ],
      [
        M(cx(tInt(sx), avgTerm(sy))),
        "This adds the real parts without halving. Divide that sum by 2 too.",
      ],
      [
        avgCx(sy, sx),
        "The parts are swapped. The real part of the midpoint is the average of the real parts.",
      ],
    ];
    const labels = [correct, ...wrong.map((w) => w[0])];
    if (new Set(labels).size !== labels.length) continue;
    const mx = avgTerm(sx);
    const my = avgTerm(sy);
    return {
      variant: 2,
      walkthrough: complexMidpoint(a, b, c, d),
      prompt: `Find the midpoint of the segment joining $z=${cxInt(a, b)}$ and $w=${cxInt(c, d)}$ in the complex plane, written as a complex number.`,
      hint: `The midpoint of $z=${cxInt(a, b)}$ and $w=${cxInt(c, d)}$ is the average of the two numbers. Average the real parts, then average the imaginary parts.`,
      explanation: [
        COMPLEX,
        "The midpoint is the point halfway between two points. Its coordinates are the averages: add and divide by 2.",
        `Average the real parts: $\\frac{${a}+${c < 0 ? `(${c})` : c}}{2}=${signed(mx)}$.`,
        `Average the imaginary parts: $\\frac{${b}+${d < 0 ? `(${d})` : d}}{2}=${signed(my)}$.`,
        `An odd sum does not divide evenly, so the average keeps a denominator of 2.`,
        `So the midpoint is $\\frac{z+w}{2}=${cx(mx, my)}$.`,
      ],
      correct,
      wrong,
    };
  }
  throw new Error("No odd-sum midpoint");
}
function distanceCase(r: Random, wide = false): Spec {
  const variant = r(0, 4);
  const lab = (a: number, b: number) => cxInt(a, b);
  const difference = () => {
    let dx: number, dy: number;
    do {
      dx = nonzero(r, 7);
      dy = nonzero(r, 7);
    } while (Math.abs(dx) === Math.abs(dy));
    return [dx, dy] as const;
  };
  if (variant <= 1) {
    let dx: number, dy: number;
    if (variant === 0) {
      const [p, q] = pick(r, [
        [3, 4],
        [4, 3],
        [5, 12],
        [12, 5],
        [6, 8],
        [8, 6],
      ] as const);
      dx = p * (r(0, 1) ? 1 : -1);
      dy = q * (r(0, 1) ? 1 : -1);
    } else [dx, dy] = difference();
    const a = r(-5, 5);
    const b = r(-5, 5);
    const c = a + dx;
    const d = b + dy;
    const n = dx * dx + dy * dy;
    return {
      variant,
      walkthrough: displacement(a, b, dx, dy),
      prompt: `Let $z=${lab(a, b)}$ and $w=${lab(c, d)}$. The distance between them in the complex plane is $|z-w|$. Find it in simplest exact form.`,
      hint: `Subtract first: find $z-w$ for $z=${lab(a, b)}$ and $w=${lab(c, d)}$ by subtracting real parts and subtracting imaginary parts. Then find the modulus of that difference.`,
      explanation: [
        `${COMPLEX} ${MODULUS}`,
        "So $|z-w|$ is the distance between $z$ and $w$: the size of the step from one to the other.",
        `Subtract real parts and imaginary parts separately: $z-w=(${a}-(${c}))+(${b}-(${d}))i=${lab(a - c, b - d)}$.`,
        `That step is ${Math.abs(a - c)} across and ${Math.abs(b - d)} up or down. The Pythagorean theorem gives its length: $\\sqrt{(${a - c})^2+(${b - d})^2}=\\sqrt{${n}}$.`,
        `In simplest form, the distance is $${sqrtTex(n)}$.`,
      ],
      correct: M(sqrtTex(n)),
      wrong: [
        [
          M(String(Math.abs(dx) + Math.abs(dy))),
          "This adds the two differences. Distance is a straight line: square the differences, add, and take the root.",
        ],
        [
          M(String(n)),
          "That is the squared distance. Take the square root to get the distance.",
        ],
        [
          M(String(Math.max(Math.abs(dx), Math.abs(dy)))),
          "This uses only the larger difference. Both the real and imaginary differences contribute to the distance.",
        ],
        [
          M(sqrtTex(Math.abs(Math.abs(dx) + Math.abs(dy)))),
          "This adds before squaring. Square each difference first, then add, then take the root.",
        ],
        [
          M(sqrtTex(Math.abs(dx * dx - dy * dy))),
          "This subtracts the squares. The Pythagorean theorem adds them.",
        ],
      ],
    };
  }
  if (variant === 2) {
    if (wide) return wideMidpoint(r);
    let a: number, b: number, c: number, d: number;
    do {
      a = r(-6, 6);
      b = r(-6, 6);
      c = a + 2 * nonzero(r, 4);
      d = b + 2 * nonzero(r, 4);
    } while (a + c === 0 || b + d === 0);
    const mx = (a + c) / 2;
    const my = (b + d) / 2;
    return {
      variant,
      walkthrough: complexMidpoint(a, b, c, d),
      prompt: `Find the midpoint of the segment joining $z=${lab(a, b)}$ and $w=${lab(c, d)}$ in the complex plane, written as a complex number.`,
      hint: `The midpoint of $z=${lab(a, b)}$ and $w=${lab(c, d)}$ is the average of the two numbers. Average the real parts, then average the imaginary parts.`,
      explanation: [
        COMPLEX,
        "The midpoint is the point halfway between two points. Its coordinates are the averages: add and divide by 2.",
        `Average the real parts: $\\frac{${a}+${c < 0 ? `(${c})` : c}}{2}=${mx}$.`,
        `Average the imaginary parts: $\\frac{${b}+${d < 0 ? `(${d})` : d}}{2}=${my}$.`,
        `So the midpoint is $\\frac{z+w}{2}=${lab(mx, my)}$.`,
      ],
      correct: M(lab(mx, my)),
      wrong: [
        [
          M(lab(a + c, b + d)),
          "That is $z+w$, the sum. Divide by 2 to get the average, which is halfway.",
        ],
        [
          M(lab((c - a) / 2, (d - b) / 2)),
          "That is half the difference, the step to travel from $z$, not the position of the midpoint.",
        ],
        [
          M(lab(mx, b + d)),
          "This adds the imaginary parts without halving. Divide that sum by 2 too.",
        ],
        [
          M(lab(a + c, my)),
          "This adds the real parts without halving. Divide that sum by 2 too.",
        ],
        [
          M(lab(my, mx)),
          "The parts are swapped. The real part of the midpoint is the average of the real parts.",
        ],
      ],
    };
  }
  if (variant === 3) {
    let a: number, b: number;
    do {
      a = r(-6, 6);
      b = r(-6, 6);
    } while (a === 0 || b === 0);
    const mx = nonzero(r, 5);
    const my = nonzero(r, 5);
    if (mx === a && my === b) return distanceCase(r);
    const c = 2 * mx - a;
    const d = 2 * my - b;
    return {
      variant,
      walkthrough: complexMidpoint(a, b, c, d),
      prompt: `The midpoint of the segment joining $z=${lab(a, b)}$ and $w$ is $m=${lab(mx, my)}$. Find $w$.`,
      hint: `The midpoint is the average, $m=\\frac{z+w}{2}$, and here $m=${lab(mx, my)}$. Multiply both sides by 2 to see what $z+w$ equals.`,
      explanation: [
        "The midpoint is halfway between two points, so it is their average: $m=\\frac{z+w}{2}$.",
        `Multiply both sides by 2 to undo the halving: $z+w=2m=${lab(2 * mx, 2 * my)}$.`,
        `Subtract $z$ from both sides to get $w$ alone: $w=${lab(2 * mx, 2 * my)}-(${lab(a, b)})$.`,
        `Subtract real parts and imaginary parts separately: $w=${lab(c, d)}$.`,
        `Check: the step from $z$ to $m$ equals the step from $m$ to $w$, so $w=${lab(c, d)}$.`,
      ],
      correct: M(lab(c, d)),
      wrong: [
        [
          M(lab(mx - a, my - b)),
          "That is the step from $z$ to $m$. Take the same step again from $m$ to reach $w$.",
        ],
        [
          M(lab(mx + a, my + b)),
          "This adds $z$ to the midpoint. Double the midpoint first, then subtract $z$.",
        ],
        [
          M(lab(2 * a - mx, 2 * b - my)),
          "This doubles $z$ instead of $m$. Double the midpoint, then subtract $z$.",
        ],
        [
          M(lab(2 * mx + a, 2 * my + b)),
          "This adds $z$ after doubling. Since $z+w=2m$, subtract $z$.",
        ],
        [
          M(lab(a - mx, b - my)),
          "This subtracts in the wrong order and skips doubling. Use $w=2m-z$.",
        ],
      ],
    };
  }
  // |z - w| = r is a circle.
  const a = nonzero(r, 5);
  const b = nonzero(r, 5);
  const radius = r(2, 7);
  const plus = r(0, 1) === 1;
  const cr = plus ? -a : a;
  const ci = plus ? -b : b;
  const form = plus
    ? `|z+(${lab(a, b)})|=${radius}`
    : `|z-(${lab(a, b)})|=${radius}`;
  const lbl = (re: number, im: number, rad: string) =>
    `Center ${M(lab(re, im))}, radius ${M(rad)}`;
  return {
    variant: 4,
    walkthrough: complexCircle(cr, ci, radius),
    prompt: `The complex numbers $z$ with $${form}$ form a circle in the complex plane. Which gives its center and radius?`,
    hint: `$|z-w|$ is the distance from $z$ to $w$. Write the left side of $${form}$ as a distance $|z-w|$ for some $w$; that $w$ is the center.`,
    explanation: [
      `${MODULUS} So $|z-w|$ is the distance from $z$ to $w$.`,
      `$|z-w|=${radius}$ says every $z$ is ${radius} units from $w$. A circle is all the points at one distance, the radius, from a center.`,
      plus
        ? `To read the center, write the inside as a subtraction: $z+(${lab(a, b)})=z-(${lab(-a, -b)})$, so $w=${lab(-a, -b)}$.`
        : `The left side already has the form $|z-w|$ with $w=${lab(a, b)}$.`,
      `So the circle has center $${lab(cr, ci)}$ and radius ${radius}.`,
    ],
    correct: lbl(cr, ci, String(radius)),
    wrong: [
      [
        lbl(-cr, -ci, String(radius)),
        "The center has the wrong signs. It is the number subtracted inside $|z-w|$, so rewrite a plus sign as a subtraction first.",
      ],
      [
        lbl(cr, ci, String(radius * radius)),
        "This squares the radius. $|z-w|$ is a distance, so the right side is the radius itself.",
      ],
      [
        lbl(cr, -ci, String(radius)),
        "This uses the conjugate of the center. The center is the number $w$ itself.",
      ],
      [
        lbl(0, 0, String(radius)),
        "A circle centered at 0 would be $|z|=r$. Here the center is moved to $w$.",
      ],
    ],
  };
}

// ------------------------------------------------------------ factor & solve
function factorCase(r: Random): Spec {
  const variant = r(0, 4);
  if (variant <= 1) {
    const m =
      variant === 0
        ? pick(r, [4, 9, 16, 25, 36, 49, 64, 81] as const)
        : pick(r, [2, 3, 5, 6, 7, 8, 12, 18, 20, 27, 28, 45] as const);
    const s = sqrtTex(m);
    const f = (sign: string, t: string) => `(x${sign}${t})`;
    const root = `${s === "1" ? "" : s}i`;
    return {
      variant,
      prompt: `Factor $x^2+${m}$ over the complex numbers. Write any radicals in simplest form.`,
      hint: `$x^2+${m}$ has no real roots. Find a number whose square is $-${m}$, using $i^2=-1$, then use the difference of squares, $a^2-b^2=(a+b)(a-b)$.`,
      explanation: [
        "Factoring means writing an expression as a product. Over the complex numbers we may use $i$, the number with $i^2=-1$.",
        `A sum $x^2+${m}$ cannot factor with real numbers, because $x^2+${m}$ is never 0 for real $x$. So look for $i$.`,
        `Because $i^2=-1$, $(${root})^2=${m}\\cdot i^2=-${m}$. So $x^2+${m}=x^2-(${root})^2$.`,
        "Now it is a difference of squares, $a^2-b^2=(a+b)(a-b)$: the middle terms of $(a+b)(a-b)$ cancel.",
        `So $x^2+${m}=(x+${root})(x-${root})$.`,
      ],
      correct: M(f("+", root) + f("-", root)),
      wrong: [
        [
          M(f("+", s) + f("-", s)),
          "That product is $x^2-" +
            m +
            "$, a difference. A sum of squares needs $i$, because $(ki)^2=-k^2$.",
        ],
        [
          M(`(x+${root})^2`),
          "This squares one factor, which leaves a middle term. The two factors need opposite signs so the middle terms cancel.",
        ],
        [
          M(f("+", `${m}i`) + f("-", `${m}i`)),
          "This uses " +
            m +
            " itself, so its square is far too large. Use the square root of " +
            m +
            ", since the root squared must give $-" +
            m +
            "$.",
        ],
        [
          M(f("+", s) + f("-", root)),
          "Only one factor has $i$, so the middle terms do not cancel. Both factors need $i$.",
        ],
      ],
    };
  }
  if (variant === 2) {
    const p = nonzero(r, 5);
    const mm = r(1, 12);
    const c = mm + p * p;
    const b = 2 * p;
    const s = sqrtTerm(mm);
    const ans = (head: number | string, imag: string) =>
      M(`x=${head}\\pm ${imag}`);
    const im = (t: Term) => (t.body === "1" ? "i" : `${t.body}i`);
    return {
      variant,
      prompt: `Solve $${monic(b, c)}=0$ over the complex numbers. Choose the exact solutions.`,
      hint: `Compute the discriminant, the part under the square root, $b^2-4c$, with $b=${b}$ and $c=${c}$. It is negative, so the square root brings in $i$. Then use $x=\\frac{-b\\pm\\sqrt{b^2-4c}}{2}$.`,
      explanation: [
        `For $x^2+bx+c=0$, the quadratic formula gives $x=\\frac{-b\\pm\\sqrt{b^2-4c}}{2}$. Here $b=${b}$ and $c=${c}$.`,
        `The discriminant, the part under the square root, is $b^2-4c=${b * b}-${4 * c}=${b * b - 4 * c}$. It is negative.`,
        `The square root of a negative number uses $i$, since $\\sqrt{-1}=i$: $\\sqrt{${b * b - 4 * c}}=\\sqrt{${4 * mm}}\\,i=${sqrtTex(4 * mm)}\\,i$.`,
        `Substitute and divide both parts by 2: $x=\\frac{${-b}\\pm ${sqrtTex(4 * mm)}i}{2}=${-p}\\pm ${im(s)}$.`,
        `So the solutions are $x=${-p}\\pm ${im(s)}$, a pair of complex conjugates.`,
      ],
      correct: ans(-p, im(s)),
      wrong: [
        [
          ans(p, im(s)),
          "The real part has the wrong sign. The formula starts with $-b$, so the real part is $-b\\div2$.",
        ],
        [
          ans(-p, s.body),
          "This drops the $i$. A negative discriminant gives a square root of a negative number, which is imaginary.",
        ],
        [
          ans(-b, im(s)),
          "This divides only the square root by 2. The whole top, $-b$ included, is divided by 2.",
        ],
        [
          ans(-p, im(sqrtTerm(c))),
          "This takes the root of $c$ alone. The root uses the whole discriminant, $b^2-4c$.",
        ],
        [
          ans(-p, im(tRad(mm, 1))),
          "This drops the square root. The imaginary part is $\\sqrt{" +
            mm +
            "}$, not " +
            mm +
            ".",
        ],
      ],
    };
  }
  if (variant === 3) {
    const b = pick(r, [1, 3, 5, -1, -3, -5] as const);
    let c: number;
    do c = r(2, 9);
    while (b * b - 4 * c >= 0);
    const D = 4 * c - b * b;
    const s = sqrtTex(D);
    const im = (t: string) => (t === "1" ? "i" : `${t}i`);
    const sol = (head: number, num: string) =>
      M(`x=\\frac{${head}\\pm ${im(num)}}{2}`);
    return {
      variant,
      prompt: `Solve $${monic(b, c)}=0$ over the complex numbers. Choose the exact solutions.`,
      hint: `Use $x=\\frac{-b\\pm\\sqrt{b^2-4c}}{2}$ with $b=${b}$ and $c=${c}$. Find the discriminant, the part under the square root, first; its sign tells you whether $i$ appears.`,
      explanation: [
        `For $x^2+bx+c=0$, the quadratic formula gives $x=\\frac{-b\\pm\\sqrt{b^2-4c}}{2}$. Here $b=${b}$ and $c=${c}$.`,
        `The discriminant, the part under the square root, is $b^2-4c=${b * b}-${4 * c}=${-D}$. It is negative.`,
        `The square root of a negative number uses $i$, since $\\sqrt{-1}=i$: $\\sqrt{${-D}}=${s}\\,i$.`,
        `Substitute: $x=\\frac{${-b}\\pm ${im(s)}}{2}$. The $\\pm$ gives two solutions, one with $+$ and one with $-$.`,
        `So the solutions are $x=\\frac{${-b}\\pm ${im(s)}}{2}$, a pair of complex conjugates.`,
      ],
      correct: sol(-b, s),
      wrong: [
        [
          sol(b, s),
          "The first term has the wrong sign. The formula starts with $-b$.",
        ],
        [
          M(`x=\\frac{${-b}\\pm ${s}}{2}`),
          "This drops the $i$. A negative discriminant gives a square root of a negative number, which is imaginary.",
        ],
        [
          M(`x=${-b}\\pm ${im(s)}`),
          "This forgets the division by 2. The whole top is divided by 2.",
        ],
        [
          sol(-b, sqrtTex(Math.abs(b * b + 4 * c))),
          "This adds $4c$. The discriminant is $b^2-4c$, so subtract $4c$.",
        ],
      ],
    };
  }
  const p = nonzero(r, 5);
  const q = r(1, 6);
  const quad = (bb: number, cc: number) => M(`${monic(bb, cc)}=0`);
  return {
    variant: 4,
    prompt: `A quadratic with real coefficients and leading coefficient 1 has the solutions $${cxInt(p, q)}$ and $${cxInt(p, -q)}$. Choose its equation.`,
    hint: `If the roots are $r_1=${cxInt(p, q)}$ and $r_2=${cxInt(p, -q)}$, the quadratic is $(x-r_1)(x-r_2)$. Find the sum $r_1+r_2$ and the product $r_1\\cdot r_2$ of the two roots.`,
    explanation: [
      "A quadratic with roots $r_1$ and $r_2$ and leading coefficient 1 is $(x-r_1)(x-r_2)$. Multiplying out gives $x^2-(r_1+r_2)x+r_1\\cdot r_2$.",
      `So we need the sum and the product of the roots. Sum: $(${cxInt(p, q)})+(${cxInt(p, -q)})=${2 * p}$; the $i$ parts cancel.`,
      `Product: $(${cxInt(p, q)})(${cxInt(p, -q)})=${p * p}+${q * q}=${p * p + q * q}$, because $-${q * q}i^2=+${q * q}$.`,
      `Both are real, as they must be for real coefficients. Substitute: $x^2-(${2 * p})x+${p * p + q * q}$.`,
      `So the equation is $${monic(-2 * p, p * p + q * q)}=0$.`,
    ],
    correct: quad(-2 * p, p * p + q * q),
    wrong: [
      [
        quad(2 * p, p * p + q * q),
        "The middle coefficient has the wrong sign. In $(x-r_1)(x-r_2)$ it is the negative of the sum of the roots.",
      ],
      [
        quad(-2 * p, p * p - q * q),
        "This subtracts $q^2$. The product of conjugates is $p^2+q^2$, because $-q^2i^2=+q^2$.",
      ],
      [
        quad(-2 * p, q * q),
        "This product leaves out the real part. The product of conjugates is $p^2+q^2$.",
      ],
      [
        quad(0, p * p + q * q),
        "This has no middle term, which needs roots that add to 0. These roots have real part $" +
          p +
          "$, so their sum is not 0.",
      ],
    ],
  };
}

// ----------------------------------------------------------------- root count
function rootCountCase(r: Random): Spec {
  const variant = r(0, 4);
  const num = (n: number) => M(String(n));
  if (variant === 0) {
    const n = r(3, 8);
    const terms = r(2, 3);
    const exps = new Set([n]);
    while (exps.size < terms + 1) exps.add(r(0, n - 1));
    const sorted = [...exps].sort((x, y) => y - x);
    const poly = sorted
      .map((e, i) => {
        const c = i === 0 ? r(1, 4) : nonzero(r, 6);
        const mag = Math.abs(c) === 1 && e > 0 ? "" : String(Math.abs(c));
        const x = e === 0 ? "" : e === 1 ? "x" : `x^{${e}}`;
        return `${c < 0 ? "-" : i === 0 ? "" : "+"}${mag}${x}`;
      })
      .join("");
    return {
      variant,
      prompt: `How many roots does $p(x)=${poly}$ have in the complex numbers, counting each root as many times as its multiplicity?`,
      hint: `The degree is the largest exponent of $x$ in $p(x)$, which is ${n}. The Fundamental Theorem of Algebra links the degree to the number of complex roots.`,
      explanation: [
        "A root of $p(x)$ is a number that makes $p(x)=0$. Multiplicity counts how many times a root repeats as a factor.",
        `The degree is the highest exponent of $x$. In $p(x)$ it is ${n}.`,
        "The Fundamental Theorem of Algebra says a polynomial of degree $n\\ge 1$ has exactly $n$ complex roots, counting multiplicity.",
        `So $p(x)$ has ${n} roots in the complex numbers.`,
      ],
      correct: num(n),
      wrong: [
        [
          num(n - 1),
          "This is one less than the degree. Counting multiplicity, the number of roots equals the degree exactly.",
        ],
        [
          num(n + 1),
          "This is one more than the degree. Counting multiplicity, the number of roots equals the degree exactly.",
        ],
        [
          num(sorted.length),
          "This counts terms. The number of terms does not matter; the highest exponent does.",
        ],
        [
          num(2 * n),
          "This doubles the degree, as if every root came twice. The total, with multiplicity, is the degree.",
        ],
      ],
    };
  }
  if (variant === 1) {
    const lin = r(1, 3);
    const roots = new Set<number>();
    while (roots.size < lin) roots.add(nonzero(r, 5));
    const factors = [...roots].map((a) => ({ a, e: r(1, 3) }));
    const quad = r(0, 1) === 1 ? r(1, 9) : 0;
    const fac = factors
      .map(
        ({ a, e }) =>
          `(x${a < 0 ? "+" : "-"}${Math.abs(a)})${e > 1 ? `^${e}` : ""}`,
      )
      .join("");
    const total = factors.reduce((s, f) => s + f.e, 0) + (quad ? 2 : 0);
    const distinct = factors.length + (quad ? 2 : 0);
    return {
      variant,
      prompt: `How many complex roots does $p(x)=${fac}${quad ? `(x^2+${quad})` : ""}$ have, counting each root as many times as its multiplicity?`,
      hint: `In $p(x)=${fac}${quad ? `(x^2+${quad})` : ""}$, a factor $(x-a)^e$ gives the root $a$ with multiplicity $e$. Add up the multiplicities from every factor, and think about how many roots a factor $x^2+${quad || "k"}$ contributes.`,
      explanation: [
        "A root makes $p(x)=0$. A factor $(x-a)^e$ is 0 when $x=a$, so it contributes the root $a$, repeated $e$ times: its multiplicity.",
        ...factors.map(
          ({ a, e }) =>
            `$(x${a < 0 ? "+" : "-"}${Math.abs(a)})${e > 1 ? `^${e}` : ""}$ contributes the root ${a} with multiplicity ${e}.`,
        ),
        quad
          ? `$x^2+${quad}$ is 0 when $x^2=-${quad}$, so it has the two complex roots $\\pm ${quad === 1 ? "" : sqrtTex(quad)}i$, one each.`
          : "",
        `Add the multiplicities: ${total}. This equals the degree of $p$, as the Fundamental Theorem of Algebra says it must.`,
        `So $p(x)$ has ${total} complex roots, counting multiplicity.`,
      ].filter(Boolean),
      correct: num(total),
      wrong: [
        [
          num(distinct),
          "This counts each root once. Count repeated roots by multiplicity: a factor raised to the power $e$ counts $e$ times.",
        ],
        [
          num(factors.length + (quad ? 1 : 0)),
          "This counts factors, not roots. An exponent repeats the root, and $x^2+k$ has two roots.",
        ],
        [
          num(total - 1),
          "This drops one. Add every multiplicity, including each root of a quadratic factor.",
        ],
        [
          num(total + 1),
          "This is too many. The total equals the degree, the sum of all the factors' degrees.",
        ],
        [
          num(total + 2),
          "This is too many. The total equals the degree, the sum of all the factors' degrees.",
        ],
      ],
    };
  }
  if (variant === 2) {
    const p = nonzero(r, 6);
    const q = nonzero(r, 6);
    const n = r(3, 6);
    const lab = (a: number, b: number) => M(cxInt(a, b));
    return {
      variant,
      prompt: `A polynomial of degree ${n} has real coefficients, and ${lab(p, q)} is one of its roots. Which other number must also be a root?`,
      hint: `Nonreal roots of a polynomial with real coefficients come in conjugate pairs. What is the conjugate of ${lab(p, q)}, the same number with the sign of $i$ reversed?`,
      explanation: [
        CONJUGATE,
        "When every coefficient is real, the nonreal roots come in conjugate pairs. Reversing the sign of $i$ everywhere leaves the real coefficients unchanged, so it turns a root into a root.",
        `The conjugate of $${cxInt(p, q)}$ keeps the real part $${p}$ and reverses the imaginary part: $${cxInt(p, -q)}$.`,
        `So $${cxInt(p, -q)}$ must also be a root.`,
      ],
      correct: lab(p, -q),
      wrong: [
        [
          lab(-p, -q),
          "This is the negative, with both signs reversed. Nothing forces it to be a root; the conjugate keeps the real part.",
        ],
        [
          lab(-p, q),
          "This reverses the real part. The conjugate keeps the real part and reverses the imaginary part.",
        ],
        [
          lab(q, p),
          "This swaps the parts. That does not give a root; use the conjugate.",
        ],
        [
          lab(p, q + 1),
          "This changes the size of the imaginary part. The conjugate only reverses its sign.",
        ],
      ],
    };
  }
  if (variant === 3) {
    const n = r(3, 7);
    const parity = n % 2;
    const valid = Array.from({ length: n + 1 }, (_, i) => i).filter(
      (i) => i % 2 === parity,
    );
    const ok = pick(r, valid);
    const bad = Array.from({ length: n + 1 }, (_, i) => i).filter(
      (i) => i % 2 !== parity,
    );
    return {
      variant,
      prompt: `A polynomial with real coefficients has degree ${n}. Counting multiplicity, which number of real roots can it have?`,
      hint: `It has ${n} complex roots in total, and the nonreal ones come in conjugate pairs. How many nonreal roots does a given count of real roots leave over, and can that number be made of pairs?`,
      explanation: [
        `By the Fundamental Theorem of Algebra, a degree-${n} polynomial has ${n} complex roots, counting repeats.`,
        "With real coefficients, nonreal roots come in conjugate pairs: $a+bi$ always comes with $a-bi$. So the number of nonreal roots is even.",
        `The real roots are what is left: ${n} minus an even number. So their count is ${n % 2 === 0 ? "even" : "odd"}, like ${n}.`,
        `A count that is ${n % 2 === 0 ? "odd" : "even"}, or more than ${n}, cannot work. ${ok} real root${ok === 1 ? "" : "s"} can: ${n === ok ? `that leaves no nonreal roots.` : `it leaves $${n}-${ok}=${n - ok}$ nonreal roots, which form ${(n - ok) / 2} pair${(n - ok) / 2 === 1 ? "" : "s"}.`}`,
        `So the polynomial can have ${ok} real root${ok === 1 ? "" : "s"}.`,
      ],
      correct: num(ok),
      wrong: [
        ...bad
          .slice(0, 3)
          .map(
            (b) =>
              [
                num(b),
                `That leaves ${n - b} nonreal root${n - b === 1 ? "" : "s"}, an odd number, which cannot be split into conjugate pairs.`,
              ] as Wrong,
          ),
        [
          num(n + 2),
          "This is more than the degree. A polynomial of degree " +
            n +
            " has exactly " +
            n +
            " roots in all.",
        ],
        [
          num(n + 1),
          "This is more than the degree. A polynomial of degree " +
            n +
            " has exactly " +
            n +
            " roots in all.",
        ],
      ],
    };
  }
  const j = r(1, 2);
  const n = r(2 * j + 1, 2 * j + 4);
  const roots =
    j === 1
      ? [cxInt(r(-5, 5), nonzero(r, 5))]
      : [cxInt(r(-3, 3), r(1, 3)), cxInt(r(4, 6), -r(1, 3))];
  const list = roots.map((t) => `$${t}$`).join(" and ");
  return {
    variant: 4,
    prompt: `A polynomial with real coefficients has degree ${n}. Its roots include ${list}${j === 2 ? ", which are not conjugates of each other" : ""}. At most how many of its ${n} roots, counting multiplicity, can be real?`,
    hint: `Each listed nonreal root forces its conjugate to be a root too. Count the nonreal roots that are forced, and subtract that from ${n}.`,
    explanation: [
      `By the Fundamental Theorem of Algebra, a degree-${n} polynomial has ${n} complex roots, counting repeats.`,
      "With real coefficients, every nonreal root comes with its conjugate, the same number with the sign of $i$ reversed.",
      `So ${j === 1 ? "the listed root forces" : `the ${j} listed roots force`} ${2 * j} nonreal roots in all.`,
      `That leaves $${n}-${2 * j}=${n - 2 * j}$ roots, and all of them could be real.`,
      `So at most ${n - 2 * j} of the roots can be real.`,
    ],
    correct: num(n - 2 * j),
    wrong: [
      [
        num(n - j),
        "This forgets the conjugates. Each nonreal root brings its conjugate, so $2" +
          (j > 1 ? "\\cdot" + j : "") +
          "$ roots are used, not " +
          j +
          ".",
      ],
      [
        num(n),
        "This counts every root as real. The listed nonreal roots and their conjugates are not real, so they reduce the count.",
      ],
      [
        num(n - 2 * j - 1),
        "This removes one root too many. Only the forced nonreal roots are removed; the rest may all be real.",
      ],
      [
        num(n - 2 * j + 1),
        "This misses a root. Each listed nonreal root forces its conjugate, which is another nonreal root.",
      ],
    ],
  };
}

// -------------------------------------------------------------------- polar
function polarCase(r: Random): Spec {
  const variant = r(0, 3);
  const pol = (rad: number, deg: number) =>
    `\\left(${rad}, ${piTex(deg)}\\right)`;
  const R = pick(r, [2, 4, 6, 8] as const);
  if (variant === 0) {
    const deg = pick(r, ANGLES);
    const neg = r(0, 2) === 0;
    const s = neg ? -1 : 1;
    const p = rect(R, deg);
    const flip = (t: Term) => T(!t.neg, t.body);
    const X = neg ? flip(p.x) : p.x;
    const Y = neg ? flip(p.y) : p.y;
    const ptT = (x: Term, y: Term) => M(pt(x, y));
    return {
      variant,
      walkthrough: circleReading((deg * Math.PI) / 180, { radius: s * R }),
      prompt: `Convert the polar point $${pol(s * R, deg)}$ to Cartesian coordinates $(x,y)$. Use exact values.`,
      hint: `Use $x=r\\cos\\theta$ and $y=r\\sin\\theta$ with $r=${s * R}$ and $\\theta=${piTex(deg)}$. ${neg ? "Keep the negative sign of $r$ with both coordinates." : "Find the cosine and sine values first."}`,
      explanation: [
        POLAR,
        "Cartesian coordinates $(x,y)$ are across and up. On a circle of radius $r$, the point at angle $\\theta$ has $x=r\\cos\\theta$ and $y=r\\sin\\theta$.",
        ...(neg
          ? [
              "A negative $r$ means: face the angle, then step backward. Keeping the minus sign in both formulas does exactly that.",
            ]
          : []),
        `From the unit circle, $\\cos${piTex(deg)}=${trigTex(trig(deg).c)}$ and $\\sin${piTex(deg)}=${trigTex(trig(deg).s)}$.`,
        `Multiply: $x=${s * R}\\cdot ${trigTex(trig(deg).c)}=${signed(X)}$ and $y=${s * R}\\cdot ${trigTex(trig(deg).s)}=${signed(Y)}$.`,
        `So the Cartesian point is $${pt(X, Y)}$.`,
      ],
      correct: ptT(X, Y),
      wrong: [
        [
          ptT(Y, X),
          "The coordinates are swapped. $x$ uses cosine and $y$ uses sine.",
        ],
        [
          ptT(flip(X), Y),
          "The $x$-coordinate has the wrong sign. Find the sign of $x=r\\cos\\theta$ from the angle's quadrant and the sign of $r$.",
        ],
        [
          ptT(X, flip(Y)),
          "The $y$-coordinate has the wrong sign. Find the sign of $y=r\\sin\\theta$ from the angle's quadrant and the sign of $r$.",
        ],
        [
          ptT(tInt(R), tInt(R)),
          "This uses $r$ for both coordinates, ignoring the angle. Multiply $r$ by the cosine and by the sine.",
        ],
        ...(neg
          ? ([
              [
                ptT(p.x, p.y),
                "This ignores the negative $r$. A negative $r$ moves the point the opposite way along the angle, flipping both signs.",
              ],
            ] as Wrong[])
          : []),
      ],
    };
  }
  if (variant === 1) {
    const deg = pick(r, ANGLES);
    const p = rect(R, deg);
    const alt = (d: number, rad = R) => M(pol(rad, mod360(d)));
    const d = mod360(deg);
    const rho = d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
    return {
      variant,
      walkthrough: circleReading((deg * Math.PI) / 180, { radius: R }),
      prompt: `Write the Cartesian point $${pt(p.x, p.y)}$ in polar coordinates $(r,\\theta)$ with $r>0$ and $0\\le\\theta<2\\pi$.`,
      hint: `Find the distance $r=\\sqrt{x^2+y^2}$ for $x=${signed(p.x)}$ and $y=${signed(p.y)}$. Then pick the angle whose cosine is $x/r$ and whose sine is $y/r$; check the quadrant from the signs.`,
      explanation: [
        POLAR,
        `The distance from the origin comes from the Pythagorean theorem: $r=\\sqrt{(${signed(p.x)})^2+(${signed(p.y)})^2}=${R}$.`,
        `Since $x=r\\cos\\theta$ and $y=r\\sin\\theta$, divide by $r$: $\\cos\\theta=\\frac{x}{r}=${trigTex(trig(deg).c)}$ and $\\sin\\theta=\\frac{y}{r}=${trigTex(trig(deg).s)}$.`,
        `The signs of $x$ and $y$ fix the quadrant. The angle from 0 up to $2\\pi$ with these values is $${piTex(deg)}$.`,
        `So the polar point is $${pol(R, d)}$.`,
      ],
      correct: M(pol(R, d)),
      wrong: [
        [
          alt(rho),
          "This is only the reference angle, which ignores the quadrant. Use the signs of $x$ and $y$ to place the angle.",
        ],
        [
          alt(d + 180),
          "That direction is opposite, a half turn off. Both signs would be reversed.",
        ],
        [
          alt(360 - d),
          "That angle reflects the point across the $x$-axis, which reverses the sign of $y$.",
        ],
        [
          alt(180 - d),
          "That angle reflects the point across the $y$-axis, which reverses the sign of $x$.",
        ],
        [
          alt(d + 90),
          "That angle is a quarter turn off. $\\cos\\theta$ must equal $x/r$ and $\\sin\\theta$ must equal $y/r$.",
        ],
        [
          alt(d - 90),
          "That angle is a quarter turn off. $\\cos\\theta$ must equal $x/r$ and $\\sin\\theta$ must equal $y/r$.",
        ],
        [
          alt(90 - d),
          "That angle swaps cosine and sine. $x$ goes with cosine and $y$ with sine.",
        ],
      ],
    };
  }
  const deg = pick(r, OBLIQUE);
  if (variant === 2) {
    const turn = r(0, 1) === 0;
    const same = turn ? M(pol(-R, mod360(deg + 180))) : M(pol(R, deg + 360));
    return {
      variant,
      walkthrough: circleReading((deg * Math.PI) / 180, { radius: R }),
      prompt: `The polar point $${pol(R, deg)}$ can be named in more than one way. Which pair names the same point?`,
      hint: `For $${pol(R, deg)}$, adding $2\\pi$ to the angle turns a full circle and returns to the same direction. A negative $r$ means moving the opposite way along the angle, which is the same as turning by $\\pi$.`,
      explanation: [
        POLAR,
        `Adding $2\\pi$, one full turn, to the angle faces the same direction again. So $(${R}, ${piTex(deg + 360)})$ is the same point.`,
        `A negative $r$ means stepping backward. Turning by $\\pi$, a half turn, and stepping backward lands in the same place: $(${-R}, ${piTex(mod360(deg + 180))})$.`,
        `So the pair that names the same point is $${turn ? pol(-R, mod360(deg + 180)) : pol(R, deg + 360)}$.`,
      ],
      correct: same,
      wrong: [
        [
          M(pol(-R, deg)),
          "This only flips $r$. A negative $r$ alone puts the point on the opposite side; the angle must also turn by $\\pi$.",
        ],
        [
          M(pol(R, mod360(deg + 180))),
          "This only turns the angle. Turning by $\\pi$ with the same positive $r$ lands on the opposite side.",
        ],
        [
          M(pol(-R, deg + 360)),
          "A full turn does not change the direction, so the negative $r$ still flips the point to the other side.",
        ],
        [
          M(pol(R, mod360(-deg))),
          "This negates the angle, which reflects the point across the horizontal axis.",
        ],
      ],
    };
  }
  const q = mod360(deg + 180);
  return {
    variant: 3,
    walkthrough: circleReading((deg * Math.PI) / 180, { radius: -R }),
    prompt: `The polar point $${pol(-R, deg)}$ has a negative $r$. Which pair with $r>0$ names the same point?`,
    hint: `A negative $r$ means moving $${R}$ units in the direction opposite to $\\theta$. Which angle points in that opposite direction?`,
    explanation: [
      POLAR,
      `A negative $r$ means: face the angle, then step backward. With $r=${-R}$, the point is ${R} units from the origin, opposite to $${piTex(deg)}$.`,
      `The opposite direction is a half turn away: add $\\pi$. $${piTex(deg)}+\\pi=${piTex(q)}$, after removing any full turn of $2\\pi$.`,
      `So the same point with $r>0$ is $${pol(R, q)}$.`,
    ],
    correct: M(pol(R, q)),
    wrong: [
      [
        M(pol(R, deg)),
        "This just drops the minus sign, which moves the point to the other side of the origin.",
      ],
      [
        M(pol(R, mod360(360 - deg))),
        "This reflects the angle across the $x$-axis. A negative $r$ needs a half turn instead.",
      ],
      [
        M(pol(R, mod360(deg + 90))),
        "This turns a quarter circle. To reverse direction, turn by half a circle, $\\pi$.",
      ],
      [
        M(pol(R, mod360(180 - deg))),
        "This uses $\\pi$ minus the angle, a reflection. Add $\\pi$ to the angle instead.",
      ],
    ],
  };
}

// --------------------------------------------------------------- parametric
function parametricCase(r: Random): Spec {
  const variant = r(0, 4);
  const x0 = nonzero(r, 6);
  const y0 = nonzero(r, 6);
  let a: number, b: number;
  do {
    a = nonzero(r, 5);
    b = nonzero(r, 5);
  } while (Math.abs(a) === Math.abs(b));
  const ptLabel = (x: number, y: number) => M(pt(x, y));
  if (variant === 0) {
    const t0 = r(2, 5);
    const X = x0 + a * t0;
    const Y = y0 + b * t0;
    return {
      variant,
      walkthrough: displacement(x0, y0, a * t0, b * t0),
      prompt: `A drone's position, in meters, at time $t$ seconds is $x(t)=${constFirst(x0, a, "t")}$, $y(t)=${constFirst(y0, b, "t")}$. Where is the drone at $t=${t0}$ s?`,
      hint: `Substitute $t=${t0}$ into $x(t)$ and into $y(t)$ separately. Each gives one coordinate.`,
      explanation: [
        PARAMETRIC,
        `To find the position at $t=${t0}$, substitute ${t0} for $t$ in each equation separately.`,
        `$x(${t0})=${x0}+(${a})(${t0})=${X}$.`,
        `$y(${t0})=${y0}+(${b})(${t0})=${Y}$.`,
        `So at $t=${t0}$ s the drone is at $${pt(X, Y)}$, in meters.`,
      ],
      correct: ptLabel(X, Y),
      wrong: [
        [
          ptLabel(a * t0, b * t0),
          "This leaves out the starting position. Add the constant terms, $x(0)$ and $y(0)$.",
        ],
        [
          ptLabel(x0 + a, y0 + b),
          "This is the position after 1 second. Multiply the rates by $t=" +
            t0 +
            "$.",
        ],
        [
          ptLabel(Y, X),
          "The coordinates are swapped. The first coordinate comes from $x(t)$.",
        ],
        [
          ptLabel(x0 + a * t0, y0 + b),
          "This substitutes into $x(t)$ only. Use $t=" +
            t0 +
            "$ in both coordinates.",
        ],
      ],
    };
  }
  if (variant === 1) {
    const xx = x0;
    const k = y0 * a - b * xx;
    const line = (m: number, d: number, c: number, e: number) => {
      // y = (m/d) x + (c/e)
      const ms = tFrac(m, d);
      const cs = tFrac(c, e);
      const mid = ms.body === "1" ? "x" : `${ms.body}x`;
      const first = `${ms.neg ? "-" : ""}${mid}`;
      if (isZero(cs)) return M(`y=${first}`);
      return M(`y=${first}${cs.neg ? "-" : "+"}${cs.body}`);
    };
    return {
      variant,
      walkthrough: displacement(x0, y0, a, b),
      prompt: `A drone's position, in meters, is $x(t)=${constFirst(x0, a, "t")}$, $y(t)=${constFirst(y0, b, "t")}$. Eliminate $t$ to write the path as $y$ in terms of $x$.`,
      hint: `Solve $x(t)=${constFirst(x0, a, "t")}$ for $t$ in terms of $x$, then substitute that expression into $y(t)$.`,
      explanation: [
        PARAMETRIC,
        "To eliminate $t$ means to write one equation linking $x$ and $y$ with no $t$. Solve one equation for $t$, then substitute.",
        `From $x=${constFirst(x0, a, "t")}$, subtract ${x0} and divide by ${a}: $t=\\frac{x-${x0 < 0 ? `(${x0})` : x0}}{${a}}$.`,
        `Substitute into $y=${constFirst(y0, b, "t")}$: $y=${y0}+${b < 0 ? `(${b})` : b}\\cdot\\frac{x-${x0 < 0 ? `(${x0})` : x0}}{${a}}$.`,
        `Distribute and combine the constants. The path is the line ${line(b, a, k, a)}, with slope $\\frac{${b}}{${a}}$: the change in $y$ for each 1 unit of $x$.`,
      ],
      correct: line(b, a, k, a),
      wrong: [
        [
          line(a, b, y0 * b - a * x0, b),
          "The slope is upside down. It is the change in $y$ per change in $x$: $y$'s rate divided by $x$'s rate.",
        ],
        [
          line(b, a, y0 * a, a),
          "This skips the starting $x$. Subtract it before dividing: $t=(x-x(0))\\div a$.",
        ],
        [
          line(b, a, y0 * a + b * x0, a),
          "The constant has a sign error. The $x(0)$ term is subtracted, so the intercept is $y(0)-\\frac{b}{a}x(0)$.",
        ],
        [
          line(a * b, 1, k, a),
          "This multiplies the rates. The slope divides $y$'s rate by $x$'s rate.",
        ],
      ],
    };
  }
  if (variant === 2) {
    const trip = r(0, 1) === 0;
    let sa = a;
    let sb = b;
    if (trip) {
      const [p, q] = pick(r, [
        [3, 4],
        [4, 3],
        [5, 12],
        [12, 5],
      ] as const);
      sa = p * (r(0, 1) ? 1 : -1);
      sb = q * (r(0, 1) ? 1 : -1);
    }
    const n = sa * sa + sb * sb;
    const unit = (t: string) => M(`${t}\\text{ m/s}`);
    return {
      variant,
      walkthrough: displacement(x0, y0, sa, sb),
      prompt: `A drone's position, in meters, is $x(t)=${constFirst(x0, sa, "t")}$, $y(t)=${constFirst(y0, sb, "t")}$ with $t$ in seconds. What is its constant speed, in simplest exact form?`,
      hint: `Each second, $x$ changes by ${Math.abs(sa)} meters and $y$ changes by ${Math.abs(sb)} meters. The speed is the length of that one-second step.`,
      explanation: [
        PARAMETRIC,
        "Speed is distance moved per second. The coefficient of $t$ in each equation is how much that coordinate changes each second.",
        `In each second $x$ changes by ${sa} m and $y$ changes by ${sb} m. These are the legs of a right triangle.`,
        `The actual step is the diagonal, the hypotenuse. By the Pythagorean theorem it is $\\sqrt{(${sa})^2+(${sb})^2}=\\sqrt{${n}}$ m.`,
        `So the drone's speed is $${sqrtTex(n)}$ m/s.`,
      ],
      correct: unit(sqrtTex(n)),
      wrong: [
        [
          unit(String(Math.abs(sa) + Math.abs(sb))),
          "This adds the two changes. The step is diagonal, so combine them with the Pythagorean theorem.",
        ],
        [unit(String(n)), "That is the speed squared. Take the square root."],
        [
          unit(String(Math.max(Math.abs(sa), Math.abs(sb)))),
          "This uses only the larger change. Both coordinates change, so both contribute to the speed.",
        ],
        [
          unit(sqrtTex(Math.abs(sa) + Math.abs(sb))),
          "This adds before squaring. Square each rate first, then add, then take the root.",
        ],
      ],
    };
  }
  if (variant === 3) {
    const t0 = r(2, 6);
    const useX = r(0, 1) === 0;
    const [c0, c1, name] = useX ? [x0, a, "x"] : [y0, b, "y"];
    const target = c0 + c1 * t0;
    return {
      variant,
      walkthrough: displacement(x0, y0, a * t0, b * t0),
      prompt: `A drone's position, in meters, is $x(t)=${constFirst(x0, a, "t")}$, $y(t)=${constFirst(y0, b, "t")}$ with $t$ in seconds. At what time is its $${name}$-coordinate ${target}?`,
      hint: `Set $${name}(t)=${target}$ and solve the equation for $t$. Only the $${name}$-equation matters here.`,
      explanation: [
        PARAMETRIC,
        `The question is about the $${name}$-coordinate, so only $${name}(t)$ matters. Set it equal to ${target}: $${constFirst(c0, c1, "t")}=${target}$.`,
        `Subtract ${c0} from both sides to undo the starting value: $${c1}t=${target - c0}$.`,
        `Divide both sides by ${c1}, the rate, to get $t$ alone: $t=${t0}$.`,
        `So the $${name}$-coordinate is ${target} at $t=${t0}$ seconds.`,
      ],
      correct: M(`${t0}\\text{ s}`),
      wrong: [
        [
          M(
            `${tFrac(target, c1).neg ? "-" : ""}${tFrac(target, c1).body}\\text{ s}`,
          ),
          "This divides without subtracting first. Subtract the starting value, then divide by the rate.",
        ],
        [
          M(
            `${tFrac(target + c0, c1).neg ? "-" : ""}${tFrac(target + c0, c1).body}\\text{ s}`,
          ),
          "This adds the starting value. To undo it, subtract it.",
        ],
        [
          M(`${target - c0}\\text{ s}`),
          "This stops before dividing. Divide by the rate $" +
            c1 +
            "$ after subtracting.",
        ],
        [
          M(`${-t0}\\text{ s}`),
          "The sign is wrong. Keep each sign when subtracting and dividing by the rate.",
        ],
        [
          M(`${(target - c0) * c1}\\text{ s}`),
          "This multiplies by the rate. To undo multiplying by the rate, divide.",
        ],
        [
          M(`${t0 + 1}\\text{ s}`),
          "This is off by one second. Substitute it back: it does not give the target value.",
        ],
      ],
    };
  }
  const horizontal = a > 0 ? "right" : "left";
  const vertical = b > 0 ? "up" : "down";
  const steep = Math.abs(b) > Math.abs(a);
  const stmt = (h: string, v: string, s: boolean) =>
    `Moves ${h} and ${v}, ${s ? "faster vertically than horizontally" : "faster horizontally than vertically"}`;
  const flip = (w: string) =>
    ({ right: "left", left: "right", up: "down", down: "up" })[w]!;
  return {
    variant: 4,
    walkthrough: displacement(x0, y0, a, b),
    prompt: `A drone's position, in meters, is $x(t)=${constFirst(x0, a, "t")}$, $y(t)=${constFirst(y0, b, "t")}$, with $x$ increasing to the right and $y$ increasing upward. Which statement describes its motion?`,
    hint: `In $x(t)=${constFirst(x0, a, "t")}$ and $y(t)=${constFirst(y0, b, "t")}$, the coefficient of $t$ in $x(t)$ is the change in $x$ each second, and the same for $y(t)$. Compare their signs for direction and their sizes for which is faster.`,
    explanation: [
      PARAMETRIC,
      "The coefficient of $t$, the number multiplying $t$, is how much that coordinate changes each second. Its sign gives the direction.",
      `$x$ changes by ${a} m each second: ${a > 0 ? "increasing, so the drone moves right" : "decreasing, so the drone moves left"}.`,
      `$y$ changes by ${b} m each second: ${b > 0 ? "increasing, so the drone moves up" : "decreasing, so the drone moves down"}.`,
      `Compare sizes, ignoring signs: $|${b}|${steep ? ">" : "<"}|${a}|$. So it moves faster ${steep ? "vertically" : "horizontally"}.`,
      `The correct description: ${stmt(horizontal, vertical, steep).toLowerCase()}.`,
    ],
    correct: stmt(horizontal, vertical, steep),
    wrong: [
      [
        stmt(flip(horizontal), vertical, steep),
        "The horizontal direction is reversed. A positive rate for $x$ means moving right; a negative rate means moving left.",
      ],
      [
        stmt(horizontal, flip(vertical), steep),
        "The vertical direction is reversed. A positive rate for $y$ means moving up; a negative rate means moving down.",
      ],
      [
        stmt(horizontal, vertical, !steep),
        "This compares the rates the wrong way. Compare their sizes, ignoring signs: the larger size is the faster direction.",
      ],
    ],
  };
}

// ------------------------------------------------------------------- conics
type Conic = "circle" | "ellipse" | "parabola" | "hyperbola";
const NAMES: Record<Conic, string> = {
  circle: "Circle",
  ellipse: "Ellipse",
  parabola: "Parabola",
  hyperbola: "Hyperbola",
};
const WHY: Record<Conic, Record<Conic, string>> = {
  circle: {
    circle: "",
    ellipse:
      "An ellipse has different denominators under $x$ and $y$. Here the two squared terms have the same coefficient.",
    parabola:
      "A parabola has only one squared variable. Both $x$ and $y$ are squared here.",
    hyperbola:
      "A hyperbola has a minus sign between the squared terms. Here they are added.",
  },
  ellipse: {
    ellipse: "",
    circle:
      "A circle needs equal denominators. These differ, so the graph is stretched into an ellipse.",
    parabola:
      "A parabola has only one squared variable. Both are squared here.",
    hyperbola:
      "A hyperbola has a minus sign between the squared terms. Here they are added.",
  },
  parabola: {
    parabola: "",
    circle:
      "A circle has both $x$ and $y$ squared. Only one variable is squared here.",
    ellipse:
      "An ellipse has both $x$ and $y$ squared. Only one variable is squared here.",
    hyperbola:
      "A hyperbola has both $x$ and $y$ squared. Only one variable is squared here.",
  },
  hyperbola: {
    hyperbola: "",
    circle: "A circle adds its squared terms. Here one is subtracted.",
    ellipse: "An ellipse adds its squared terms. Here one is subtracted.",
    parabola:
      "A parabola has only one squared variable. Both are squared here.",
  },
};
const frac2 = (num: string, den: number) => `\\frac{${num}}{${den}}`;
function conicCase(r: Random): Spec {
  const variant = r(0, 4);
  const hk = () => {
    let h: number, k: number;
    do {
      h = r(-5, 5);
      k = r(-5, 5);
    } while (h === 0 || k === 0 || Math.abs(h) === Math.abs(k));
    return [h, k] as const;
  };
  if (variant === 0) {
    const kind = pick(r, [
      "circle",
      "ellipse",
      "parabola",
      "hyperbola",
    ] as const);
    const [h, k] = hk();
    let eq: string;
    let diagram: Scene;
    let reason: string;
    if (kind === "circle") {
      const rr = pick(r, [4, 9, 16, 25] as const);
      diagram = conic(h, k, Math.sqrt(rr), Math.sqrt(rr), "ellipse");
      eq =
        r(0, 1) === 0
          ? `${sq("x", h)}+${sq("y", k)}=${rr}`
          : `${frac2(sq("x", h), rr)}+${frac2(sq("y", k), rr)}=1`;
      reason =
        "Both variables are squared, the terms are added, and the coefficients are equal, so the graph is a circle.";
    } else if (kind === "ellipse") {
      const [A, B] = pick(r, [
        [9, 4],
        [16, 9],
        [25, 16],
        [4, 9],
        [9, 25],
        [16, 4],
      ] as const);
      diagram = conic(h, k, Math.sqrt(A), Math.sqrt(B), "ellipse");
      eq = `${frac2(sq("x", h), A)}+${frac2(sq("y", k), B)}=1`;
      reason =
        "Both variables are squared and added, with different denominators, so the graph is an ellipse.";
    } else if (kind === "hyperbola") {
      const [A, B] = pick(r, [
        [9, 4],
        [16, 9],
        [4, 4],
        [9, 16],
      ] as const);
      const horizontal = r(0, 1) === 0;
      diagram = horizontal
        ? conic(h, k, Math.sqrt(A), Math.sqrt(B), "hyperbola")
        : conic(h, k, Math.sqrt(B), Math.sqrt(A), "hyperbola", true);
      eq = horizontal
        ? `${frac2(sq("x", h), A)}-${frac2(sq("y", k), B)}=1`
        : `${frac2(sq("y", k), B)}-${frac2(sq("x", h), A)}=1`;
      reason =
        "Both variables are squared and one term is subtracted, so the graph is a hyperbola.";
    } else {
      const c = pick(r, [4, 8, -4, -8, 12, -12] as const);
      const horizontal = r(0, 1) === 0;
      diagram = conic(h, k, c, 0, "parabola", horizontal);
      eq = horizontal
        ? `${sq("x", h)}=${c}(${shift("y", k)})`
        : `${sq("y", k)}=${c}(${shift("x", h)})`;
      reason =
        "Only one variable is squared and the other appears to the first power, so the graph is a parabola.";
    }
    return {
      variant,
      walkthrough: diagram,
      prompt: `What kind of conic section is the graph of $${eq}$?`,
      hint: `Check which variables are squared in $${eq}$. If both are, look at the sign between the squared terms and whether their denominators or coefficients are equal.`,
      explanation: [
        CONIC,
        "The equation tells them apart. Check which variables are squared, then how the squared terms are combined.",
        "Both squared and added: a circle if the coefficients match, an ellipse if not. Both squared with a minus sign between: a hyperbola. Only one squared: a parabola.",
        reason,
        `So the graph of $${eq}$ is ${withArticle(NAMES[kind].toLowerCase())}.`,
      ],
      correct: NAMES[kind],
      wrong: (Object.keys(NAMES) as Conic[])
        .filter((c) => c !== kind)
        .map((c) => [NAMES[c], WHY[kind][c]] as Wrong),
    };
  }
  if (variant === 1 || variant === 2) {
    const [h, k] = hk();
    let a: number, b: number;
    do {
      a = r(2, 6);
      b = r(2, 6);
    } while (a === b);
    const eq = `${frac2(sq("x", h), a * a)}+${frac2(sq("y", k), b * b)}=1`;
    if (variant === 1) {
      return {
        variant,
        walkthrough: conic(h, k, a, b, "ellipse"),
        prompt: `Find the center of the ellipse $${eq}$.`,
        hint: `The center is the point that makes both squared expressions zero. Which $x$ makes $${shift("x", h)}$ equal 0, and which $y$ makes $${shift("y", k)}$ equal 0?`,
        explanation: [
          "An ellipse is an oval. In $\\frac{(x-h)^2}{a^2}+\\frac{(y-k)^2}{b^2}=1$, the center is $(h,k)$, the point where both squared parts are zero.",
          `$${shift("x", h)}=0$ when $x=${h}$. Note the sign flips: the equation subtracts $h$.`,
          `$${shift("y", k)}=0$ when $y=${k}$.`,
          `So the center of the ellipse is $${pt(h, k)}$.`,
        ],
        correct: M(pt(h, k)),
        wrong: [
          [
            M(pt(-h, -k)),
            "Both signs are reversed. The sign inside the parentheses is opposite to the coordinate: $x+3$ means $x=-3$.",
          ],
          [
            M(pt(k, h)),
            "The coordinates are swapped. The center is $(h,k)$ with the $x$-coordinate first.",
          ],
          [
            M(pt(a * a, b * b)),
            "These are the denominators, which set the size of the ellipse, not its center.",
          ],
          [
            M(pt(-k, -h)),
            "This swaps the coordinates and their signs. Read $x$ from the $x$ term, with the opposite sign of what appears inside.",
          ],
        ],
      };
    }
    const wide = a > b;
    const L = wide ? a : b;
    const ends = (d: number, horiz: boolean) =>
      horiz
        ? `${M(pt(h - d, k))} and ${M(pt(h + d, k))}`
        : `${M(pt(h, k - d))} and ${M(pt(h, k + d))}`;
    const S = wide ? b : a;
    return {
      variant,
      walkthrough: conic(h, k, a, b, "ellipse"),
      prompt: `The ellipse $${eq}$ has a longer axis. Which points are the ends of its longer axis?`,
      hint: `In $${eq}$, compare the denominators under $(x...)^2$ and $(y...)^2$. The longer axis lies along the variable with the larger denominator, and its ends are the square root of that denominator away from the center.`,
      explanation: [
        "An ellipse is an oval. Its longer axis is the longest segment through the center; its ends are the farthest points from the center.",
        `The center is $${pt(h, k)}$, the point that makes both squared parts zero.`,
        `The denominators are ${a * a} (under $x$) and ${b * b} (under $y$). The larger, ${L * L}, sits under $${wide ? "x" : "y"}$, so the oval is stretched ${wide ? "sideways" : "up and down"}.`,
        `The distance from the center to each end is the square root of that denominator: $\\sqrt{${L * L}}=${L}$.`,
        `Move ${L} ${wide ? "left and right" : "down and up"} from the center. The ends of the longer axis are ${ends(L, wide)}.`,
      ],
      correct: ends(L, wide),
      wrong: [
        [
          ends(S, wide),
          "This uses the shorter half-length. The longer axis uses the square root of the larger denominator.",
        ],
        [
          ends(L * L, wide),
          "This moves by the denominator itself. Take its square root to find the distance from the center.",
        ],
        [
          ends(L, !wide),
          "This goes in the wrong direction. The longer axis lies along the variable with the larger denominator.",
        ],
        [
          ends(S, !wide),
          "Those are the ends of the shorter axis, which uses the smaller denominator.",
        ],
      ],
    };
  }
  if (variant === 3) {
    const [h, k] = hk();
    const r2 = pick(r, [4, 5, 9, 10, 16, 20, 25] as const);
    const D = -2 * h;
    const E = -2 * k;
    const F = h * h + k * k - r2;
    const gen = `x^2+y^2${D === 0 ? "" : `${D < 0 ? "-" : "+"}${Math.abs(D) === 1 ? "" : Math.abs(D)}x`}${E < 0 ? "-" : "+"}${Math.abs(E)}y${F === 0 ? "" : `${F < 0 ? "-" : "+"}${Math.abs(F)}`}=0`;
    const lbl = (x: number, y: number, rad: string) =>
      `Center ${M(pt(x, y))}, radius ${M(rad)}`;
    const wrongR = h * h + k * k + F;
    return {
      variant,
      walkthrough: conic(h, k, Math.sqrt(r2), Math.sqrt(r2), "ellipse"),
      prompt: `Complete the square to find the center and radius of the circle $${gen}$.`,
      hint: `Group the $x$ terms and the $y$ terms of $${gen}$, move ${F === 0 ? "nothing" : "the constant term"} to the right side, and add the square of half the $x$ coefficient and the square of half the $y$ coefficient to both sides.`,
      explanation: [
        "A circle with center $(h,k)$ and radius $r$ has equation $(x-h)^2+(y-k)^2=r^2$. Completing the square rewrites the given equation in that form.",
        `Group the $x$ terms and the $y$ terms, and move the constant to the right: $(x^2${D < 0 ? "-" : "+"}${Math.abs(D)}x)+(y^2${E < 0 ? "-" : "+"}${Math.abs(E)}y)=${-F}$.`,
        `Completing the square means adding the square of half the $x$ coefficient, which makes a perfect square $(x-h)^2$. Do the same for $y$.`,
        `Add $(${D / 2})^2=${h * h}$ and $(${E / 2})^2=${k * k}$ to both sides, to keep the equation balanced: $${sq("x", h)}+${sq("y", k)}=${r2}$.`,
        `Read the form: the center is $${pt(h, k)}$, and the radius is $\\sqrt{${r2}}=${sqrtTex(r2)}$, since the right side is $r^2$.`,
      ],
      correct: lbl(h, k, sqrtTex(r2)),
      wrong: [
        [
          lbl(-h, -k, sqrtTex(r2)),
          "The center's signs are reversed. The center has the opposite sign of the number inside the parentheses: $x-3$ gives $x=3$.",
        ],
        [
          lbl(h, k, String(r2)),
          "This uses $r^2$ as the radius. The right side is the radius squared, so take its square root.",
        ],
        [
          lbl(2 * h, 2 * k, sqrtTex(r2)),
          "This uses the whole coefficient. Half of the coefficient gives the shift.",
        ],
        ...(wrongR > 0
          ? [
              [
                lbl(h, k, sqrtTex(wrongR)),
                "This forgets to move the constant. Move it to the right side, changing its sign, before taking the square root.",
              ] as Wrong,
            ]
          : []),
      ],
    };
  }
  const [h, k] = hk();
  const [A, B] = pick(r, [
    [4, 9],
    [9, 4],
    [1, 4],
    [4, 1],
    [2, 3],
    [3, 2],
    [1, 9],
    [9, 1],
  ] as const);
  const D = -2 * A * h;
  const E = -2 * B * k;
  const K = pick(r, [4, 8, 12, 16, 36] as const);
  const F = A * h * h + B * k * k - K;
  const coef = (c: number, v: string, first: boolean) =>
    c === 0
      ? ""
      : `${c < 0 ? "-" : first ? "" : "+"}${Math.abs(c) === 1 ? "" : Math.abs(c)}${v}`;
  const gen = `${coef(A, "x^2", true)}${coef(B, "y^2", false)}${coef(D, "x", false)}${coef(E, "y", false)}${F === 0 ? "" : `${F < 0 ? "-" : "+"}${Math.abs(F)}`}=0`;
  return {
    variant: 4,
    walkthrough: conic(h, k, Math.sqrt(K / A), Math.sqrt(K / B), "ellipse"),
    prompt: `The graph of $${gen}$ is an ellipse. Complete the square in $x$ and in $y$ to find its center.`,
    hint: `Group the $x$ terms and factor out ${A === 1 ? "the coefficient 1" : `${A}`}, then do the same for the $y$ terms with ${B}. Complete each square inside its own parentheses.`,
    explanation: [
      "The center of an ellipse is the point where both squared parts of its standard form are zero. Completing the square produces those squared parts.",
      `Group the $x$ terms and the $y$ terms, and factor out each squared term's coefficient: $${A}(x^2${D / A < 0 ? "-" : "+"}${Math.abs(D / A)}x)+${B}(y^2${E / B < 0 ? "-" : "+"}${Math.abs(E / B)}y)=${-F}$.`,
      "Inside each bracket, add the square of half the $x$ (or $y$) coefficient. That makes a perfect square.",
      `This gives $${A}${sq("x", h)}+${B}${sq("y", k)}=${-F + A * h * h + B * k * k}$. The amounts added inside are multiplied by ${A} and ${B}, so the same amounts go on the right.`,
      `Both squared parts are zero at $${pt(h, k)}$. So the center of the ellipse is $${pt(h, k)}$.`,
    ],
    correct: M(pt(h, k)),
    wrong: [
      [
        M(pt(-h, -k)),
        "Both signs are reversed. The center has the opposite sign of the number inside the parentheses.",
      ],
      [
        M(pt(A * h, B * k)),
        "This skips factoring out the squared terms' coefficients. Half of the linear coefficient is $\\frac{D}{2A}$, not $\\frac{D}{2}$.",
      ],
      [
        M(pt(2 * h, 2 * k)),
        "This uses the whole coefficient. The shift is half the coefficient, after factoring out the squared term's coefficient.",
      ],
      [
        M(pt(-A * h, -B * k)),
        "This skips dividing by the squared term's coefficient and flips the signs. Divide first, then halve.",
      ],
    ],
  };
}

// ----------------------------------------------------------------- parabolas
function parabolaCase(r: Random): Spec {
  const variant = r(0, 4);
  const h = r(-5, 5);
  const k = nonzero(r, 5);
  const p = nonzero(r, 4);
  const eqn = (hh: number, kk: number, c: number, horizontal = false) =>
    horizontal
      ? `${sq("y", kk)}=${c}${kk === undefined ? "" : hh === 0 ? "x" : `(${shift("x", hh)})`}`
      : `${sq("x", hh)}=${c}${kk === 0 ? "y" : `(${shift("y", kk)})`}`;
  const focusY = k + p;
  const directrixY = k - p;
  const line = (n: number) => `y=${n}`;
  if (variant === 0) {
    return {
      variant,
      prompt: `A parabola has focus $${pt(h, focusY)}$ and directrix $${line(directrixY)}$. Choose its equation.`,
      hint: `The vertex is halfway between the focus and the directrix. Find the midpoint of the $y$-values ${focusY} and ${directrixY}, then find $p$, the signed distance from the vertex to the focus.`,
      explanation: [
        PARABOLA,
        `The vertex is halfway between the focus and the directrix: $(${h}, \\frac{${focusY}+(${directrixY})}{2})=${pt(h, k)}$.`,
        `$p$ is the signed distance from the vertex to the focus: positive when the focus is above. $p=${focusY}-(${k})=${p}$.`,
        `${PARABOLA_FORM} Substitute $h=${h}$, $k=${k}$ and $4p=${4 * p}$.`,
        `So the equation is $${eqn(h, k, 4 * p)}$.`,
      ],
      correct: M(eqn(h, k, 4 * p)),
      wrong: [
        [
          M(eqn(h, k, -4 * p)),
          "The sign of $p$ is reversed. $p$ is positive when the focus is above the vertex and negative when it is below.",
        ],
        [
          M(eqn(h, focusY, 4 * p)),
          "This puts the vertex at the focus. The vertex is halfway between the focus and the directrix.",
        ],
        [
          M(eqn(h, k, 8 * p)),
          "This uses the focus-to-directrix distance as $p$. $p$ is from the vertex to the focus, half of that.",
        ],
        [
          M(eqn(-h, k, 4 * p)),
          "The $x$-shift has the wrong sign. The vertex's $x$-coordinate $h$ enters as $x-h$.",
        ],
        [
          M(eqn(h, k, 2 * p)),
          "The coefficient is $4p$, not $2p$, in $(x-h)^2=4p(y-k)$.",
        ],
      ],
    };
  }
  if (variant === 1) {
    return {
      variant,
      prompt: `A parabola has focus $${pt(h, focusY)}$ and directrix $${line(directrixY)}$. What is its vertex?`,
      hint: `Every point on the parabola is equally far from the focus and the directrix, so the vertex lies halfway between them along the axis of symmetry. Here the focus height is ${focusY} and the directrix height is ${directrixY}.`,
      explanation: [
        PARABOLA,
        `The axis of symmetry, the line the parabola mirrors across, is the vertical line through the focus: $x=${h}$.`,
        `The vertex is on that line, halfway between $y=${focusY}$ and $y=${directrixY}$. Average them: $\\frac{${focusY}+(${directrixY})}{2}=${k}$.`,
        `So the vertex is $${pt(h, k)}$.`,
      ],
      correct: M(pt(h, k)),
      wrong: [
        [
          M(pt(h, focusY)),
          "This is the focus, which is not on the parabola. The vertex is halfway to the directrix.",
        ],
        [
          M(pt(h, directrixY)),
          "This is on the directrix, outside the parabola. The vertex is halfway between it and the focus.",
        ],
        [
          M(pt(h, focusY + directrixY)),
          "This adds the two $y$-values without halving. Average them: divide the sum by 2.",
        ],
        [
          M(pt(h, p)),
          "This uses $p$, a distance, as a coordinate. Take the midpoint of the two $y$-values.",
        ],
        [
          M(pt(h, k + 2 * p)),
          "The vertex lies between the focus and the directrix, so it is not beyond the focus.",
        ],
        [
          M(pt(h, 2 * p)),
          "The distance from focus to directrix is not a coordinate. The vertex is halfway along the axis.",
        ],
        [
          M(pt(k, h)),
          "The coordinates are swapped. The vertex's $x$-coordinate is the focus's $x$-coordinate.",
        ],
      ],
    };
  }
  if (variant === 2) {
    const form = r(0, 1) === 0 || h !== 0 || k !== 0;
    const eq = eqn(h, k, 4 * p);
    return {
      variant,
      prompt: `Find the focus of the parabola $${form ? eq : `x^2=${4 * p}y`}$.`,
      hint: `Compare $${form ? eq : `x^2=${4 * p}y`}$ with $(x-h)^2=4p(y-k)$. The vertex is $(h,k)$, the number in front of the $y$ bracket is $4p$, and the focus is $p$ units from the vertex along the axis of symmetry.`,
      explanation: [
        PARABOLA,
        PARABOLA_FORM,
        `Match the equation: the vertex is $${pt(h, k)}$ and $4p=${4 * p}$. Divide by 4: $p=${p}$.`,
        `${p > 0 ? "A positive" : "A negative"} $p$ means the parabola opens ${p > 0 ? "upward" : "downward"}, so the focus is ${Math.abs(p)} unit${Math.abs(p) === 1 ? "" : "s"} ${p > 0 ? "above" : "below"} the vertex.`,
        `So the focus is $${pt(h, focusY)}$.`,
      ],
      correct: M(pt(h, focusY)),
      wrong: [
        [
          M(pt(h, k + 4 * p)),
          "This moves $4p$ instead of $p$. The number in front is $4p$, so divide by 4 to find $p$.",
        ],
        [
          M(pt(h, directrixY)),
          "That point is on the directrix side, outside the curve. The focus is inside the curve.",
        ],
        [
          M(pt(-h, focusY)),
          "The $x$-coordinate has the wrong sign. The vertex's $x$-coordinate is the opposite of the number inside $(x\\pm h)$.",
        ],
        [
          M(pt(h + p, k)),
          "This moves sideways. The focus lies on the axis of symmetry, which is vertical for $(x-h)^2=4p(y-k)$.",
        ],
        [
          M(pt(h, k - 4 * p)),
          "This moves $4p$ the wrong way. Divide the coefficient by 4, then add it to the vertex's $y$-coordinate.",
        ],
      ],
    };
  }
  if (variant === 3) {
    return {
      variant,
      prompt: `Find the equation of the directrix of the parabola $${eqn(h, k, 4 * p)}$.`,
      hint: `In $${eqn(h, k, 4 * p)}$, the vertex is $(h,k)$ and $4p$ is the coefficient of the $y$ bracket. The directrix is a horizontal line $p$ units from the vertex on the side away from the focus.`,
      explanation: [
        PARABOLA,
        PARABOLA_FORM,
        `Match the equation: the vertex is $${pt(h, k)}$ and $4p=${4 * p}$, so $p=${p}$.`,
        `The focus is ${p > 0 ? "above" : "below"} the vertex. The directrix is the same distance on the other side: $|p|=${Math.abs(p)}$ units ${p > 0 ? "below" : "above"}, so $y=${k}-(${p})$.`,
        `So the directrix is the line $${line(directrixY)}$.`,
      ],
      correct: M(line(directrixY)),
      wrong: [
        [
          M(line(focusY)),
          "That is the horizontal line through the focus. The directrix is on the opposite side of the vertex.",
        ],
        [
          M(line(k - 4 * p)),
          "This moves $4p$ from the vertex. Divide the coefficient by 4 and move $p$.",
        ],
        [
          M(line(-p)),
          "This starts from 0. The directrix is $p$ units from the vertex, so start from $k$.",
        ],
        [
          M(line(-k - p)),
          "This starts from $-k$. Measure from the vertex's $y$-coordinate $k$.",
        ],
      ],
    };
  }
  const horizontalEq = eqn(h, k, 4 * p, true);
  return {
    variant: 4,
    prompt: `The parabola $${horizontalEq}$ has a horizontal axis of symmetry, so the roles of $x$ and $y$ are exchanged: $(y-k)^2=4p(x-h)$. Find its focus.`,
    hint: `Match the equation to $(y-k)^2=4p(x-h)$ to find the vertex and $4p$. The focus lies $p$ units from the vertex along the horizontal axis of symmetry.`,
    explanation: [
      PARABOLA,
      "In $(y-k)^2=4p(x-h)$, $y$ is squared, so the parabola opens sideways. The vertex is $(h,k)$ and $p$ is the signed distance to the focus.",
      `Match the equation: the vertex is $${pt(h, k)}$ and $4p=${4 * p}$, so $p=${p}$.`,
      `The axis of symmetry is horizontal, so the focus moves ${Math.abs(p)} units ${p > 0 ? "right" : "left"} from the vertex.`,
      `So the focus is $${pt(h + p, k)}$.`,
    ],
    correct: M(pt(h + p, k)),
    wrong: [
      [
        M(pt(h, k + p)),
        "This moves up or down. This parabola opens sideways, so the focus moves horizontally.",
      ],
      [
        M(pt(h - p, k)),
        "This moves the wrong way. A positive $p$ puts the focus to the right of the vertex; a negative $p$, to the left.",
      ],
      [
        M(pt(h + 4 * p, k)),
        "This moves $4p$. The coefficient is $4p$, so divide by 4 first.",
      ],
      [
        M(pt(k + p, h)),
        "The coordinates are swapped. The vertex is $(h,k)$ with $x$ first.",
      ],
    ],
  };
}

// --------------------------------------------------------------- clause families
/** Own stream, not the content stream, so a classic draw reprints the old bytes. */
function clauseRandom(templateId: string, seed: string): Random {
  let counter = 0;
  return (lo, hi) => {
    const span = hi - lo + 1;
    const limit = Math.floor(0x100000000 / span) * span;
    let n: number;
    do
      n = createHash("sha256")
        .update(JSON.stringify([templateId, "clause-family", seed, counter++]))
        .digest()
        .readUInt32BE(0);
    while (n >= limit);
    return lo + (n % span);
  };
}
function weighted<T>(r: Random, items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((sum, [, w]) => sum + w, 0);
  let n = r(0, total - 1);
  for (const [value, w] of items) {
    if (n < w) return value;
    n -= w;
  }
  throw new Error("Empty weight table");
}
const legacyClause = (since: number) => {
  const version = generatingVersion();
  return version != null && version < since;
};
function stampClause(
  built: ComplexConicsCase,
  family: string,
): ComplexConicsCase {
  return {
    ...built,
    problem: {
      ...built.problem,
      variant: { id: family, axes: { clause: family } },
    },
  };
}
/** Exact r·(cos, sin). Figure pixels may use a square root; the key does not. */
function exactPart(radius: number, t: RR): Term {
  if (t.k === 0) return T(false, "0");
  const neg = t.k < 0;
  const num = Math.abs(t.k) * radius;
  if (num % 2 === 0) {
    const m = num / 2;
    if (t.rad === 1) return T(neg, String(m));
    if (m === 1) return T(neg, `\\sqrt{${t.rad}}`);
    return T(neg, `${m}\\sqrt{${t.rad}}`);
  }
  const top =
    t.rad === 1
      ? String(num)
      : num === 1
        ? `\\sqrt{${t.rad}}`
        : `${num}\\sqrt{${t.rad}}`;
  return T(neg, `\\frac{${top}}{2}`);
}
const fitLabel = (options: readonly string[], what: string) => {
  for (const label of options) if (label.length <= 120) return label;
  throw new Error(`${what} label is too long`);
};
const labelSet = (correct: string, wrong: Wrong[], what: string) => {
  const labels = [correct, ...wrong.map((w) => w[0])];
  if (labels.some((label) => label.length > 120 || label.length < 1))
    throw new Error(`${what} label length`);
  if (new Set(labels).size !== labels.length)
    throw new Error(`${what} duplicate choice`);
};
const refDeg = (deg: number) => {
  const d = mod360(deg);
  return d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
};
const reflectDeg = (deg: number) => mod360(360 - mod360(deg));
/** Display only. The choice key is the exact term, not this number. */
function partPixel(radius: number, t: RR) {
  return (t.k * radius * Math.sqrt(t.rad)) / 2;
}
function planeArrow(radius: number, deg: number): Scene {
  const t = trig(deg);
  const px = partPixel(radius, t.c);
  const py = partPixel(radius, t.s);
  const reach = Math.max(Math.abs(px), Math.abs(py), 1);
  const L = Math.max(2, Math.ceil(reach + 1));
  const g = graph({
    x: [-L, L],
    y: [-L, L],
    tick: L > 9 ? 2 : 1,
    axisNames: ["real", "imaginary"],
  })
    .id("g")
    .segment([0, 0], [px, py], { arrow: true, color: "accent" });
  if (Math.abs(px) > 1e-6 && Math.abs(py) > 1e-6)
    g.segment([0, 0], [px, 0], { dash: "dash" }).segment([px, 0], [px, py], {
      dash: "dash",
    });
  const arcR = Math.min(0.85, Math.hypot(px, py) * 0.4);
  const arc: Element | null =
    mod360(deg) !== 0 && arcR >= 0.25
      ? {
          type: "arc",
          center: [0, 0],
          r: arcR,
          from: 0,
          to: deg,
          stroke: "gold",
          width: 2,
        }
      : null;
  return composeScene(...(arc ? [g, arc] : [g])).build({
    title: "Complex plane with one arrow from 0",
  });
}
const magBody = (t: Term) =>
  t.body === "0" || /^\\d+$/.test(t.body) ? t.body : `(${t.body})`;
function regionLine(deg: number, rect: string) {
  const d = mod360(deg);
  const theta = piTex(deg);
  if (d === 0)
    return `$${theta}$ lies on the positive real axis, and so does $${rect}$.`;
  if (d === 180)
    return `$${theta}$ lies on the negative real axis, and so does $${rect}$.`;
  if (d === 90)
    return `$${theta}$ lies on the positive imaginary axis, and so does $${rect}$.`;
  if (d === 270)
    return `$${theta}$ lies on the negative imaginary axis, and so does $${rect}$.`;
  const q = d < 90 ? "I" : d < 180 ? "II" : d < 270 ? "III" : "IV";
  return `$${theta}$ is in quadrant ${q} and so is $${rect}$.`;
}
/** A false arctan claim. Never the key. Quadrant I would make the blind ratio true, so that case flips a sign. */
function arctanLine(x: Term, y: Term, deg: number) {
  const theta = piTex(deg);
  const ratio = (num: Term, den: Term) =>
    `$\\tan^{-1}\\!\\left(\\frac{${signed(num)}}{${signed(den)}}\\right)=${theta}$.`;
  if (x.body === "0") return `$\\tan^{-1}(${signed(y)})=${theta}$.`;
  if (deg === 0) return `$\\tan^{-1}(-1)=${theta}$.`;
  if (deg > 0 && deg < 90)
    return fitLabel(
      [ratio(T(!y.neg, y.body), x), `$\\tan^{-1}(-1)=${theta}$.`],
      "arctan",
    );
  return fitLabel([ratio(y, x), `$\\tan^{-1}(-1)=${theta}$.`], "arctan");
}
const SAME_DEGS = [
  0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330,
] as const;
const SAME_RADII = [2, 3, 4, 5, 6, 8] as const;
export type SameNumberInput = {
  r: number;
  /** Shown polar angle, in degrees. In mismatch mode this is the decoy. */
  deg: number;
  mode: "match" | "mismatch";
};
export function sameNumberSpec(input: SameNumberInput): Spec {
  const radius = input.r;
  const shown = mod360(input.deg);
  const trueDeg = input.mode === "match" ? shown : reflectDeg(shown);
  if (input.mode === "mismatch" && trueDeg === shown)
    throw new Error("Mismatch needs a different quadrant");
  const truth = trig(trueDeg);
  const shownT = trig(shown);
  const x = exactPart(radius, truth.c);
  const y = exactPart(radius, truth.s);
  const shownY = exactPart(radius, shownT.s);
  const rect = cx(x, y);
  const polar = polarTex(radius, shown);
  const theta = piTex(shown);
  const figure = planeArrow(radius, trueDeg);
  if (input.mode === "mismatch") {
    const sine = `$${radius}\\sin ${theta}=${signed(shownY)}$`;
    const tight = rect.replace(/ - /g, "-").replace(/ \+ /g, "+");
    const correct = fitLabel(
      [
        `${sine}, but the imaginary part of $${tight}$ is $${signed(y)}$: same length, different point.`,
        `${sine}, but the imaginary part of $${rect}$ is $${signed(y)}$: different point.`,
        `${sine} but the imaginary part is $${signed(y)}$: different point.`,
      ],
      "mismatch",
    );
    const wrong: Wrong[] = [
      [
        `Yes, both have length $${radius}$.`,
        "Equal lengths only put both names on one circle. A circle is many points.",
      ],
      [
        `Yes, the reference angle is $${piTex(refDeg(shown))}$ in both.`,
        "The reference angle ignores the quadrant, so it fits more than one point.",
      ],
      [
        y.neg
          ? "No, because $r$ must be negative for a negative imaginary part."
          : "No, because $r$ must be negative for a positive imaginary part.",
        "The length $r$ stays positive. A negative imaginary part is a negative sine, not a negative length.",
      ],
    ];
    labelSet(correct, wrong, "mismatch");
    return {
      variant: 5,
      prompt: `Is $${polar}$ another name for $${rect}$? Which statement decides it correctly?`,
      hint: `Compare $${polar}$ with $${rect}$. Turn the polar name back into two parts and compare both. Matching the length is not enough.`,
      explanation: [
        "A complex number is one point. Polar form and $a+bi$ name that point only when both parts agree: the real part is $r\\cos\\theta$ and the imaginary part is $r\\sin\\theta$.",
        `Here $\\sin ${theta}=${trigTex(shownT.s)}$, so $${radius}\\sin ${theta}=${signed(shownY)}$. The imaginary part of $${rect}$ is $${signed(y)}$.`,
        "Same length, and the imaginary part has the wrong sign, so these are different points.",
        "Length alone is a circle. The reference angle alone ignores the quadrant. A negative imaginary part does not make $r$ negative.",
      ],
      correct,
      wrong,
      figure,
    };
  }
  const eqs = `$${radius}\\cos ${theta}=${signed(x)}$ and $${radius}\\sin ${theta}=${signed(y)}$`;
  const correct = fitLabel(
    [
      `${eqs}, so both name the point $(${signed(x)}, ${signed(y)})$.`,
      `${eqs}, so both name $(${signed(x)}, ${signed(y)})$.`,
      `${eqs}.`,
    ],
    "match",
  );
  const lengthLine = fitLabel(
    [
      `$\\sqrt{${magBody(x)}^2+${magBody(y)}^2}=${radius}$, so both have length ${radius}.`,
      `Both have length $${radius}$, so both lie on one circle.`,
    ],
    "length",
  );
  const wrong: Wrong[] = [
    [
      lengthLine,
      "Equal lengths only put both names on one circle. Another point on that circle is a different number.",
    ],
    [
      regionLine(shown, rect),
      "A quadrant, or one axis, is a whole region. Both parts have to match before the names are the same point.",
    ],
    [
      arctanLine(x, y, shown),
      "That inverse tangent statement is false. Inverse tangent stays between $-\\pi/2$ and $\\pi/2$ and does not read the quadrant.",
    ],
  ];
  labelSet(correct, wrong, "match");
  return {
    variant: 5,
    prompt: `The number $z$ is written two ways: $${rect}$ and $${polar}$. Which shows that these are the same number?`,
    hint: "Turn the polar name back into a real part and an imaginary part, then compare both parts, not just the length.",
    explanation: [
      "A complex number is one point. The $a+bi$ name gives the point by its legs. Polar form gives the length and the angle, and the triangle under the arrow turns one into the other.",
      `So the forms agree when both parts come out: $${radius}\\cos ${theta}=${signed(x)}$ and $${radius}\\sin ${theta}=${signed(y)}$. Both names are the point $(${signed(x)}, ${signed(y)})$.`,
      "Length alone fixes a circle. A quadrant alone fixes a quarter of the plane. Only both legs fix the point.",
      "The inverse tangent statement is false. $\\tan^{-1}$ returns an angle between $-\\pi/2$ and $\\pi/2$, and it ignores the quadrant.",
    ],
    correct,
    wrong,
    figure,
  };
}
type AxisKind = "pos-real" | "neg-real" | "pos-imag" | "neg-imag";
const AXIS_KINDS: readonly AxisKind[] = [
  "pos-real",
  "neg-real",
  "pos-imag",
  "neg-imag",
];
export type AxisNumberInput = {
  r: number;
  axis: AxisKind;
  ask: "polar" | "reverse";
};
function axisPoint(axis: AxisKind, radius: number) {
  if (axis === "pos-real") return { a: radius, b: 0, deg: 0 };
  if (axis === "neg-real") return { a: -radius, b: 0, deg: 180 };
  if (axis === "pos-imag") return { a: 0, b: radius, deg: 90 };
  return { a: 0, b: -radius, deg: 270 };
}
function polarWrongs(axis: AxisKind, radius: number): Wrong[] {
  const at = (value: number, deg: number) => M(polarTex(value, deg));
  const neg = (deg: number) =>
    M(`-${radius}(\\cos ${piTex(deg)}+i\\sin ${piTex(deg)})`);
  const withI = (deg: number) =>
    M(`${radius}i(\\cos ${piTex(deg)}+i\\sin ${piTex(deg)})`);
  if (axis === "pos-real")
    return [
      [
        neg(180),
        "The length in polar form stays positive. A negative sign belongs in the angle, not in $r$.",
      ],
      [
        at(radius, 180),
        "A positive real number sits on the positive real axis, so the angle is 0, not $\\pi$.",
      ],
      [
        at(radius, 90),
        "That angle points up the imaginary axis. This number has no imaginary part.",
      ],
    ];
  if (axis === "neg-real")
    return [
      [
        neg(0),
        "The length stays positive. The minus sign is the angle $\\pi$, not a negative $r$.",
      ],
      [
        at(radius, 0),
        "Angle 0 is the positive real axis. A negative real number points the opposite way, at $\\pi$.",
      ],
      [
        at(radius, 270),
        "A minus sign on a real number is not a move down the imaginary axis.",
      ],
    ];
  if (axis === "pos-imag")
    return [
      [
        at(radius, 0),
        "Angle 0 is the positive real axis. $i$ points straight up, at $\\pi/2$.",
      ],
      [
        at(radius, 270),
        "That angle points down. A positive imaginary part points up, at $\\pi/2$.",
      ],
      [
        withI(90),
        "The $i$ is the direction, not part of the length. The length is the plain positive number.",
      ],
    ];
  return [
    [
      at(radius, 90),
      "That angle points up. A negative imaginary part points down, at $3\\pi/2$.",
    ],
    [neg(90), "The length stays positive. Do not put the minus sign into $r$."],
    [
      at(radius, 180),
      "Angle $\\pi$ is the negative real axis, not the negative imaginary axis.",
    ],
  ];
}
function reverseWrongs(axis: AxisKind, radius: number): Wrong[] {
  const real = (n: number): Wrong => [
    M(cxInt(n, 0)),
    n === radius
      ? "This reads the length as a positive real number and drops the angle."
      : "This puts the signed length on the real axis. Check which axis the angle names.",
  ];
  const imag = (n: number): Wrong => [
    M(cxInt(0, n)),
    "This puts the value on the imaginary axis. Read cosine for the real part and sine for the imaginary part.",
  ];
  if (axis === "pos-real") return [real(-radius), imag(radius), imag(-radius)];
  if (axis === "neg-real") return [real(radius), imag(-radius), imag(radius)];
  if (axis === "pos-imag") return [imag(-radius), real(radius), real(-radius)];
  return [imag(radius), real(-radius), real(radius)];
}
/** Axis explanations must not contain the letters tan, including inside longer words. */
function axisWords(
  a: number,
  b: number,
  deg: number,
  radius: number,
): string[] {
  const place =
    b === 0
      ? a > 0
        ? "positive real axis"
        : "negative real axis"
      : b > 0
        ? "positive imaginary axis"
        : "negative imaginary axis";
  const angle =
    deg === 0
      ? "The angle is 0, straight along the positive real axis."
      : deg === 180
        ? "The angle is $\\pi$, straight along the negative real axis."
        : deg === 90
          ? "The angle is $\\frac{\\pi}{2}$, straight up the imaginary axis."
          : "The angle is $\\frac{3\\pi}{2}$, straight down the imaginary axis.";
  return [
    "A complex number is a point. The real part is across and the imaginary part is up.",
    `$${cxInt(a, b)}$ sits on the ${place}. ${angle}`,
    b === 0
      ? `The length is the positive size of the real number, ${radius}. One of cosine or sine is 0, so one part of the point is 0.`
      : `The length is the plain positive number without its $i$, which is ${radius}. One of cosine or sine is 0, so the real part is 0.`,
  ];
}
export function axisNumberSpec(input: AxisNumberInput): Spec {
  const { a, b, deg } = axisPoint(input.axis, input.r);
  const figure = planeArrow(input.r, deg);
  const words = axisWords(a, b, deg, input.r);
  if (input.ask === "reverse") {
    const correct = M(cxInt(a, b));
    const wrong = reverseWrongs(input.axis, input.r);
    labelSet(correct, wrong, "axis reverse");
    return {
      variant: 6,
      prompt: `Write $${polarTex(input.r, deg)}$ in the form $a+bi$, using exact values.`,
      hint: `Start from $${polarTex(input.r, deg)}$. Cosine gives the across part and sine gives the up part. On an axis, one of those parts is zero.`,
      explanation: [
        ...words,
        `Multiply the length by those cosine and sine values. The number is $${cxInt(a, b)}$.`,
      ],
      correct,
      wrong,
      figure,
    };
  }
  const correct = M(polarTex(input.r, deg));
  const wrong = polarWrongs(input.axis, input.r);
  labelSet(correct, wrong, "axis polar");
  if (!correct.startsWith("$" + String(input.r) + "("))
    throw new Error("Correct polar form must use a positive length");
  return {
    variant: 6,
    prompt: `Write $${cxInt(a, b)}$ in polar form $r(\\cos\\theta+i\\sin\\theta)$ with $r>0$ and $0\\le\\theta<2\\pi$.`,
    hint: "The length in polar form is positive. Face the point from 0 and read the angle off the positive real axis.",
    explanation: [
      ...words,
      `With a positive length, the polar form is $${polarTex(input.r, deg)}$.`,
    ],
    correct,
    wrong,
    figure,
  };
}
function randomSameNumber(r: Random): Spec {
  const mode = r(0, 1) === 0 ? "match" : "mismatch";
  const deg =
    mode === "match"
      ? pick(r, SAME_DEGS)
      : pick(
          r,
          SAME_DEGS.filter((d) => d !== 0 && d !== 180),
        );
  return sameNumberSpec({ r: pick(r, SAME_RADII), deg, mode });
}
function randomAxisNumber(r: Random): Spec {
  const ask = weighted(r, [
    ["polar-real", 30],
    ["polar-imag", 30],
    ["reverse", 20],
  ] as const);
  const radius = r(1, 9);
  const axis =
    ask === "polar-real"
      ? r(0, 1) === 0
        ? "pos-real"
        : "neg-real"
      : ask === "polar-imag"
        ? r(0, 1) === 0
          ? "pos-imag"
          : "neg-imag"
        : pick(r, AXIS_KINDS);
  return axisNumberSpec({
    r: radius,
    axis,
    ask: ask === "reverse" ? "reverse" : "polar",
  });
}
function planeRouted(
  template: TemplateMetadata,
  seed: string,
  r: Random,
): ComplexConicsCase {
  if (legacyClause(2)) return finish(template, seed, r, planeCase(r));
  const clause = clauseRandom(template.id, seed);
  const family = weighted(clause, [
    ["classic", 2],
    ["same-number-check", 1],
    ["axis-numbers", 1],
  ] as const);
  if (family === "classic") return finish(template, seed, r, planeCase(r));
  const spec =
    family === "same-number-check"
      ? randomSameNumber(clause)
      : randomAxisNumber(clause);
  return stampClause(finish(template, seed, clause, spec), family);
}
function distanceRouted(
  template: TemplateMetadata,
  seed: string,
  r: Random,
): ComplexConicsCase {
  if (legacyClause(2)) {
    // Version 1 workbook reprints predate the solved diagram.
    const spec = distanceCase(r);
    if (!walkthroughSince(2)) delete spec.walkthrough;
    return finish(template, seed, r, spec);
  }
  const clause = clauseRandom(template.id, seed);
  if (clause(0, 1) === 0) return finish(template, seed, r, distanceCase(r));
  const spec = distanceCase(r, true);
  const built = finish(template, seed, r, spec);
  return spec.variant === 2 ? stampClause(built, "odd-midpoint") : built;
}
/** Square-free radical as TeX: 18 → "3\\sqrt{2}", 4 → "2", 3 → "\\sqrt{3}". */
function radicalTex(m: number): string {
  let k = 1;
  let rest = m;
  for (let p = 2; p * p <= rest; p++)
    while (rest % (p * p) === 0) {
      k *= p;
      rest /= p * p;
    }
  if (rest === 1) return String(k);
  const root = `\\sqrt{${rest}}`;
  return k === 1 ? root : `${k}${root}`;
}
/** The one sound quadratic FTA statement. The oracle rebuilds this text. */
export function quadraticFtaStatement(
  b: number,
  c: number,
): { sentence: string; kind: "positive" | "zero" | "negative" } {
  const d = b * b - 4 * c;
  if (d > 0) {
    const s = Math.sqrt(d);
    if (!Number.isInteger(s)) throw new Error("Discriminant is not a square");
    const hi = (-b + s) / 2;
    const lo = (-b - s) / 2;
    return {
      kind: "positive",
      sentence: `$D = ${d} > 0$, so $x = ${hi}$ and $x = ${lo}$: two real roots, which is two roots counting multiplicity.`,
    };
  }
  if (d === 0) {
    return {
      kind: "zero",
      sentence: `$D = 0$, so $x = ${-b / 2}$ is a root of multiplicity 2, which counts as two roots.`,
    };
  }
  const h = -b / 2;
  const m = -d / 4;
  return {
    kind: "negative",
    sentence: `$D = ${d} < 0$, so $x = ${h} \\pm ${radicalTex(m)}i$: two nonreal roots, which is two roots counting multiplicity.`,
  };
}

function quadraticPoly(b: number, c: number): string {
  const mid = b === 0 ? "" : b > 0 ? ` + ${b}x` : ` − ${Math.abs(b)}x`;
  const last = c > 0 ? ` + ${c}` : ` − ${Math.abs(c)}`;
  return `x^2${mid}${last}`;
}

/** Show the FTA for one concrete quadratic, all three discriminant cases. */
function ftaArgument(r: Random): Spec {
  const kind = r(0, 2);
  let b = 0;
  let c = 0;
  if (kind === 0) {
    const r1 = r(-8, 8);
    let r2 = r(-8, 8);
    if (r2 === r1) r2 = r1 + (r1 < 8 ? 1 : -1);
    b = -(r1 + r2);
    c = r1 * r2;
  } else if (kind === 1) {
    const root = r(-8, 8);
    const fixed = root === 0 ? r(1, 8) : root;
    b = -2 * fixed;
    c = fixed * fixed;
  } else {
    const h = r(-6, 6);
    const m = [1, 2, 3, 4, 5, 8, 9, 16, 18, 25][r(0, 8)]!;
    b = -2 * h;
    c = h * h + m;
  }
  const { sentence, kind: disc } = quadraticFtaStatement(b, c);
  const poly = quadraticPoly(b, c);
  const wrong: Wrong[] =
    disc === "negative"
      ? [
          [
            `$D = ${b * b - 4 * c} < 0$, so $p$ has no roots; the theorem does not apply here.`,
            "A nonreal number is still a root. The theorem counts complex roots, not only real ones.",
          ],
          [
            "The graph of $p$ never meets the $x$-axis, so $p$ has 0 roots, which contradicts the theorem.",
            "An $x$-intercept is a real root. A quadratic can have two nonreal roots and no $x$-intercept.",
          ],
          [
            `$D = ${b * b - 4 * c}$, so $x = ${-b / 2} \\pm ${radicalTex(-(b * b - 4 * c) / 4)}$: the $i$ was dropped.`,
            "The square root of a negative number is imaginary. Dropping the $i$ gives real numbers that do not solve $p(x) = 0$.",
          ],
        ]
      : disc === "zero"
        ? [
            [
              "$D = 0$, so there is only one root; the theorem fails for this quadratic.",
              "A double root is counted twice. Degree 2 still means two roots counting multiplicity.",
            ],
            [
              "The graph touches the axis once, so one root.",
              "Touching once is a root of multiplicity 2. It counts twice.",
            ],
            [
              `$D = 0$, so $x = ${b / 2}$ is a root of multiplicity 2, which counts as two roots.`,
              "The root has the wrong sign. For $x^2 + bx + c$ with $D = 0$, the root is $-b/2$.",
            ],
          ]
        : [
            [
              "Two real roots, plus the theorem adds two complex ones: four roots.",
              "Real numbers are complex numbers. The two real roots are the two roots; the theorem does not add more.",
            ],
            [
              `$D = ${b * b - 4 * c} > 0$, so there are no complex roots.`,
              "A positive discriminant means two real roots, and real roots count as complex roots.",
            ],
            [
              `$D = ${b * b - 4 * c} > 0$, so $x = ${(-b + Math.sqrt(b * b - 4 * c)) / 2}$ only: one root.`,
              "The $\\pm$ gives two roots. Both must be counted.",
            ],
          ];
  return {
    variant: 5,
    prompt: `Which statement correctly shows that $p(x) = ${poly}$ has exactly two complex roots, counting multiplicity?`,
    hint: `For $p(x) = ${poly}$, compute the discriminant $b^2 - 4ac$. Its sign says whether the two roots are real and distinct, a repeated real root, or a conjugate pair.`,
    explanation: [
      `For $p(x) = ${poly}$, $b = ${b}$ and $c = ${c}$, so $D = b^2 - 4ac = ${b * b - 4 * c}$.`,
      sentence,
      "A root does not have to be real, and a repeated root is counted as many times as it appears. Degree 2 means two roots in every case.",
    ],
    correct: sentence,
    wrong,
  };
}

// ------------------------------------------------------------------ dispatch
const builders: Record<string, (r: Random) => Spec> = {
  "complex-plane-forms": planeCase,
  "complex-conjugate-division": conjugateCase,
  "complex-distance-midpoint": distanceCase,
  "complex-quadratic-factors": factorCase,
  "polynomial-root-count": rootCountCase,
  "polar-cartesian-conversion": polarCase,
  "parametric-linear-motion": parametricCase,
  "conic-standard-form": conicCase,
  "parabola-focus-directrix": parabolaCase,
};
/** Number of deliberate variants per template, for coverage tests. */
export const complexConicsVariantCounts: Record<string, number> = {
  "complex-plane-forms": 7,
  "complex-conjugate-division": 5,
  "complex-distance-midpoint": 5,
  "complex-quadratic-factors": 5,
  "polynomial-root-count": 6,
  "polar-cartesian-conversion": 4,
  "parametric-linear-motion": 5,
  "conic-standard-form": 5,
  "parabola-focus-directrix": 5,
};

export function complexConicsCase(id: string, seed: string) {
  const template = byId.get(id);
  if (!template) throw new Error(`Unknown template ${id}`);
  if (typeof seed !== "string" || !seed.length || seed.length > 128)
    throw new Error("Seed must contain 1–128 characters");
  if (
    id === "polynomial-root-count" &&
    clauseFamily(
      id,
      seed,
      2,
      [
        { id: "legacy", weight: 5 },
        { id: "quadratic-fta-argument", weight: 3 },
      ],
      "legacy",
    ) === "quadratic-fta-argument"
  ) {
    const r = random(`${id}#clause`, seed);
    return finish(template, seed, r, ftaArgument(r));
  }
  const r = random(id, seed);
  if (id === "complex-plane-forms") return planeRouted(template, seed, r);
  if (id === "complex-distance-midpoint")
    return distanceRouted(template, seed, r);
  return finish(template, seed, r, builders[id]!(r));
}
export const generateComplexConicsProblem = (id: string, seed: string) =>
  complexConicsCase(id, seed).problem;
