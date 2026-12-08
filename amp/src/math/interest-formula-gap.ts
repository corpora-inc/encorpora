import type { TemplateMetadata } from "./contracts";
import type { Random } from "./distribution-practice";
import { spreadWrongs } from "./spread-wrongs";
import { defineAxis, type AxisSet } from "./variation/axes";

/**
 * Simple versus compound interest when the rate is a half percent, the
 * compound balance is rounded once from A = P(1 + r)^t, or the question
 * asks for the interest gap. The legacy whole-percent, year-by-year path
 * stays in finance-credit-practice and does not call this module.
 *
 * Amounts are integer cents. A draw is rejected when a rounding step lands
 * on a half cent.
 */

/** Same principals as the legacy interest generator. */
export const INTEREST_PRINCIPALS = [
  500, 800, 1000, 1200, 1500, 2000, 2500, 3000, 4000, 5000,
] as const;

const rdiv = (n: number, d: number) => Math.floor((2 * n + d) / (2 * d));
const tie = (n: number, d: number) => (2 * n) % (2 * d) === d;

export const interestSurfaceAxes = {
  rate: defineAxis("rate", ["whole", "half"] as const, {
    legacy: "whole",
    weights: [2, 3],
    since: 2,
  }),
  rounding: defineAxis("rounding", ["yearly", "formula"] as const, {
    legacy: "yearly",
    weights: [1, 2],
    since: 2,
  }),
  ask: defineAxis("ask", ["balance", "interest"] as const, {
    legacy: "balance",
    weights: [1, 1],
    since: 2,
  }),
} as const satisfies AxisSet;

/** Grade 8 has no stored legacy surface, so every value is available at version 1. */
export const interestGrade8Axes = {
  rate: defineAxis("rate", ["whole", "half"] as const, {
    legacy: "whole",
    weights: [1, 1],
  }),
  rounding: defineAxis("rounding", ["yearly", "formula"] as const, {
    legacy: "formula",
    weights: [1, 3],
  }),
  ask: defineAxis("ask", ["balance", "interest"] as const, {
    legacy: "balance",
    weights: [1, 1],
  }),
} as const satisfies AxisSet;

export type InterestAxes = {
  rate: "whole" | "half";
  rounding: "yearly" | "formula";
  ask: "balance" | "interest";
};

export const enhancedInterest = (axes: InterestAxes) =>
  axes.rate === "half" ||
  axes.rounding === "formula" ||
  axes.ask === "interest";

const group = (n: number) => n.toLocaleString("en-US");

/** Choice text. Every choice in one problem uses the same form. */
export function choiceMoney(cents: number, showCents: boolean): string {
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = abs % 100;
  const body = showCents
    ? `${group(dollars)}.${String(rest).padStart(2, "0")}`
    : group(dollars);
  const unit = !showCents && abs === 100 ? "dollar" : "dollars";
  return `${cents < 0 ? "−" : ""}${body} ${unit}`;
}

export function rateLabel(pctTimes2: number): string {
  const pct = pctTimes2 / 2;
  return Number.isInteger(pct) ? `${pct}%` : `${pct}%`;
}

/** One-time formula balance in cents, or null on a half-cent tie. */
export function formulaBalanceCents(
  principalCents: number,
  pctTimes2: number,
  years: number,
): number | null {
  let num = BigInt(principalCents);
  const base = BigInt(200 + pctTimes2);
  let den = 1n;
  for (let i = 0; i < years; i++) {
    num *= base;
    den *= 200n;
  }
  if ((num % den) * 2n === den) return null;
  return Number((num + den / 2n) / den);
}

/** Exact dollar text of P(1 + r)^t when it terminates within 6 places. */
export function formulaExactDollars(
  principalDollars: number,
  pctTimes2: number,
  years: number,
): string | null {
  let num = BigInt(principalDollars);
  let den = 1n;
  const base = BigInt(200 + pctTimes2);
  for (let i = 0; i < years; i++) {
    num *= base;
    den *= 200n;
  }
  const whole = num / den;
  let rem = num % den;
  let digits = "";
  for (let i = 0; i < 6 && rem !== 0n; i++) {
    rem *= 10n;
    digits += String(rem / den);
    rem %= den;
  }
  if (rem !== 0n) return null;
  const body = group(Number(whole));
  return digits ? `${body}.${digits}` : body;
}

/** P(1 + r)^t in dollars cut (not rounded) to six decimal places, for an
 * "≈" step. Cutting keeps the cent it rounds to the same as the exact value's. */
export function formulaApprox(
  principalDollars: number,
  pctTimes2: number,
  years: number,
): string {
  let num = BigInt(principalDollars) * 1000000n;
  let den = 1n;
  for (let i = 0; i < years; i++) {
    num *= BigInt(200 + pctTimes2);
    den *= 200n;
  }
  const scaled = num / den;
  const whole = scaled / 1000000n;
  const frac = String(scaled % 1000000n).padStart(6, "0");
  return `${group(Number(whole))}.${frac}`;
}

