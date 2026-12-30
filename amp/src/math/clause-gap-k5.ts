import type { ClauseCtx } from "./clause-gap-kit.js";
import {
  multiSelect,
  pick,
  problem,
  shuffle,
  singleChoice,
  slots,
} from "./clause-gap-kit.js";
import { count } from "./agreement.js";

/** Elementary draws added beside a stored generator: a bare quotient with a
 * unit fraction, a mixed number read from a model, odd and even by name, and
 * a count by twos. */

const over = (n: number, d: number) => `\\frac{${n}}{${d}}`;

/** 4 ÷ 1/3, written without a story or a picture. */
function wholeByUnitFraction(ctx: ClauseCtx) {
  const { r } = ctx;
  const d = pick(r, [2, 3, 4, 5, 6, 8]);
  const whole = r(2, 9);
  const answer = whole * d;
  return problem({
    id: ctx.id,
    seed: ctx.seed,
    task: ctx.task,
    skillId: "unit-fraction-division",
    prompt: `What is $${whole}\\div${over(1, d)}$?`,
    response: { kind: "number", label: "Answer" },
    answer: String(answer),
    hint: `Ask how many pieces of size $${over(1, d)}$ fit in ${whole} wholes. Start with one whole: it holds ${d} of them.`,
    explanation: [
      `$${whole}\\div${over(1, d)}$ asks how many pieces of size $${over(1, d)}$ fit in ${whole}.`,
      `One whole is cut into ${d} pieces of that size, so each whole holds ${d}.`,
      `${whole} wholes hold ${whole} groups of ${d}: $${whole}\\times${d}=${answer}$.`,
      `Check by multiplying back: $${answer}\\times${over(1, d)}=${over(answer, d)}=${whole}$.`,
    ],
  });
}

/** 1/3 ÷ 4, written without a story or a picture. */
function unitFractionByWhole(ctx: ClauseCtx) {
  const { r } = ctx;
  const d = pick(r, [2, 3, 4, 5, 6, 8]);
  const people = r(2, 6);
  const parts = d * people;
  return problem({
    id: ctx.id,
    seed: ctx.seed,
    task: ctx.task,
    skillId: "unit-fraction-division",
    prompt: `What is $${over(1, d)}\\div${people}$?`,
    response: { kind: "fraction", label: "Answer (fraction)" },
    answer: `1/${parts}`,
    hint: `Cut a piece of size $${over(1, d)}$ into ${people} equal parts. How many parts that small would fill one whole?`,
    explanation: [
      `$${over(1, d)}\\div${people}$ shares one piece of size $${over(1, d)}$ into ${people} equal parts.`,
      `The whole holds ${d} pieces of that size. Cut every one into ${people} parts, and the whole holds $${d}\\times${people}=${parts}$ parts.`,
      `So one part is $${over(1, parts)}$ of the whole.`,
      `Check by multiplying back: $${people}\\times${over(1, parts)}=${over(people, parts)}=${over(1, d)}$.`,
    ],
  });
}

/** Name the mixed number shaded across several strips, as two blanks. */
function mixedFromModel(ctx: ClauseCtx) {
  const { r } = ctx;
  const d = pick(r, [2, 3, 4, 5, 6, 8]);
  const whole = r(1, 2);
  const extra = r(1, d - 1);
  const pieces = whole * d + extra;
  const strips = whole + 1;
  const built = slots(
    r,
    [
      {
        id: "whole",
        label: "Whole number",
        // The strip that is only partly shaded, or the pieces, taken as wholes.
        options: [String(whole), String(strips), String(pieces)],
        correct: String(whole),
      },
      {
        id: "fraction",
        label: "Fraction",
        // The unshaded pieces, every piece drawn as the bottom number, or all
        // the shaded pieces.
        options: [
          `${extra}/${d}`,
          `${d - extra}/${d}`,
          `${extra}/${d * strips}`,
          `${pieces}/${d}`,
        ],
        correct: `${extra}/${d}`,
      },
    ],
    "Build the mixed number",
  );
  return problem({
    id: ctx.id,
    seed: ctx.seed,
    task: ctx.task,
    skillId: "mixed-numbers",
    prompt: `Each strip is one whole. What mixed number is shaded? Choose its whole number and its fraction.`,
    figure: {
      kind: "fraction-strips",
      parts: d,
      wholes: strips,
      unit: "one whole",
      rows: [{ selected: pieces, label: "shaded" }],
    },
    response: built.response,
    answer: built.answer,
    hint: `Count the strips that are shaded all the way across. Then look at the last strip: it is cut into ${d} equal pieces.`,
    explanation: [
      `A mixed number is a whole number and a fraction together. Every strip is cut into ${d} equal pieces.`,
      `${count(whole, "strip")} ${whole === 1 ? "is" : "are"} shaded all the way across, so the whole number is ${whole}.`,
      `The last strip has ${extra} of its ${d} pieces shaded, so the fraction is $${over(extra, d)}$.`,
      `The shaded amount is $${whole}${over(extra, d)}$.`,
    ],
  });
}

