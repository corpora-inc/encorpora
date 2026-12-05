import { expect, test } from "vitest";
import { CHECKPOINTS } from "../../../../learning/checkpoints";
import { askFact, askOffer } from "../words";

/* The checkpoints' lines (docs/commerce-experience.md, "Asking"): one true
   thing each, never the same twice, no price and no count but the learner's
   own. */

const pip = (used: number) => ({
  name: "Pip",
  freeAllowance: {
    problems: { total: 100 as const, used, remaining: 100 - used },
    workbooks: { total: 5, earned: 1, made: 1, available: 0, nextAt: 20 },
  },
});
const moments = ["first-result", ...CHECKPOINTS.map((at) => `${at}`)] as const;
const lines = (
  persona: "parent" | "adult",
  funds = { program: null, id: null },
) =>
  moments.map((moment) =>
    askFact(
      moment as Parameters<typeof askFact>[0],
      persona,
      persona === "adult"
        ? {
            ...pip(moment === "first-result" ? 8 : Number(moment)),
            adult: true,
          }
        : pip(moment === "first-result" ? 8 : Number(moment)),
      funds,
    ),
  );

test("nine lines, each different, for a parent and for an adult", () => {
  for (const persona of ["parent", "adult"] as const) {
    const said = lines(persona);
    expect(said).toHaveLength(9);
    expect(new Set(said).size).toBe(9);
    for (const line of said) {
      expect(line).not.toMatch(/\$|\ba\s(year|month)\b/);
      // "With a plan" only where a plan changes it: practice and workbooks
      // beyond the free ones, and a family's second parent.
      if (/with a plan/i.test(line))
        expect(line).toMatch(/going with a plan|workbooks don’t run out/);
    }
  }
});

test("the counts are the learner's own, and the guarantee is the billing's", () => {
  const parent = lines("parent");
  expect(parent[4]).toBe(
    "Pip has 50 free problems left. A plan keeps practice going after them.",
  );
  expect(parent[5]).toBe("Plans come with a 30‑day money‑back guarantee.");
  expect(parent[8]).toBe(
    "Pip has 10 free problems left. Cost in the way? Write to us at support@corpora.inc.",
  );
  expect(lines("adult")[4]).toBe(
    "You have 50 free problems left. A plan keeps practice going after them.",
  );
});

test("the price alone at a checkpoint; with its lead-in on the first result", () => {
  const offers = [
    {
      id: "y".repeat(64),
      mode: "test",
      currency: "USD",
      amountMinor: 12_345,
      formattedAmount: "",
      interval: "year",
      learnerCount: 1,
    },
  ] as Parameters<typeof askOffer>[1];
  const plain = (line: string | null) => line?.replaceAll("\u00a0", " ");
  expect(plain(askOffer("parent", offers, null, true))).toBe("$123.45 a year.");
  expect(plain(askOffer("parent", offers, null))).toBe(
    "Unlimited practice and workbooks: $123.45 a year.",
  );
});

test("every ask says the year first, whoever reads it and however the offers arrive", () => {
  const offer = (amountMinor: number, interval: "year" | "month") => ({
    id: interval.repeat(64).slice(0, 64),
    mode: "test" as const,
    currency: "USD",
    amountMinor,
    formattedAmount: "",
    interval,
    learnerCount: 1,
  });
  const year = offer(12_345, "year");
  const month = offer(1_234, "month");
  const plain = (line: string | null) => line?.replaceAll(" ", " ");
  for (const offers of [
    [year, month],
    [month, year],
  ] as Parameters<typeof askOffer>[1][])
    for (const persona of ["parent", "adult"] as const) {
      expect(plain(askOffer(persona, offers, null, true))).toBe(
        "$123.45 a year or $12.34 a month.",
      );
      expect(plain(askOffer(persona, offers, null))).toBe(
        "Unlimited practice and workbooks: $123.45 a year or $12.34 a month.",
      );
    }
});
