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
/** `new` until a session check has found no one signed in, then `out`: only
 * someone signing in after that makes the tab theirs. This page's copy:
 * storage can be refused, and the page still knows. */
type Note = "new" | "out";
let here: Note | null = null;
/** What the tab keeps: set, forgotten (null), or only read. */
function kept(next?: Note | null): string | null {
  try {
    if (next) sessionStorage.setItem(KEY, next);
    if (next === null) sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY);
  } catch (error) {
    console.warn("Coming from the games is known to this page only", error);
    return null;
  }
}

export function cleanArrival(): boolean {
  if (typeof location === "undefined") return false;
  if (!here && location.hash === FROM_GAMES) kept((here = "new"));
  return !!(here || kept());
}

/** As the page starts: takes the word off the address once the tab has it, so
 * a copied link is the page's own (before the router reads the address), and
 * puts it on any link to corpora.inc as it is followed, since the tab's note
 * is this origin's alone. */
export function takeArrivalWord() {
  if (!cleanArrival()) return;
  if (location.hash === FROM_GAMES)
    history.replaceState(history.state, "", location.pathname + location.search);
  for (const press of ["click", "auxclick", "contextmenu"])
    addEventListener(press, carry, true);
}
function carry({ target }: Event) {
  const link =
    target instanceof Element &&
    target.closest<HTMLAnchorElement>('a[href^="https://corpora.inc/"]');
  if (link && !link.hash && cleanArrival()) link.hash = FROM_GAMES;
}

/** A session check's answer. Someone who signs in here, or makes an account,
 * makes the tab theirs. One already signed in when the tab came from the
 * games did not: whoever was playing may be holding the device. */
export function sessionChecked(signedIn: boolean) {
  if (!cleanArrival()) return;
  if (!signedIn) kept((here = "out"));
  else if ((here ?? kept()) === "out") kept((here = null));
}
