import { skipToken, useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { use, useState } from "react";
import type { SignedInMe } from "../../account/contracts";
import type { AuthSession } from "../auth";
import { AppError } from "./AppError";
import { meOptions, sessionOptions } from "./query";

/**
 * The current session, the one way a component reads it
 * (docs/architecture/frontend-patterns.md, "Session"). It is read from the
 * Query cache (`sessionOptions`), its only owner, so every screen sees a
 * sign-in, renewal or sign-out at once; never pass it down as a prop, copy it
 * into state, or build a stand-in to call a hook with. A signed-in route's
 * guard (`beforeLoad`) makes sure of the session before its screen renders,
 * so on such a screen `useSession()` is never null. The session leaves the
 * cache only as the page leaves for sign-in (`signOut`, an ended sign-in in
 * app/router.tsx): the screen then holds still under its route's pending
 * screen rather than render without one. If the page has not left after
 * `LEAVE_MS`, a screen was opened without its guard; that fails into the
 * route's error screen, which logs it. Public screens use
 * `useSessionOrNull()`.
 */
export function useSession(): AuthSession {
  const session = useSessionOrNull();
  return session ?? use(signedOut());
}

/** The session on a screen anyone may open: null when signed out. */
export function useSessionOrNull(): AuthSession | null {
  return useQuery(sessionOptions).data ?? null;
}

/**
 * The session of the screen on view, for what is that screen's own (whose
 * practice it is, its badge). A parent's device handed to their child goes
 * back to the parent as the parent's screen loads
 * (lib/family-practice-history.ts): until that screen shows, the child's
 * practice is still up, and the session in the cache is already the
 * parent's. Read live, practice's badge asked again under the parent and
 * drew nobody's avatar for as long as the load took. So while another
 * screen loads, another account's session waits: the screen on view keeps
 * the one it had, as it keeps its account (app/LegacyApp.tsx) and its
 * address (features/spaces/useAddressed.ts). The same account's renewal is
 * taken at once. This is the one place a session is held in state.
 */
export function useShownSessionOrNull(): AuthSession | null {
  const live = useSessionOrNull();
  const idle = useRouterState({ select: (state) => state.status === "idle" });
  const [shown, setShown] = useState(live);
  const theirs =
    idle || (live?.accountId ?? null) === (shown?.accountId ?? null);
  if (theirs && shown !== live) setShown(live);
  return theirs ? live : shown;
}

/** The same on a part that is only up with a session (as `useSession`):
 * never null. */
export function useShownSession(): AuthSession {
  const session = useShownSessionOrNull();
  return session ?? use(signedOut());
}

/** This session's signed-in `/me` as the cache has it, for a mark that
 * stays in the bar whatever the screen is doing (whose session it is, the
 * way out). It loads `/me` when nothing has asked yet, but never asks again
 * on mount after a failure: the shell keeps its bar while it says a screen
 * didn't load, and a mark that retried as it mounted would start that screen
 * loading again, fail, and mount once more, without end. The screen's loads,
 * its "Try again" and window focus refresh it. */
export function useAccountOnHand(): SignedInMe | null {
  const session = useSessionOrNull();
  const me = useQuery({
    ...forSession(session, meOptions),
    retryOnMount: false,
  }).data;
  return me?.signedIn && me.account.id === session?.accountId ? me : null;
}

/** The sign-in itself, with its loading and failure, for the one hook that
 * shows them (`useLearningView`: the drawer and practice wait on, or say,
 * an unreadable sign-in). Everything else reads `useSession()` or
 * `useSessionOrNull()`. */
export function useSessionQuery() {
  return useQuery(sessionOptions);
}

/** A session's query on a screen that may be signed out:
 * `useQuery(forSession(session, meOptions))`. Signed out, it asks nothing
 * and stays pending. Use it instead of a stand-in session
 * (`{ accountId: "", token: "" }`) and an `enabled` flag. */
export function forSession<Options extends object>(
  session: AuthSession | null,
  options: (session: AuthSession) => Options,
): Options {
  return session
    ? options(session)
    : ({ ...options(SIGNED_OUT), queryFn: skipToken } as Options);
}
// Only ever paired with `skipToken` above: nothing is asked with it.
const SIGNED_OUT: AuthSession = { accountId: "", token: "" };

/** How long a page has to leave for sign-in once its session ended. */
export const LEAVE_MS = 10_000;
// One wait for every screen: `use` needs the same promise on each render.
let leaving: Promise<never> | undefined;
function signedOut() {
  leaving ??= new Promise<never>((_, reject) =>
    setTimeout(
      () =>
        reject(
          new AppError(
            "authentication",
            "You’re signed out. Sign in to continue.",
            false,
          ),
        ),
      LEAVE_MS,
    ),
  );
  return leaving;
}
