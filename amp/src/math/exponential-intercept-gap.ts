import { term } from "./agreement";
import {
  choice,
  pick,
  type Item,
  type Rng,
} from "./number-geometry-clause-kit";
import { wordingSince } from "./variation/axes";
import {
  add,
  eq,
  m,
  mul,
  nz,
  q,
  signedTerm,
  tex,
  type Q,
} from "./advanced-algebra-gap-kit";

export function exponentialInterceptItem(
  r: Rng,
  fixed?: { a: number; b: Q; k: number },
): Item {
  for (let attempt = 0; attempt < 200; attempt++) {
    const a = fixed?.a ?? nz(r, 30),
      k = fixed?.k ?? r(-100, 100),
      b =
        fixed?.b ??
        pick(r, [q(1, 3), q(1, 2), q(6, 5), q(3, 2), q(2), q(3), q(5)]);
    // A unit coefficient would print as 1(2)^x or -1(2)^x.
    if (!fixed && Math.abs(a) === 1) continue;
    const y = q(a + k),
      pair = (x: Q, y: Q) => m(`(${tex(x)},${tex(y)})`);
    // Every choice lies on the y-axis, as the released items' choices do. A
    // swapped pair (a+k,0) would repeat the key's number and give it away.
    const candidates = [
      {
        x: q(0),
        y: q(k),
        feedback:
          "The outside shift gives the horizontal asymptote, not the vertical-axis intercept.",
      },
      {
        x: q(0),
        y: q(a),
        feedback: "Keep the outside shift when evaluating at zero.",
      },
      {
        x: q(0),
        y: add(mul(q(a), b), q(k)),
        feedback:
          "This uses an input of 1. The vertical axis has an input of 0.",
      },
      {
        x: q(0),
        y: b,
        feedback:
          "The base is not an output. Evaluate the whole rule at an input of 0.",
      },
      {
        x: q(0),
        y: q(k - a),
        feedback:
          "Keep the coefficient's sign: at an input of 0 the power is 1, so add the coefficient to the shift.",
      },
    ];
    const wrong = candidates.filter(
      (w, i) =>
        !(w.x.n === 0 && eq(w.y, y)) &&
        // Keep every ordered pair in the same integer-coordinate form.
        w.y.d === 1 &&
        !candidates.slice(0, i).some((v) => eq(v.x, w.x) && eq(v.y, w.y)),
    );
    if (wrong.length < 3) continue;
    const base = eq(b, q(6, 5)) ? "1.2" : eq(b, q(3, 2)) ? "1.5" : tex(b);
    const rule = `${a < 0 ? `(${a})` : a}(${base})^x${signedTerm(q(k))}`;
    return {
      prompt: `The function is $f(x)=${rule}$. Which ordered pair is the $y$-intercept of its graph?`,
      ...choice(
        r,
        pair(q(0), y),
        wrong.map((w) => ({ label: pair(w.x, w.y), feedback: w.feedback })),
      ),
      hint: `The base is ${m(base)}. At the $y$-axis, set the input to zero and evaluate the power before multiplying or adding.`,
      explanation: [
        "The vertical axis consists of points whose first coordinate is 0.",
        `The positive base is nonzero, so $${wordingSince(3) && /^[\d.]+$/.test(base) ? `${base}^{0}` : `(${base})^0`}=1$.`,
        `Keep the coefficient and outside shift: $f(0)=${wordingSince(3) ? `${term(a)}\\cdot 1` : `(${a})(1)`}${signedTerm(q(k))}=${tex(y)}$.`,
        `The intercept is ${pair(q(0), y)}.`,
      ],
    };
  }
  throw new Error("Cannot construct exponential intercept choices");
}
