import type { SignedInMe } from "../../../account/contracts";
import { childFamily } from "../spaces/learner-urls";
import { CHILD_PAGE, PRACTICE } from "./overlay-path";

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

export {
  payAddress,
  practiceUnderPay,
  type PayAddress,
  type PayView,
} from "./overlay-path";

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
