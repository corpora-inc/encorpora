import { LandingView } from "./LandingView";
import { useSessionQuery } from "./session";

/** `landing_view` on a public page anyone may open (the study's page, the
 * comparisons, /schools): once the session is known, and only for a visitor
 * without one. The pitch, which only they see, uses `LandingView` itself. */
export function SignedOutLanding() {
  return useSessionQuery().data === null ? <LandingView /> : null;
}
