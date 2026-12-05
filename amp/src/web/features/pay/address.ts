import type { SignedInMe } from "../../../account/contracts";
import { childFamily } from "../spaces/learner-urls";

/*
 * Where paying lives (docs/architecture/web-app.md, "Pay"): an overlay
 * nested under the screen it was opened from, which stays behind it.
 *
 *   /family/<family>/kids/<learner>/pay           over the child's page
 *   /family/<family>/pay/<learner>                over the family's Today
 *   /family/<family>/settings/pay/<learner>       over the family's Settings
 *   /account/pay/<learner>                        over the account
 *   /me/pay/<learner>                             over the adult's levels
 *   /practice/<learner>[/<focus>]/pay/<learner>   over practice
 *
 * and under each base, `/done` (back from Stripe) and `/invoice/<invoice>`
 * (the invoice made). Closing goes to the origin: exactly the screen behind.
 * Nothing else rides in the address: the tab, the plan, the program and the
 * education-funds step live in the pay store (store.ts).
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

const CHILD_PAGE = /^\/family\/([^/]+)\/kids\/([^/]+)$/;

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

/** The overlay over `origin` for a learner: on their own page, its `/pay`;
 * anywhere else, `/pay/<learner>`. */
export function payOver(origin: string, learnerId: string) {
  const child = CHILD_PAGE.exec(origin);
  return child && decodeURIComponent(child[2]!) === learnerId
    ? `${origin}/pay`
    : `${origin.replace(/\/$/, "")}/pay/${encodeURIComponent(learnerId)}`;
}

/** A learner's own place, where paying opens when nothing else names one
 * (an older link, Stripe's return in another tab): a child's page in their
 * family; the adult's (or a practice profile's) account. */
export function learnerOrigin(me: SignedInMe, learnerId: string) {
  const learner = me.family.learners.find((entry) => entry.id === learnerId);
  const family =
    learner && !learner.adult && !learner.simulation
      ? childFamily(me, learnerId)
      : null;
  return family
    ? `/family/${family}/kids/${encodeURIComponent(learnerId)}`
    : "/account";
}

/** A learner's practice, mixed or held to a type, a skill or an area
 * (features/spaces/identity.ts `practicePath`). */
const PRACTICE = /^\/practice\/[^/]+(?:\/(?:types|skills|areas)\/[^/]+)?$/;

/** The screens a pay overlay opens over (app/family-routes.tsx, router.tsx,
 * app/account-overlays.tsx): the family's Today, a child's page, the
 * settings hubs (family Settings, `/account`), Billing, and the adult's own
 * places, their levels (`/me`) and practice, so "Continue with AMP" on the
 * pause and "See plans" at a checkpoint open over the very screen they are
 * on and close back to it. */
const HOSTS = [
  /^\/family\/[^/]+$/,
  /^\/family\/[^/]+\/kids\/[^/]+$/,
  /^\/family\/[^/]+\/settings$/,
  /^\/account$/,
  /^\/me$/,
  PRACTICE,
];
export const isPayHost = (pathname: string) =>
  HOSTS.some((host) => host.test(pathname.replace(/\/+$/, "")));

/** The practice a pay overlay is open over (`/practice/<learner>/pay/…`),
 * or null: the practice screen behind it keeps showing that practice, as
 * if the overlay's own address were not there (app/router.tsx, app-routes.ts). */
export function practiceUnderPay(pathname: string): string | null {
  const address = payAddress(pathname);
  return address && PRACTICE.test(address.origin) ? address.origin : null;
}
