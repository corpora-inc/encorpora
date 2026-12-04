/*
 * How the pay sheet is being opened, for its one `pay_open`: the menu, an
 * ask card, Settings' plan or the allowance pause. In memory only, this
 * page's; a way in sets it as it opens the sheet, and the sheet takes it
 * once. A sheet opened otherwise (a link on a learner's row, a shared
 * address, a refresh) says none. Dependency-free: the menu, in the app's
 * entry, sets it.
 */

export type PayFrom = "menu" | "ask" | "settings" | "pause";

let from: PayFrom | undefined;

/** The sheet is about to open from `way`. */
export function openingPay(way: PayFrom) {
  from = way;
}

/** How this opening came, once: the next opening says its own. */
export function takePayFrom(): PayFrom | undefined {
  const way = from;
  from = undefined;
  return way;
}