/** Year-end balances in cents, interest rounded each year, or null on a tie. */
export function yearlyBalances(
  principalCents: number,
  pctTimes2: number,
  years: number,
): number[] | null {
  const out = [principalCents];
  let b = principalCents;
  for (let y = 0; y < years; y++) {
    const num = b * pctTimes2;
    if (tie(num, 200)) return null;
    b += rdiv(num, 200);
    out.push(b);
  }
  return out;
}

export function simpleCents(
  principalCents: number,
  pctTimes2: number,
  years: number,
): number | null {
  const num = principalCents * pctTimes2 * years;
  if (tie(num, 200)) return null;
  return principalCents + rdiv(num, 200);
}

const principalText = (cents: number) => {
  const dollars = cents / 100;
  return `${group(dollars)} dollars`;
};

export type InterestGapDraft = {
  variant: "balance-gap" | "interest-gap";
  given: Record<string, number>;
  value: number;
  prompt: string;
  hint: string;
  explanation: string[];
  correct: string;
  wrong: [string, string][];
};

const pick = <T>(r: Random, items: readonly T[]) =>
  items[r(0, items.length - 1)]!;

/**
 * Balance or interest gap. Returns null only by throwing after the guard;
 * a rejected draw continues inside the loop.
 */
export function interestGapDraft(
  r: Random,
  axes: InterestAxes,
  voice: "shared" | "high-school" | "grade-8" = "shared",
): InterestGapDraft {
  // How many wrong amounts sit below the gap: 0, 1 or 2, drawn once so the
  // gap is smallest, second or third equally often.
  const under = r(0, 2);
  for (let guard = 0; guard < 500; guard++) {
    const P = pick(r, INTEREST_PRINCIPALS);
    const t = r(2, 6);
    const pctTimes2 = axes.rate === "half" ? r(1, 15) : r(2, 8) * 2;
    const Pc = P * 100;
    const series =
      axes.rounding === "yearly" ? yearlyBalances(Pc, pctTimes2, t) : null;
    const C =
      axes.rounding === "formula"
        ? formulaBalanceCents(Pc, pctTimes2, t)
        : series
          ? series[t]!
          : null;
    if (C == null) continue;
    const S = simpleCents(Pc, pctTimes2, t);
    if (S == null) continue;
    const gap = C - S;
    if (gap <= 0) continue;
    const oneYearBalance = simpleCents(Pc, pctTimes2, 1);
    if (oneYearBalance == null) continue;
    const oneYear = oneYearBalance - Pc;
    if (oneYear <= 0) continue;
    const compoundInterest = C - Pc;
    const simpleInterest = S - Pc;
    const priorC =
      axes.rounding === "formula"
        ? formulaBalanceCents(Pc, pctTimes2, t - 1)
        : series![t - 1]!;
    const priorS = simpleCents(Pc, pctTimes2, t - 1);
    if (priorC == null || priorS == null) continue;
    const tenth = (() => {
      const num = Pc * pctTimes2;
      if (tie(num, 2000)) return null;
      return rdiv(num, 2000);
    })();
    const shifted = (() => {
      const num = compoundInterest;
      if (num % 10 === 5) return null;
      return Math.round(num / 10);
    })();
    const t1 = compoundInterest - oneYear;
    const candidates: [number, string][] = [
      [
        compoundInterest,
        "That is the interest Account C earned. Subtract the interest Account S earned too.",
      ],
      [
        simpleInterest,
        "That is the interest Account S earned. Compare the two accounts.",
      ],
      [
        C,
        "That is Account C's whole balance. The question asks for the difference.",
      ],
      [
        priorC - priorS,
        `That is the gap after ${t - 1} ${t - 1 === 1 ? "year" : "years"}. Use all ${t} years.`,
      ],
      [
        t1,
        `That uses one year of simple interest. Account S earns interest for all ${t} years.`,
      ],
    ];
    if (shifted != null)
      candidates.push([
        shifted,
        "That moves the decimal point in Account C's interest. Keep the interest in dollars and cents.",
      ]);
    if (tenth != null)
      candidates.push([
        tenth,
        "That is one year of simple interest with the rate's decimal point moved, such as reading 0.015 as 0.0015.",
      ]);
    const chosen = spreadWrongs(r, gap, candidates, under);
    if (!chosen) continue;
    const showCents = [gap, ...chosen.map(([c]) => c)].some(
      (c) => c % 100 !== 0,
    );
    const money = (c: number) => choiceMoney(c, showCents);
    const rate = rateLabel(pctTimes2);
    const compoundSentence =
      axes.rounding === "formula"
        ? `Account C's balance after ${t} years is $A = P(1 + r)^{${t}}$, rounded to the nearest cent.`
        : "Account C pays compound interest: each year's interest is added to the balance at the end of the year, rounded to the nearest cent, and earns interest the next year.";
    const interestAsk = axes.ask === "interest";
    const question = interestAsk
      ? "how much more interest does Account C earn than Account S?"
      : "how much more does Account C hold than Account S?";
    const exact =
      axes.rounding === "formula" ? formulaExactDollars(P, pctTimes2, t) : null;
    const yearlyLine =
      series == null
        ? ""
        : `Account C earns compound interest. Its year-end balances are ${series
            .slice(1)
            .map((c) =>
              choiceMoney(
                c,
                series.some((v) => v % 100 !== 0),
              ),
            )
            .join(
              ", ",
            )}, each found by adding ${rate} of the previous balance, rounded to the cent.`;
    const exactPlaces = exact?.includes(".") ? exact.split(".")[1]!.length : 0;
    const substituted = `$A = ${group(P).replaceAll(",", "{,}")}(1 + ${pctTimes2 / 200})^{${t}}`;
    const formulaLine =
      exact == null
        ? `Account C earns compound interest: ${substituted} \\approx ${formulaApprox(P, pctTimes2, t).replaceAll(",", "{,}")}$, which rounds to ${money(C)}.`
        : exactPlaces <= 2
          ? `Account C earns compound interest: ${substituted} = ${exact.replaceAll(",", "{,}")}$, so its balance is ${money(C)}.`
          : `Account C earns compound interest: ${substituted} = ${exact.replaceAll(",", "{,}")}$, which rounds to ${money(C)}.`;
    const oneYearText = choiceMoney(oneYear, oneYear % 100 !== 0);
    const prompt = `Two accounts each start with ${principalText(Pc)} and earn ${rate} interest a year. Account S pays simple interest on the original deposit only. ${compoundSentence} Nothing else is added or withdrawn. After ${t} years, ${question}`;
    const asked = interestAsk ? "interest gap" : "balance gap";
    const hint =
      voice === "shared"
        ? interestAsk
          ? `Account S earns the same interest every year: ${rate} of the starting amount, for all ${t} years. Find Account C's interest from its balance, then subtract Account S's interest.`
          : `Account S adds the same interest every year: ${rate} of the starting amount. Find both balances after ${t} years, then subtract.`
        : interestAsk
          ? `Account S earns the same interest every year: ${rate} of the starting amount, for all ${t} years. This ${voice === "grade-8" ? "grade 8" : "high-school"} question asks for the ${asked}. Find Account C's interest from its balance, then subtract Account S's interest.`
          : `Account S adds the same interest every year: ${rate} of the starting amount. This ${voice === "grade-8" ? "grade 8" : "high-school"} question asks for the ${asked}. Find both balances after ${t} years, then subtract.`;
    if (prompt.includes(money(gap)) || hint.includes(money(gap))) continue;
    const gapLine = interestAsk
      ? `The interest gap is ${money(compoundInterest)} − ${money(simpleInterest)} = ${money(gap)}.`
      : `The balance gap is ${money(C)} − ${money(S)} = ${money(gap)}.`;
    const close = interestAsk
      ? `After ${t} years, Account C earns ${money(gap)} more interest than Account S.`
      : `After ${t} years, Account C holds ${money(gap)} more than Account S.`;
    return {
      variant: interestAsk ? "interest-gap" : "balance-gap",
      given: {
        P,
        pctTimes2,
        t,
        formula: axes.rounding === "formula" ? 1 : 0,
        interestAsk: interestAsk ? 1 : 0,
      },
      value: gap,
      prompt,
      hint,
      explanation: [
        "Simple interest is the same amount every year, figured on the first deposit only.",
        "Compound interest grows the whole balance, so earlier interest earns interest too.",
        `Account S earns simple interest: ${rate} of ${principalText(Pc)} each year, which is ${oneYearText}. After ${t} years the interest is ${t} × ${oneYearText.replace(" dollars", "")} = ${choiceMoney(simpleInterest, simpleInterest % 100 !== 0)}, and the balance is ${choiceMoney(S, S % 100 !== 0)}.`,
        axes.rounding === "formula" ? formulaLine : yearlyLine,
        gapLine,
        close,
      ],
      correct: money(gap),
      wrong: chosen.map(([c, feedback]) => [money(c), feedback]),
    };
  }
  throw new Error("No tie-free interest gap");
}

export const interestGrade8Template: TemplateMetadata = {
  id: "interest-compare-years-grade-8",
  version: 2,
  reprintsFrom: 1,
  title: "Simple and compound interest in middle school",
  skillId: "percent-change",
  gradeBand: "6–8",
  difficultyOffset: 0.15,
  requiredResponseCapability: "single-choice-v1",
  description:
    "Compare a simple-interest account with a compound-interest account at the same rate, including a half percent. The compound balance may be rounded each year or once from A = P(1 + r)^t. Ask for the balance gap or the interest gap, in exact cents.",
};
