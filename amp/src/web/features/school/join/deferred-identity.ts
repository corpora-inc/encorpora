import type { AuthSession } from "../../../auth";
import { notifyDeviceSessionChanged } from "../../../auth";
import type { HandOver } from "../../../lib/hand-over";
import { meOptions, queryClient } from "../../../lib/query";
import { currentSessionToken } from "../../../lib/session-generation";
import { clearStudentDevice } from "../../../lib/student-device";

// Kept apart from ./api so the router, which runs this on every screen, never
// carries the join screens' contracts into the entry's code.

/** The identity a hand-over is waiting to show with practice. */
let waiting: { session: AuthSession; shown?: () => void } | null = null;
/**
 * The child's sign-in is this device's (`rememberStudentSession`), and shows
 * with practice. A hand-over that is over before practice came takes that
 * sign-in with it: the grown-up, who never stopped being on screen, is the
 * tab's only person again, for whatever ended it (a sign-out, their own
 * practice, another screen). Once shown, the device is the child's, and only
 * the ways back end it. `shown` is told when that is.
 */
export function deferIdentity(
  session: AuthSession,
  turn: HandOver,
  shown?: () => void,
) {
  const mine = { session, shown };
  waiting = mine;
  turn.signal.addEventListener(
    "abort",
    () => {
      if (waiting !== mine) return;
      waiting = null;
      // Another tab's sign-in change makes this one read who it is again,
      // which is the child already: then they are on screen, as if shown.
      if (currentSessionToken() !== session.token) clearStudentDevice();
    },
    { once: true },
  );
}
/** The identity the next screen will show, while a hand-over waits: a
 * route's loader reads it to load what that person's screen holds. */
export const deferredIdentity = (): AuthSession | null =>
  waiting?.session ?? null;
/** Shows the handed child's identity, if one waits: called as the router
 * mounts the next screen, so the switch renders with practice. Keeps the
 * child's `/me`, fetched before the move, across the switch. */
export function applyDeferredIdentity() {
  if (!waiting) return;
  const { session, shown } = waiting;
  waiting = null;
  shown?.();
  const me = queryClient.getQueryData(meOptions(session).queryKey);
  // A family hand-over: Providers keeps the tree and the parent's cache.
  notifyDeviceSessionChanged(session, { handoff: true });
  if (me) queryClient.setQueryData(meOptions(session).queryKey, me);
}
