import { FREE_ONLINE_PROBLEMS, TRIAL_WORKBOOKS_MAX } from "../learning/free-limits";
import type { Schedule } from "./schedule";

/**
 * What the arcade asks of a grown-up while a game is played, and where each
 * ask leads (docs/public-arcade.md, "The ladder"). Words and names only: the
 * player shows them, the server counts them by name.
 *
 * Every line speaks to the grown-up (the bar puts "Grown-ups:" before it) and
 * says one plain fact of AMP. Each fits two lines beside its link at 320 px:
 * tests/public-arcade.test.ts holds the length.
 */

/** Where an ask leads. The address of each is on the page
 * (pages.tsx `WAYS`), never in the player: a script on a page directed to
 * children names no other site (scripts/lib/child-directed.ts). */
export type Way = "account" | "plans" | "funds" | "study" | "sign-in";

export type AskLine = {
  /** What it is counted under. New words, new name: a count is of one line. */
  readonly id: string;
  readonly text: string;
  readonly link: string;
  /** True only where right answers earn play (contracts.ts `PublicShelf`). */
  readonly earns?: true;
};

/** The bar's lines, by way. Which go up, and when, is schedule.ts. */
export const BAR_ASKS = [
  {
    way: "account",
    lines: [
      {
        id: "account-next",
        text: "AMP picks each next math problem from every answer.",
        link: "Make a free account",
      },
      {
        id: "account-free",
        text: `${FREE_ONLINE_PROBLEMS} math problems and ${TRIAL_WORKBOOKS_MAX} workbooks, free. No card.`,
        link: "Make a free account",
      },
      {
        id: "account-earns",
        text: "right answers in math earn more play.",
        link: "Make a free account",
        earns: true,
      },
    ],
  },
  {
    way: "plans",
    lines: [
      {
        id: "plans-whole",
        text: "AMP is a complete math curriculum, K to precalculus.",
        link: "Plans and prices",
      },
      {
        id: "plans-term",
        text: "AMP is sold by the month or by the year.",
        link: "Plans and prices",
      },
    ],
  },
  {
    way: "funds",
    lines: [
      {
        id: "funds-esa",
        text: "have an ESA? In some states it can pay for AMP.",
        link: "Find your state",
      },
      {
        id: "funds-choice",
        text: "some school-choice funds can pay for AMP.",
        link: "Find your state",
      },
    ],
  },
  {
    way: "study",
    lines: [
      {
        id: "study-free",
        text: "learners in our research study use AMP free.",
        link: "About the study",
      },
      {
        id: "study-part",
        text: "AMP is free for learners who take part in our study.",
        link: "About the study",
      },
    ],
  },
] as const satisfies readonly { way: Way; lines: readonly AskLine[] }[];

export type BarAskId = (typeof BAR_ASKS)[number]["lines"][number]["id"];
export type BarAsk = AskLine & { readonly id: BarAskId; readonly way: Way };

export const barAskIds: readonly BarAskId[] = BAR_ASKS.flatMap(({ lines }) =>
  lines.map((line): BarAskId => line.id),
);

type Sayable = AskLine & { readonly id: BarAskId };
const linesFor = (way: Way): readonly Sayable[] => {
  const ask = BAR_ASKS.find((entry) => entry.way === way);
  if (!ask) throw new Error(`The bar has no line for ${way}`);
  return ask.lines;
};

/**
 * The day's `nth` line (1 is the first) where lines rotate: the ways in their
 * order, round and round. A way's wordings take turns each time round, and
 * start one further along each day, so every line is seen early on some days.
 * `day` is the browser's calendar day (`2026-12-22`), the same for everyone,
 * so nothing about a visitor is needed to choose.
 */
export function rotatingAsk(
  ways: readonly Way[],
  nth: number,
  day: string,
  earns: boolean,
): BarAsk {
  const at = nth - 1;
  const way = ways[at % ways.length]!;
  const sayable = linesFor(way).filter((line) => earns || !line.earns);
  const turn =
    Math.floor(at / ways.length) +
    Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return { ...sayable[turn % sayable.length]!, way };
}

/** The line that stays: the first of these that is true here. */
export function standingAsk(ids: readonly BarAskId[], earns: boolean): BarAsk {
  for (const id of ids)
    for (const { way, lines } of BAR_ASKS)
      for (const line of lines as readonly Sayable[])
        if (line.id === id && (earns || !line.earns)) return { ...line, way };
  throw new Error(`None of these lines is true here: ${ids.join(", ")}`);
}

/**
 * The line that goes up as play passes from `before` to `after` seconds of
 * the day, or null for no change. `before` is null as a game opens. Never one
 * at the stop: the last screen is there.
 */
export function lineDue(
  { line, stopAtSeconds }: Schedule,
  before: number | null,
  after: number,
  day: string,
  earns: boolean,
): BarAsk | null {
  if (line.kind === "stay") return before === null ? standingAsk(line.lines, earns) : null;
  if (before === null || after >= stopAtSeconds) return null;
  const nth = Math.floor(after / line.everySeconds);
  return nth > Math.floor(before / line.everySeconds)
    ? rotatingAsk(line.ways, nth, day, earns)
    : null;
}

/** The last screen's other ways on, under "Make a free account". */
export const LIMIT_WAYS = [
  { way: "plans", ask: "limit-plans", link: "Plans and prices" },
  { way: "funds", ask: "limit-funds", link: "Pay with ESA funds" },
  { way: "study", ask: "limit-study", link: "Join the study" },
  { way: "sign-in", ask: "limit-sign-in", link: "Sign in" },
] as const satisfies readonly { way: Way; ask: string; link: string }[];
