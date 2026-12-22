/**
 * A tab that came from the public arcade (docs/public-arcade.md, "Clean
 * arrival"). Those pages are directed to children, so whoever follows a link
 * from one is not measured until an account is there: no analytics, no Google
 * tag, no visitor id (16 CFR 312.2 "Collects", 312.5(a)).
 *
 * Every link that leaves the arcade ends in `#from-games`. The word is the
 * same for everyone, and a browser never sends a fragment to a server. The
 * tab keeps it in session storage, which ends with the tab. What it switches
 * off, it does through the switches there are: a student's device's
 * (analytics.ts, library/collect.ts) and Global Privacy Control's
 * (funded-entry.ts, program-choice.ts).
 *
 * No imports: the open library's script carries it too.
 */
export const FROM_GAMES = "#from-games";
const KEY = "amp.from-games";
/** This page's copy: storage can be refused, and the page still knows. */
let here = false;
/** What the tab keeps: set, forgotten, or only read. */
function kept(next?: "set" | "forget"): boolean {
  try {
    if (next === "set") sessionStorage.setItem(KEY, "1");
    if (next === "forget") sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY) === "1";
  } catch (error) {
    console.warn("Coming from the games is known to this page only", error);
    return false;
  }
}

export function cleanArrival(): boolean {
  if (typeof location === "undefined") return false;
  if (!here && location.hash === FROM_GAMES) {
    here = true;
    kept("set");
  }
  return here || kept();
}

/** Takes the word off the address once the tab has it, so a copied link is
 * the page's own. Before the router reads the address. */
export function takeArrivalWord() {
  if (cleanArrival() && location.hash === FROM_GAMES)
    history.replaceState(history.state, "", location.pathname + location.search);
}

/** Someone signed in, or made an account: the tab is that person's. */
export function endCleanArrival() {
  if (!cleanArrival()) return;
  takeArrivalWord();
  here = false;
  kept("forget");
}
