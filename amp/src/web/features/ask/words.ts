import { useEffect, useRef } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { track } from "../../lib/analytics";
import {
  priceLine,
  programPriceLine,
  type ProgramOnSale,
} from "../plans/offers";
import type { AskMoment, AskPersona } from "./rule";

type Learner = SignedInMe["family"]["learners"][number];

/* What the asks say, by moment and persona. Prices come from the offers
   passed in, never from here; a program is named as how the account pays,
   never as approving the purchase. */

/** What the card says first: the moment, for this learner. */
export function askFact(
  moment: Exclude<AskMoment, "100">,
  persona: Exclude<AskPersona, "teacher">,
  learner: Pick<Learner, "name" | "adult" | "freeAllowance"> | undefined,
): string {
  const own = !learner || learner.adult || persona === "adult";
  const name = learner?.name ?? "";
  const total = learner?.freeAllowance?.problems.total ?? 100;
  switch (moment) {
    case "first-result":
      return own ? "Keep going with a plan." : `Keep ${name} going with a plan.`;
    case "workbook":
      return own
        ? "With a plan, you get a new workbook every day, made from your progress."
        : `With a plan, ${name} gets a new workbook every day, made from their progress.`;
    case "25":
    case "50": {
      // The count as it stands (the milestone is when the card first shows).
      const used = learner?.freeAllowance?.problems.used ?? Number(moment);
      return own
        ? `You’ve used ${used} of the ${total} free problems.`
        : `${name} has used ${used} of the ${total} free problems.`;
    }
  }
}

/** What a plan gives and costs, in one line: the program's invoice when the
 * account pays with one, else the card plans (monthly first for an adult
 * learning for themselves); a tutor's students' parents pay their own way. */
export function askOffer(
  persona: Exclude<AskPersona, "teacher">,
  prices: Parameters<typeof priceLine>[0],
  program: ProgramOnSale | null,
): string | null {
  if (persona === "tutor")
    return "Each student’s parent can continue AMP from their own page.";
  if (program)
    return `Unlimited practice and workbooks: ${programPriceLine(program)}.`;
  const line = priceLine(prices, persona === "adult" ? "month" : "year");
  return line ? `Unlimited practice and workbooks: ${line}.` : null;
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
