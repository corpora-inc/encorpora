import { pick, type ClauseExtension, type ClauseSurface } from "./clause-kit";
import {
  explainedChoice,
  formatTask,
  ratioText,
} from "./right-triangle-test-clauses";
import { shuffle } from "./distribution-practice";
import type { Random } from "./variation/axes";

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const decimal = (n: number) => String(Number(n.toFixed(12)));
const exponent = (p: number, q: number) =>
  q === 1 ? `${p === 1 ? "" : p}t` : `\\frac{${p === 1 ? "" : p}t}{${q}}`;
const model = (a: number, b: string, p: number, q: number) =>
  `F(t)=${a}(${b})^{${exponent(p, q)}}`;
type Wrong = [string, string];
/** Wrong rates come from mistakes made on the model, never from transforming
 * the key (key/100, key/12), so the key is not the option the others derive
 * from. Every option is a whole percent, so no form marks the key. A random
 * three of the available mistakes sit above and below the key, so its rank
 * among the options varies. */
const rateChoices = (
  r: Random,
  correct: number,
  exact: number,
  candidates: [number, string][],
  most = 999,
  unit = "\\%",
): Wrong[] | undefined => {
  const seen = new Set([correct]);
  const wrong: Wrong[] = [];
  for (const [n, why] of candidates) {
    const value = Math.round(n);
    if (
      !Number.isFinite(n) ||
      value < 1 ||
      value > most ||
      seen.has(value) ||
      Math.abs(value - exact) <= 0.55
    )
      continue;
    seen.add(value);
    wrong.push([`${value}${unit}`, why]);
  }
  return wrong.length < 3 ? undefined : shuffle(r, wrong).slice(0, 3);
};

export const exponentialPeriodTasks = [
  "interval-percent",
  "base-period",
  "doubling-period",
  "exact-unit-percent",
  "approximate-unit-percent",
  "monthly-base",
] as const;

