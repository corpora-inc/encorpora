/** How long Try it free waits to learn whether answering before an account
 * is on, before it takes the visitor to sign-up as it always did. */
const WAIT_MS = 2500;

let asked: Promise<boolean> | undefined;

/**
 * Whether this server takes a visit's answers before an account
 * (`GET /api/v1/visit`): asked once a page, as the pitch paints, so the
 * button already knows when it is pressed. Any failure, or no answer in
 * time, is "no": Try it free opens sign-up, with nothing to show.
 */
export function visitAvailable(): Promise<boolean> {
  return (asked ??= ask());
}

async function ask() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAIT_MS);
  try {
    const response = await fetch("/api/v1/visit", {
      signal: controller.signal,
      credentials: "same-origin",
    });
    if (!response.ok) {
      console.warn(`Answering before an account is off (${response.status})`);
      return false;
    }
    const body = (await response.json()) as { available?: unknown };
    return body.available === true;
  } catch (error) {
    console.warn("Answering before an account couldn't be checked", error);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** For tests: ask again. */
export function forgetVisitAvailable() {
  asked = undefined;
}