const parity = (n: number) => (n % 2 ? "odd" : "even");
const pairsOf = (n: number) =>
  `${n} makes ${count(Math.floor(n / 2), "pair")} with ${n % 2 ? "1 left over" : "none left over"}`;

function oddOrEven(ctx: ClauseCtx) {
  const { r } = ctx;
  const n = r(3, 20);
  const word = parity(n);
  const choice = singleChoice(
    r,
    (["odd", "even"] as const).map((name) => ({
      label: name === "odd" ? "Odd" : "Even",
      correct: name === word,
      feedback:
        name === "odd"
          ? `An odd number has 1 left over after making pairs. ${pairsOf(n)}.`
          : `An even number makes pairs with none left over. ${pairsOf(n)}.`,
    })),
    "Choose odd or even",
  );
  return problem({
    id: ctx.id,
    seed: ctx.seed,
    task: ctx.task,
    skillId: "odd-and-even",
    prompt: `Is ${n} odd or even?`,
    ...(n <= 16 && r(0, 1) === 0
      ? {
          figure: {
            kind: "grouped-counters" as const,
            total: n,
            groupSize: 2,
            unit: "counters",
          },
        }
      : {}),
    response: choice.response,
    answer: choice.answer,
    choiceFeedback: choice.choiceFeedback,
    hint: `Put ${n} counters into pairs. An even number leaves none over. An odd number leaves one.`,
    explanation: [
      `A number is even when it makes pairs with none left over. It is odd when 1 is left over.`,
      `${pairsOf(n)}.`,
      `So ${n} is ${word}.`,
    ],
  });
}

function pickOddOrEven(ctx: ClauseCtx) {
  const { r } = ctx;
  const word = r(0, 1) === 0 ? "odd" : "even";
  const wanted = r(2, 3);
  const pool = shuffle(
    r,
    Array.from({ length: 20 }, (_, i) => i + 1),
  );
  const right = pool.filter((n) => parity(n) === word).slice(0, wanted);
  const wrong = pool.filter((n) => parity(n) !== word).slice(0, 5 - wanted);
  const built = multiSelect(
    r,
    [
      ...right.map((n) => ({ label: String(n), correct: true })),
      ...wrong.map((n) => ({ label: String(n) })),
    ],
    `Select the ${word} numbers`,
  );
  const shown = built.response.options.map((o) => Number(o.label));
  return problem({
    id: ctx.id,
    seed: ctx.seed,
    task: ctx.task,
    skillId: "odd-and-even",
    prompt: `Which of these numbers are ${word}? Select every ${word} number.`,
    response: built.response,
    answer: built.answer,
    hint: `Start with ${shown[0]}. Put ${count(shown[0]!, "counter")} into pairs and see whether one is left over. Then try the next number.`,
    explanation: [
      `An even number makes pairs with none left over. An odd number has 1 left over.`,
      ...shown.map((n) => `${pairsOf(n)}, so ${n} is ${parity(n)}.`),
    ],
  });
}

function countByTwos(ctx: ClauseCtx) {
  const { r } = ctx;
  const start = 2 * r(0, 47);
  const terms = [0, 1, 2, 3].map((i) => start + 2 * i);
  const at = r(1, 3);
  const answer = terms[at]!;
  const before = terms[at - 1]!;
  return problem({
    id: ctx.id,
    seed: ctx.seed,
    task: ctx.task,
    skillId: "skip-counting",
    prompt: `Count by 2s: ${terms.map((t, i) => (i === at ? "□" : t)).join(", ")}. What number is missing?`,
    response: { kind: "number", label: "Answer" },
    answer: String(answer),
    hint: `Each number is 2 more than the one before. Go up 2 from ${before}.`,
    explanation: [
      `Counting by 2s means each number is 2 more than the one before.`,
      `The number before the box is ${before}, and ${before} + 2 = ${answer}.`,
      at < 3
        ? `Check: ${answer} + 2 = ${terms[at + 1]}, the number after the box.`
        : `Check: the count is ${terms.join(", ")}, going up 2 each time.`,
    ],
  });
}

export function buildK5Clause(ctx: ClauseCtx) {
  switch (`${ctx.id}:${ctx.task}`) {
    case "whole-unit-groups:bare-quotient":
      return wholeByUnitFraction(ctx);
    case "unit-fraction-share:bare-quotient":
      return unitFractionByWhole(ctx);
    case "improper-whole-part:name-from-model":
      return mixedFromModel(ctx);
    case "pairing-leftover:odd-or-even":
      return oddOrEven(ctx);
    case "pairing-leftover:select-odd-or-even":
      return pickOddOrEven(ctx);
    case "skip-count-missing:by-twos":
      return countByTwos(ctx);
    default:
      throw new Error(`No clause ${ctx.id}:${ctx.task}`);
  }
}
