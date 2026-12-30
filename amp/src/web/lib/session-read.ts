import { AppError } from "./AppError";
import { signedInHint } from "./session-hint";

/*
 * A read of who is signed in that fails is not "signed out". The server may
 * be starting again, or the network gone for a moment: the page waits and
 * asks again, then says AMP couldn't be reached. It never opens the pitch or
 * the sign-in screen for an account this browser knows.
 */

const UNREAD = "session_unread";

/** The failure of the session check itself, as a person reads it. */
export function sessionUnread(cause: unknown) {
  if (cause instanceof AppError && cause.code === UNREAD) return cause;
  const failure = new AppError(
    "unavailable",
    "AMP couldn’t be reached. This page opens as soon as it can.",
    true,
    null,
    UNREAD,
  );
  failure.cause = cause;
  return failure;
}
export const isSessionUnread = (error: unknown) =>
  error instanceof AppError && error.code === UNREAD;

/** Whether an account's read is worth another ask: the server or the network
 * failed, never a refusal or an answer AMP can't read. */
const passing = (error: unknown) =>
  !(error instanceof AppError) ||
  (error.retry && (error.kind === "unavailable" || error.kind === "network"));

/** Long enough for a server's restart, on a page with nothing to show yet:
 * two more asks, 1 and 2 seconds apart (a route may read it twice). A browser with no account on
 * `/` asks once more, then opens the landing page (app/router.tsx), which
 * keeps asking behind it (`askUntilRead`). */
export const PATIENT = {
  retry: (failures: number, error: unknown) =>
    passing(error) &&
    failures < (window.location.pathname === "/" && !signedInHint() ? 1 : 2),
  retryDelay: (attempt: number) => 1000 * 2 ** attempt,
} as const;

let asking: Promise<void> | null = null;
/** Asks again, quietly, until the session check answers. One asker at a
 * time: whoever else waits, waits on the same answer. */
export function askUntilRead(ask: () => Promise<unknown>) {
  asking ??= untilRead(ask).finally(() => {
    asking = null;
  });
  return asking;
}
async function untilRead(ask: () => Promise<unknown>) {
  for (let wait = 3000; ; wait = Math.min(wait * 2, 30_000)) {
    await new Promise((done) => setTimeout(done, wait));
    try {
      await ask();
      return;
    } catch (error) {
      console.warn("The session still couldn’t be read", error);
    }
  }
}
