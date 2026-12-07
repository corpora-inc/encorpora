/** How long Try it free waits to learn whether answering before an account
 * is on, before it takes the visitor to sign-up as it always did. */
const WAIT_MS = 2500;

/** Why answering before an account isn't open to this visitor: the server
 * said it is off ("off"), it didn't answer in time ("timeout"), or the
 * request failed or came back unreadable ("network"). */
export type VisitUnavailableReason = "off" | "timeout" | "network";
export type VisitAnswer =
  { available: true } | { available: false; reason: VisitUnavailableReason };

/** The server's own answer, kept for the life of the page. */
let answered: VisitAnswer | undefined;
/** A question still out: a press while it is out waits for it. */
let asking: Promise<VisitAnswer> | undefined;

/**
 * Whether this server takes a visit's answers before an account
 * (`GET /api/v1/visit`), asked as the pitch paints so the button usually
 * knows before it is pressed. Only the server's answer is kept: a non-OK
 * status or `available` not true is "off" for this page. A question that
 * timed out or failed on the network is asked again at the next call (the
 * press), still bounded by WAIT_MS, so a slow moment at page load doesn't
 * decide a press made much later.
 */
export function visitAvailable(): Promise<VisitAnswer> {
  if (answered) return Promise.resolve(answered);
  if (asking) return asking;
  const question = ask().finally(() => {
    if (asking === question) asking = undefined;
  });
  return (asking = question);
}

async function ask(): Promise<VisitAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAIT_MS);
  try {
    const response = await fetch("/api/v1/visit", {
      signal: controller.signal,
      credentials: "same-origin",
    });
    if (!response.ok) {
      console.warn(`Answering before an account is off (${response.status})`);
      return (answered = { available: false, reason: "off" });
    }
    const body = (await response.json()) as { available?: unknown };
    return (answered =
      body.available === true
        ? { available: true }
        : { available: false, reason: "off" });
  } catch (error) {
    const reason = controller.signal.aborted ? "timeout" : "network";
    console.warn(
      `Answering before an account couldn't be checked (${reason}); asking again on the next press`,
      error,
    );
    return { available: false, reason };
  } finally {
    clearTimeout(timer);
  }
}

/** For tests: forget the answer and any question still out. */
export function forgetVisitAvailable() {
  answered = undefined;
  asking = undefined;
}
