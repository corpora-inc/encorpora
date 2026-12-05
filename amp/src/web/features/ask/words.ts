import { useEffect, useRef } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { track } from "../../lib/analytics";
import { GUARANTEE_SHORT } from "../billing/guarantee";
import {
  priceLine,
  programPriceLine,
  programRefundTerms,
  type ProgramOnSale,
} from "../plans/offers";
import { SUPPORT_EMAIL } from "../support/support-email";
import type { AskMoment, AskPersona } from "./rule";

type Learner = SignedInMe["family"]["learners"][number];

/* What the asks say, by moment and persona. Prices come from the offers
   passed in, never from here; a program is named as how the account pays,
   never as approving the purchase. */

/** The account's program, as the asks read it: on sale now (its invoice
 * price and refund terms), and whether the account pays with one at all
 * (which keeps the scholarship line away, as on the pause). */
export type AskFunds = { program: ProgramOnSale | null; id: string | null };

/**
 * What the card says first: the moment, for this learner. At the
 * checkpoints, one true thing each, never the same twice (docs/commerce-
 * experience.md, "Asking"): "With a plan" only where a plan changes it; what
 * the free problems already have is said plainly. No price here, and no count
 * but the learner's own.
 */
export function askFact(
  moment: Exclude<AskMoment, "100">,
  persona: Exclude<AskPersona, "teacher">,
  learner: Pick<Learner, "name" | "adult" | "freeAllowance"> | undefined,
  funds: AskFunds = { program: null, id: null },
): string {
  const own = !learner || learner.adult || persona === "adult";
  const name = learner?.name ?? "";
  const problems = learner?.freeAllowance?.problems;
  const left = problems ? problems.total - problems.used : 0;
  const leftLine = own
    ? `You have ${left} free ${left === 1 ? "problem" : "problems"} left.`
    : `${name} has ${left} free ${left === 1 ? "problem" : "problems"} left.`;
  switch (moment) {
    case "first-result":
      return own
        ? "Keep going with a plan."
        : `Keep ${name} going with a plan.`;
    case "workbook":
      return own
        ? "With a plan, you get a new workbook every day, made from your progress."
        : `With a plan, ${name} gets a new workbook every day, made from their progress.`;
    case "20":
      return own
        ? "With a plan, workbooks don’t run out: a new one every day, made from your progress."
        : `With a plan, workbooks don’t run out: a new one every day, made from ${name}’s progress.`;
    case "30":
      return own
        ? "Skills you learn come back for review, so they stay learned."
        : `Skills ${name} learns come back for review, so they stay learned.`;
    case "40":
      return "Every kind of problem has its own lesson, one tap away.";
    case "50":
      return `${leftLine} A plan keeps practice going after them.`;
    case "60":
      return funds.program
        ? programRefundTerms(funds.program)
        : `Plans come with a ${GUARANTEE_SHORT} guarantee.`;
    case "70":
      return own
        ? "Answers from a printed workbook count toward your levels too."
        : "A plan covers both parents’ own practice too, each at their own level.";
    case "80":
      return "Many skills have a short lesson film.";
    case "90":
      return funds.id
        ? leftLine
        : `${leftLine} Cost in the way? Write to us at ${SUPPORT_EMAIL}.`;
  }
}

/** What a plan gives and costs, in one line: the program's invoice when the
 * account pays with one, else the card plans (monthly first for an adult
 * learning for themselves); a tutor's students' parents pay their own way. */
export function askOffer(
  persona: Exclude<AskPersona, "teacher">,
  prices: Parameters<typeof priceLine>[0],
  program: ProgramOnSale | null,
  /** The price alone: at a checkpoint, whose line above says what a plan
   * adds, never the same lead-in again. */
  bare = false,
): string | null {
  if (persona === "tutor")
    return "Each student’s parent can continue AMP from their own page.";
  const line = program
    ? programPriceLine(program)
    : priceLine(prices, persona === "adult" ? "month" : "year");
  if (!line) return null;
  return bare
    ? `${line[0]!.toUpperCase()}${line.slice(1)}.`
    : `Unlimited practice and workbooks: ${line}.`;
}

/** One showing, one `ask_view`, once the card is actually on screen. */
export function useAskShown(
  moment: AskMoment,
  persona: AskPersona | null,
  key: string,
) {
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!persona || sent.current === key) return;
    sent.current = key;
    track("ask_view", { moment, persona });
  }, [moment, persona, key]);
}
