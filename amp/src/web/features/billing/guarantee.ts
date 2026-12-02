import { formatUsd } from "./payment-url";

/*
 * The guarantee and how a price is written, one owner for every screen that
 * sells: the pitch (features/pitch/BuyOptions.tsx re-exports these), Plans,
 * the asks and the allowance pause. Dependency-light: the pitch's entry
 * loads it.
 */

export const REFUND_POLICY_URL = "https://corpora.inc/legal/refund/";
/** The guarantee, the same on every route that carries it; the asterisk
 * points to `GUARANTEE_FOOTNOTE` (https://corpora.inc/legal/refund/). */
// Non-breaking hyphens (U+2011): "money‑back" never splits across lines.
export const GUARANTEE_LINE = "30‑day money‑back guarantee*";
/** Without its asterisk: where the asterisk is a link to the policy. */
export const GUARANTEE_SHORT = "30‑day money‑back";
export const GUARANTEE_FOOTNOTE =
  "*Refunds go back the way you paid: to your card, or to your child’s education‑fund account. A few education programs don’t allow refunds; if yours is one, we’ll tell you before you pay.";

/** Whole dollars read "$599"; an amount with cents keeps them ("$49.50"). */
export function formatPrice(minor: number) {
  return minor % 100 === 0
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(minor / 100)
    : formatUsd(minor);
}
