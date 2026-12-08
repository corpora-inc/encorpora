import type { Random } from "./distribution-practice";
import { spreadWrongs } from "./spread-wrongs";
import { defineAxis, wordingSince, type AxisSet } from "./variation/axes";

/** Resale profit on the existing profit template. Version 1 never draws it. */
export const profitResaleAxes = {
  kind: defineAxis("kind", ["business", "resale"] as const, {
    legacy: "business",
    silentLegacy: true,
    weights: [2, 3],
    since: 2,
  }),
} as const satisfies AxisSet;

const jobs = [
  { item: "desk", done: "painted desk", costs: ["Paint", "Brushes"] },
  { item: "stool", done: "finished stool", costs: ["Stain", "Screws"] },
  { item: "wagon", done: "repaired wagon", costs: ["Wheels", "Paint"] },
  { item: "lamp", done: "repaired lamp", costs: ["A cord", "A bulb"] },
  { item: "shelf", done: "refinished shelf", costs: ["Stain", "Sandpaper"] },
  { item: "bench", done: "painted bench", costs: ["Paint", "Boards"] },
] as const;

const pick = <T>(r: Random, items: readonly T[]) =>
  items[r(0, items.length - 1)]!;

const group = (n: number) => n.toLocaleString("en-US");

export function resaleMoney(cents: number, showCents: boolean): string {
  const dollars = Math.floor(cents / 100);
  const rest = cents % 100;
  const body = showCents
    ? `${group(dollars)}.${String(rest).padStart(2, "0")}`
    : group(dollars);
  const unit = !showCents && cents === 100 ? "dollar" : "dollars";
  return `${body} ${unit}`;
}

export type ResaleModel = {
  buy: number;
  costs: number[];
  sale: number;
  profit: number;
};

/**
 * Buy an item, pay one or two extra costs, and sell it.
 * Amounts are cents. One draw in three uses quarter dollars.
 * Rejects a draw where the money spent equals the profit.
 */
export function resaleDraw(r: Random): ResaleModel | null {
  const quarters = r(0, 2) === 0;
  const offset = () => (quarters ? pick(r, [0, 25, 50, 75]) : 0);
  const buy = r(10, 80) * 100 + offset();
  const extra = r(0, 1) + 1;
  const costs = Array.from({ length: extra }, () => r(3, 25) * 100 + offset());
  if (quarters && [buy, ...costs].every((c) => c % 100 === 0)) return null;
  const spent = buy + costs.reduce((s, c) => s + c, 0);
  const profit = r(4, 40) * 100 + (quarters ? offset() : 0);
  if (profit <= 0 || profit === spent) return null;
  const sale = spent + profit;
  return { buy, costs, sale, profit };
}

export function resalePrompt(
  model: ResaleModel,
  r: Random,
  under: number,
): {
  prompt: string;
  hint: string;
  explanation: string[];
  correct: string;
  wrong: [string, string][];
} {
  const job = pick(r, jobs);
  const showCents = [model.buy, model.sale, model.profit, ...model.costs].some(
    (c) => c % 100 !== 0,
  );
  const money = (c: number) => resaleMoney(c, showCents);
  const spent = model.buy + model.costs.reduce((s, c) => s + c, 0);
  const verb = (name: string) =>
    /s$/i.test(name) && !name.startsWith("A ") ? "cost" : "costs";
  const costSentences =
    model.costs.length === 1
      ? `${job.costs[0]} ${verb(job.costs[0]!)} ${money(model.costs[0]!)}.`
      : `${job.costs[0]} ${verb(job.costs[0]!)} ${money(model.costs[0]!)}. ${job.costs[1]} ${verb(job.costs[1]!)} ${money(model.costs[1]!)}.`;
  const prompt = `A ${job.item} is bought for ${money(model.buy)}. ${costSentences} The ${job.done} sells for ${money(model.sale)}. What is the profit?`;
  const hint = wordingSince(3)
    ? `Add the purchase price ${money(model.buy)} and every extra cost. Subtract that total from the selling price ${money(model.sale)}.`
    : `Add the purchase price and every extra cost. Profit is the selling price minus that total.`;
  const spentText = model.costs
    .map(
      (c, i) =>
        `${job.costs[i]!.toLowerCase()} ${verb(job.costs[i]!)} ${money(c)}`,
    )
    .join(" and ");
  const explanation = [
    `Profit is the money taken in minus everything that was spent.`,
    `The ${job.item} costs ${money(model.buy)}, and ${spentText}. The total spent is ${money(spent)}.`,
    `The selling price is ${money(model.sale)}. Subtract what was spent: ${money(model.sale)} − ${money(spent)} = ${money(model.profit)}.`,
    `The profit is ${money(model.profit)}.`,
  ];
  // Each wrong amount is one mistake a learner makes. The selling price, the
  // sum of every amount and the profit with the extra costs left out are
  // always above the profit; the money spent and a cost counted twice can sit
  // on either side. spreadWrongs varies how many sit below.
  const candidates: [number, string][] = [
    [model.sale, "That is the selling price. Subtract what was spent."],
    [
      spent,
      "That is the money spent. Profit is the selling price minus what was spent.",
    ],
    [
      spent + model.sale,
      "That adds every amount. Profit subtracts what was spent from the selling price.",
    ],
    [
      model.sale - model.buy,
      `That subtracts only the price of the ${job.item}. Subtract the extra ${model.costs.length === 1 ? "cost" : "costs"} too.`,
    ],
    ...model.costs.map((c, i): [number, string] => [
      model.profit - c,
      `That counts the ${job.costs[i]!.replace(/^A /, "").toLowerCase()} twice. Add each cost once.`,
    ]),
  ];
  const picked = spreadWrongs(r, model.profit, candidates, under);
  if (!picked) throw new Error("Need three");
  const wrong: [string, string][] = picked.map(([c, note]) => [money(c), note]);
  if (
    new Set([money(model.profit), ...wrong.map(([label]) => label)]).size !== 4
  )
    throw new Error("Need three");
  if (
    prompt.includes(money(model.profit)) ||
    hint.includes(money(model.profit))
  )
    throw new Error("Need three");
  return {
    prompt,
    hint,
    explanation,
    correct: money(model.profit),
    wrong,
  };
}
