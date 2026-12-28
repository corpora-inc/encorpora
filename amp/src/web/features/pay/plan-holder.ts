import type { SignedInMe } from "../../../account/contracts";
import { learnerOrigin, payOver } from "./address";
import { liveLearner, payableLearners } from "./paths";
import { payState, usePayStore } from "./store";
import type { PayLearner } from "./context";

/*
 * Whose plan a card payment is. A family's first card checkout is also the
 * parent's consent, so it is the account's, and its plan is given to a
 * learner after it is paid (docs/stripe.md, "Purchase before learner
 * enrollment"). The learner it goes to is the one it was bought for, never
 * the one whose screen happens to be open; where nothing says who that is,
 * the parent is asked (WhoIsItFor.tsx).
 */

type Purchase = {
  id: string;
  learnerId?: string | null;
  intendedLearnerId?: string | null;
};

/** The learner a purchase was bought for: the one the server gave it to, the
 * one its checkout named, or, for a checkout from before those named one, the
 * one this tab opened it for. Null when none says, or when that learner can't take it any more (deleted, or has access already). */
export function planHolder(
  me: SignedInMe,
  purchase: Purchase | null | undefined,
): PayLearner | null {
  if (!purchase) return null;
  if (purchase.learnerId) return liveLearner(me, purchase.learnerId) ?? null;
  const returned = payState(me.account.id).returned;
  const learner = purchase.intendedLearnerId
    ? liveLearner(me, purchase.intendedLearnerId)
    : returned?.kind === "enrollment" && returned.checkoutId === purchase.id
      ? liveLearner(me, returned.learnerId)
      : undefined;
  return learner && !learner.hasAccess ? learner : null;
}

/** `planHolder`, following the tab's record of its checkout. */
export function usePlanHolder(
  me: SignedInMe,
  purchase: Purchase | null | undefined,
) {
  usePayStore((state) => state.accounts[me.account.id]?.returned);
  return planHolder(me, purchase);
}

/** The learners a paid plan can be given to: the children without one, then
 * the adult's own practice. */
export function planTakers(me: SignedInMe): PayLearner[] {
  const adult = me.family.learners.filter(
    (entry) => entry.adult && !entry.deletedAt && !entry.simulation,
  );
  return [...new Set([...payableLearners(me), ...adult])].filter(
    (entry) => !entry.hasAccess,
  );
}

/** A learner's payment confirmation, over their own place. */
export const paymentOf = (me: SignedInMe, learnerId: string) =>
  `${payOver(learnerOrigin(me, learnerId), learnerId)}/done`;
