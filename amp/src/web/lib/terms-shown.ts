import { dataUse } from "../../policy/data-use";
import type { AuthSession } from "../auth";
import { requestFetch } from "./request-transport";
import { isStudentDevice } from "./student-device";

/** The terms this tab's sign-up screen showed, kept across account creation
 * (a provider's redirect in the same tab, a code typed here) and sent once it
 * is signed in: an account has research use by the terms only for the words
 * its own sign-up showed (docs/data-use.md). Session storage, so another
 * tab's screen never speaks for this one. Without it the account is asked. */
const KEY = "amp.terms-shown.v1";

/** The screen shows the terms line. */
export function noteTermsShown() {
  try {
    sessionStorage.setItem(KEY, dataUse.version);
  } catch (error) {
    console.warn("The terms shown couldn’t be kept in this tab", error);
  }
}
function shown() {
  try {
    return sessionStorage.getItem(KEY);
  } catch (error) {
    console.warn("The terms this tab showed couldn’t be read", error);
    return null;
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
  const version = shown();
  if (!version) return false;
  try {
    const response = await requestFetch("/api/v1/research/data-use/terms", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ version }),
    });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    sessionStorage.removeItem(KEY);
    return ((await response.json()) as { granted: boolean }).granted;
  } catch (error) {
    console.error("The terms shown at sign-up weren’t recorded", error);
    return false;
  }
}
