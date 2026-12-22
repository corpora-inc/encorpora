import { dataUse } from "../../policy/data-use";
import type { AuthSession } from "../auth";
import { requestFetch } from "./request-transport";
import { isStudentDevice } from "./student-device";

/** The terms this browser's sign-up screen showed, kept across account
 * creation (a provider's redirect, an emailed code) and sent once it is
 * signed in: an account has research use by the terms only for the words its
 * own sign-up showed (docs/data-use.md). A version and a time, nothing about
 * anyone. Without it the account is asked instead. */
const KEY = "amp.terms-shown.v1";
const KEEP_MS = 14 * 86_400_000;
type Shown = { version: string; shownAt: number };

function held(): Shown | null {
  try {
    const shown = JSON.parse(
      localStorage.getItem(KEY) ?? "null",
    ) as Shown | null;
    return shown &&
      shown.version === dataUse.version &&
      typeof shown.shownAt === "number" &&
      Date.now() - shown.shownAt <= KEEP_MS
      ? shown
      : null;
  } catch (error) {
    console.warn("The terms this browser showed couldn’t be read", error);
    return null;
  }
}

/** The screen shows the terms line. The first showing stands: it came before
 * the account. */
export function noteTermsShown() {
  if (held()) return;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ version: dataUse.version, shownAt: Date.now() }),
    );
  } catch (error) {
    console.warn("The terms shown couldn’t be kept in this browser", error);
  }
}

let inflight: Promise<boolean> | null = null;
/** Signed in: sends them, once. Never throws; a lost request is tried again
 * at the next load. Returns whether the account now has the basis. */
export function postTermsShown(session: AuthSession): Promise<boolean> {
  return (inflight ??= post(session).finally(() => {
    inflight = null;
  }));
}
async function post(session: AuthSession) {
  if (!session.accountId.startsWith("amp|") || isStudentDevice()) return false;
  const shown = held();
  if (!shown) return false;
  try {
    const response = await requestFetch("/api/v1/research/data-use/terms", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(shown),
    });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    localStorage.removeItem(KEY);
    return ((await response.json()) as { granted: boolean }).granted;
  } catch (error) {
    console.error("The terms shown at sign-up weren’t recorded", error);
    return false;
  }
}
