/*
 * Reading a pay overlay's address (the addresses are listed in
 * features/pay/address.ts): which screen is behind it and whose plan it is.
 * A leaf with no imports, so the app's entry (the router's scroll rule, the
 * frame, practice kept under the sheet) reads it without the pay feature.
 */

export type PayView =
  | { kind: "choose" }
  | { kind: "done" }
  | { kind: "invoice"; invoiceId: string };

export type PayAddress = {
  /** The screen behind the overlay, where closing goes. */
  origin: string;
  /** The overlay's own address: `<origin>/pay[/<learner>]`. */
  base: string;
  learnerId: string;
  view: PayView;
};

export const CHILD_PAGE = /^\/family\/([^/]+)\/kids\/([^/]+)$/;

/** What a pay overlay's address says, or null if it isn't one. */
export function payAddress(pathname: string): PayAddress | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const match = /^(.*?)\/pay(\/.*)?$/.exec(path);
  if (!match) return null;
  const origin = match[1] || "/";
  const rest = (match[2] ?? "").split("/").filter(Boolean);
  const child = CHILD_PAGE.exec(origin);
  let learnerId = child ? decodeURIComponent(child[2]!) : undefined;
  let base = `${origin}/pay`;
  if (!child) {
    const named = rest.shift();
    if (!named) return null;
    learnerId = decodeURIComponent(named);
    base = `${origin}/pay/${named}`;
  }
  const [step, id] = rest;
  const view: PayView =
    step === "done"
      ? { kind: "done" }
      : step === "invoice" && id
        ? { kind: "invoice", invoiceId: decodeURIComponent(id) }
        : { kind: "choose" };
  return { origin, base, learnerId: learnerId!, view };
}

/** A learner's practice, mixed or held to a type, a skill or an area
 * (features/spaces/identity.ts `practicePath`). */
export const PRACTICE =
  /^\/practice\/[^/]+(?:\/(?:types|skills|areas)\/[^/]+)?$/;

/** The practice a pay overlay is open over (`/practice/<learner>/pay/…`),
 * or null: the practice screen behind it keeps showing that practice, as
 * if the overlay's own address were not there (app/router.tsx, app-routes.ts). */
export function practiceUnderPay(pathname: string): string | null {
  const address = payAddress(pathname);
  return address && PRACTICE.test(address.origin) ? address.origin : null;
}