export function exponentialPeriodRate(r: Random, task: string): ClauseSurface {
  // Includes larger starting populations; the coefficient does not affect a rate or period.
  const a = r(20, 80000);
  if (task === "doubling-period") {
    const fractional = Boolean(r(0, 1));
    let p = fractional ? r(2, 24) : 1;
    let q = fractional ? r(1, 24) : r(2, 2000);
    while (q === p) q = fractional ? r(1, 24) : r(2, 2000);
    const g = gcd(p, q);
    p /= g;
    q /= g;
    const unit = pick(r, ["minutes", "years"]);
    return {
      prompt: `A population is modeled by $${model(a, "2", p, q)}$, where $t$ is measured in ${unit}. How much time, in ${unit}, does the population take to double?`,
      response: { kind: "fraction", label: `Time (${unit})` },
      answer: q % p === 0 ? String(q / p) : `${q}/${p}`,
      hint: `The base is 2. Find the increase in $t$ that increases the exponent $${exponent(p, q)}$ by 1.`,
      explanation: [
        "Doubling means multiplying by 2. Each increase of 1 in the exponent supplies one more factor of 2.",
        `If the time increase is $h$, solve $${ratioText(p, q)}h=1$. This gives $h=${ratioText(q, p)}$ ${unit}.`,
        `The initial population ${a} cancels when comparing the final and initial amounts. The reciprocal exponent coefficient gives the period.`,
      ],
    };
  }
  if (task === "monthly-base") {
    const percent = r(50, 1200) / 100;
    const annual = decimal(1 + percent / 100);
    const monthly = (Number(annual) ** (1 / 12)).toFixed(6);
    const nominal = (1 + percent / 1200).toFixed(6);
    const rule = (base: string, exp: string) => `F(t)=${a}(${base})^{${exp}}`;
    return explainedChoice(
      r,
      {
        prompt: `An account balance, in dollars, is modeled by $F(t)=${a}(${annual})^t$, where $t$ is measured in years. The effective annual increase is ${decimal(percent)}%. Which model uses a monthly growth factor, rounded to six decimals, while keeping $t$ in years?`,
        hint: `Twelve monthly factors must multiply to ${annual}. Find the twelfth root, then count the months in $t$ years.`,
        explanation: [
          `Let $b$ be the monthly factor. Over a year, $b^{12}=${annual}$, so $b=${annual}^{1/12}\\approx ${monthly}$.`,
          `There are $12t$ months in $t$ years. Thus $F(t)\\approx ${a}(${monthly})^{12t}$.`,
          "An effective annual rate already includes compounding. Dividing it by 12 treats it as a nominal rate and gives a different annual increase.",
        ],
      },
      rule(monthly, "12t"),
      [
        [
          rule(monthly, "t/12"),
          "Time is in years. Multiply by 12 to count months; do not divide by 12.",
        ],
        [
          rule(nominal, "12t"),
          "Dividing the effective annual percentage by 12 does not undo compounding. Take the twelfth root of the annual factor.",
        ],
        [
          rule(nominal, "t/12"),
          "Both conversions need attention: take the twelfth root for the factor and multiply years by 12 for the exponent.",
        ],
      ],
    );
  }
  if (task === "base-period") {
    let p: number, q: number;
    do {
      p = r(1, 24);
      q = r(1, 24);
    } while (p === q || gcd(p, q) !== 1 || p === 1 || p === 12);
    const b = r(101, 250) / 100;
    const copy = {
      prompt: `A quantity is modeled by $${model(a, decimal(b), p, q)}$, where $t$ is measured in years. Its value increases by ${decimal(100 * (b - 1))}% every $n$ months. What is $n$?`,
      hint: `One multiplication by ${decimal(b)} requires the exponent to increase by 1. Find that time in years, then use 12 months per year.`,
      explanation: [
        `Multiplying by ${decimal(b)} increases the quantity by ${decimal(100 * (b - 1))}%.`,
        `Solve $${ratioText(p, q)}h=1$ for the elapsed years: $h=${ratioText(q, p)}$.`,
        `Convert years to months: $12\\cdot ${ratioText(q, p)}=${ratioText(12 * q, p)}$.`,
      ],
    };
    if ((12 * q) % p !== 0) {
      const g = gcd(12 * q, p);
      return {
        ...copy,
        response: { kind: "fraction", label: "Time (months)" },
        answer: `${(12 * q) / g}/${p / g}`,
      };
    }
    // Whole-month choices keep every option in the same form. Fractions use
    // exact entry so a unique denominator cannot identify the correct choice.
    return explainedChoice(r, copy, String((12 * q) / p), [
      [
        String(q),
        "Reading only the denominator ignores the exponent's numerator and the conversion from years to months.",
      ],
      [
        String(p * q),
        "Multiplying the exponent's numerator and denominator does not find the period. Take its reciprocal and convert years to months.",
      ],
      [
        String(12 * p * q),
        "Multiplying by the exponent's numerator gives the wrong period. Divide by it, then convert years to months.",
      ],
    ]);
  }
  if (task === "approximate-unit-percent") {
    for (;;) {
      const b = r(101, 250) / 100,
        q = r(2, 12);
      const exact = 100 * (b ** (1 / q) - 1),
        correct = Math.round(exact);
      // A 0% answer would say the quantity does not grow.
      if (correct < 1) continue;
      const wrong = rateChoices(r, correct, exact, [
        [
          (100 * (b - 1)) / q,
          "Dividing a compounded percentage by the number of years does not undo repeated multiplication.",
        ],
        [
          100 * (b - 1),
          "This is the full-period percentage, not the yearly percentage.",
        ],
        [
          (100 * b) / q,
          "Dividing the factor by the number of years does not undo repeated multiplication. Take the root of the factor.",
        ],
        [
          100 * (b - 1) ** (1 / q),
          "The root applies to the factor, including the original 1, not to the rate alone.",
        ],
        [
          (100 * (b - 1)) ** (1 / q),
          "The root applies to the factor, not to the percentage. Take the root, then subtract 1.",
        ],
        [
          100 * b ** (1 / q),
          "The factor includes the original 100%. Subtract 1 before converting to a percent.",
        ],
        [
          100 * (Number((b ** (1 / q)).toFixed(1)) - 1),
          "Rounding the root to one decimal place moves the percentage. Round only the final percentage.",
        ],
      ], 999, "");
      if (!wrong) continue;
      return explainedChoice(
        r,
        {
          prompt: `A quantity is modeled by $${model(a, decimal(b), 1, q)}$, where $t$ is measured in years. Write the model as $F(t)=${a}\\left(1+\\frac{p}{100}\\right)^t$. Which whole number is closest to $p$?`,
          hint: `The yearly factor raised to the power ${q} must equal ${decimal(b)}. Take that root before subtracting 1 and converting to a percent.`,
          explanation: [
            `The yearly factor is $${decimal(b)}^{1/${q}}$. Therefore $p=100(${decimal(b)}^{1/${q}}-1)\\approx ${exact.toFixed(4)}$.`,
            `Compute with the unrounded root. The whole number closest to $p$ is ${correct}, a yearly increase of about ${correct}%.`,
          ],
        },
        String(correct),
        wrong,
      );
    }
  }
  if (task === "exact-unit-percent" || task === "interval-percent") {
    for (;;) {
      let b: number,
        p: number,
        q: number,
        interval: number,
        factor: number,
        unit: string;
      const change = (f: number) => 100 * Math.abs(f - 1);
      const mistakes: [number, string][] = [];
      if (task === "exact-unit-percent") {
        const root = pick(r, [0.8, 0.9, 1.05, 1.2, 1.25]);
        q = r(2, 4);
        p = 1;
        b = Number(decimal(root ** q));
        interval = 1;
        factor = root;
        unit = "years";
        mistakes.push(
          [
            change(b),
            "This is the change over the model's full period. One year is only part of that period.",
          ],
          [
            change(b) / q,
            "Dividing a compounded percentage by the number of years does not undo repeated multiplication. Take the root of the factor.",
          ],
          [
            change(b) ** (1 / q),
            "The root applies to the factor, not to the percentage. Take the root, then subtract 1.",
          ],
          [
            100 * Math.abs(b - 1) ** (1 / q),
            "The root applies to the factor, including the original 1, not to the rate alone.",
          ],
        );
      } else {
        const annual = Boolean(r(0, 1));
        // Two periods keep the base in tenths, so every percent is whole.
        const repetitions = annual ? 1 : r(1, 2);
        b =
          repetitions === 2
            ? (r(0, 1) ? r(5, 9) : r(11, 25)) / 10
            : (r(0, 1) ? r(50, 99) : r(101, 250)) / 100;
        p = annual ? 1 : r(1, 24);
        q = annual ? 12 : r(1, 24);
        const g = gcd(p, q);
        p /= g;
        q /= g;
        interval = (q * repetitions) / p;
        factor = b ** repetitions;
        unit = annual ? "months" : "years";
        if (annual)
          mistakes.push(
            [
              change(b ** (1 / 12)),
              "This is the change over one month. A year is 12 months, which raises the exponent by 1.",
            ],
            [
              (100 * b) / 12,
              "Dividing the factor by 12 does not find a yearly change. Over 12 months the exponent increases by 1.",
            ],
            [
              change(b) / 12,
              "Do not divide by 12. Over one year of 12 months, the exponent increases by exactly 1.",
            ],
            [
              change(b ** 12),
              "The exponent divides the months by 12. Twelve months add 1 to it, not 12.",
            ],
          );
        else {
          if (repetitions === 2)
            mistakes.push(
              [
                change(b),
                "This uses one factor of the base. Over the stated interval the exponent increases by 2.",
              ],
              [
                2 * change(b),
                "Doubling the percentage does not apply the factor twice. Square the factor instead.",
              ],
            );
          if (q / p !== repetitions && q / p <= 4)
            mistakes.push([
              change(b ** ((q * repetitions) / p)),
              "This uses the number of years as the change in the exponent. Multiply the years by the exponent's coefficient first.",
            ]);
          if (p / q !== repetitions)
            mistakes.push([
              change(b ** (p / q)),
              "This is the change over one year, not over the stated interval.",
            ]);
        }
      }
      const decrease = factor < 1,
        correct = Number(decimal(change(factor)));
      const wrong = rateChoices(r, correct, correct, [
        [
          100 * factor,
          decrease
            ? "This is the percentage that remains, not the percentage lost."
            : "This includes the original amount. The increase is only the part above 100%.",
        ],
        ...mistakes,
      ], decrease ? 99 : 999);
      if (!wrong) continue;
      // General intervals are exact fractions, not rounded decimals.
      const durationText =
        unit === "months"
          ? "one year"
          : `$${ratioText(Math.round(interval * p), p)}$ ${interval === 1 ? "year" : "years"}`;
      return explainedChoice(
        r,
        {
          prompt: `A quantity is modeled by $${model(a, decimal(b), p, q)}$, where $t$ is measured in ${unit}. By what percentage does its value ${decrease ? "decrease" : "increase"} over ${durationText}?`,
          hint: `Find how much the exponent $${exponent(p, q)}$ changes over the stated interval. Raise ${decimal(b)} to that change to find the factor.`,
          explanation: [
            `The interval is $${ratioText(Math.round(interval * p), p)}$ ${interval === 1 ? unit.slice(0, -1) : unit}. The exponent increases by $${ratioText(Math.round(interval * p), q)}$.`,
            `The value is multiplied by $${decimal(factor)}$. ${decrease ? "Subtract this factor from 1" : "Subtract 1 from this factor"}, then multiply by 100.`,
            `$100(${decrease ? `1-${decimal(factor)}` : `${decimal(factor)}-1`})=${correct}$. The ${decrease ? "decrease" : "increase"} is ${correct}%.`,
          ],
        },
        `${correct}\\%`,
        wrong,
      );
    }
  }
  throw new Error(`Unknown exponential period task ${task}`);
}

export const exponentialPeriodRateExtensions: Record<string, ClauseExtension> =
  {
    "exponential-time-scale": {
      variants: exponentialPeriodTasks,
      capability: "single-choice-v1",
      build: (r, task) => formatTask(exponentialPeriodRate(r, task)),
    },
  };
