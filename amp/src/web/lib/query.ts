import { queryOptions } from "@tanstack/react-query";
import { meSchema } from "../../account/contracts";
import type { AuthSession } from "../auth";
import {
  beginRenewal,
  changeSession,
  confirmSession,
} from "./session-generation";
import { accessSession, authConfig } from "../auth";
import { request } from "./api";
import { qk } from "./keys";
import { setAnalyticsSession } from "./analytics";
import { noteSignedIn } from "./session-hint";
import { PATIENT, sessionUnread } from "./session-read";
import { settleTab } from "./student-device";
import { setHomeAccount } from "./home-place";
import { MOUNT_REFETCH_AFTER_MS, queryClient } from "./query-client";
export { MOUNT_REFETCH_AFTER_MS, queryClient };
/** The sign-in screens wait on the sign-in configuration. On a phone's weak
 * network, or an in-app browser resuming, the first request is often lost;
 * one more ask a second later keeps the visitor on their screen instead of
 * an error (production, 2026-11-15). */
const BOOT_RETRY = { retry: 1, retryDelay: 1000 } as const;
export const sessionOptions = queryOptions({
  // Every first screen waits on it (lib/session-read.ts).
  ...PATIENT,
  queryKey: qk.session(),
  queryFn: async ({ signal }) => {
    const session = await accessSession().catch((error: unknown) => {
      throw sessionUnread(error);
    });
    signal.throwIfAborted();
    // A completed (never a cancelled) check says which session is this
    // tab's: its token is current.
    changeSession(undefined, session?.token);
    // And whose tab this is: an adult's never becomes the child this
    // browser remembers from another tab (lib/student-device.ts).
    settleTab(session);
    setAnalyticsSession(session);
    noteSignedIn(!!session);
    setHomeAccount(session?.accountId ?? null);
    // The terms this browser's sign-up screen showed; never waited on.
    if (session) void sendTermsShown(session);
    return session;
  },
  staleTime: Infinity,
});
/** How this deployment signs parents in (password, configured providers).
 * Loaded before the sign-in screen renders, so its controls never shift. */
export const authConfigOptions = queryOptions({
  ...BOOT_RETRY,
  queryKey: qk.authConfig(),
  queryFn: () => authConfig(),
  staleTime: Infinity,
});
export const meKey = (identity: string | null) => qk.account(identity, "me");
/** The adult's own record (`features/me`), under the account's key. */
export const ownPracticeKey = (identity: string) =>
  qk.account(identity, "own-practice");
export const meOptions = (session: AuthSession) =>
  queryOptions({
    ...PATIENT,
    // Only where nothing of this account is on screen yet. A renewed
    // session's first failure is said at once: until its own account
    // answers, nothing from before it may stay (features/spaces/useSpace.ts).
    retry: (failures, error) =>
      queryClient.getQueryData(meKey(session.accountId)) === undefined &&
      PATIENT.retry(failures, error),
    queryKey: meKey(session.accountId),
    queryFn: async ({ signal }) => {
      const me = await request("/me", meSchema, {
        token: session.token,
        signal,
      });
      // This session's own account answered (lib/session-generation.ts).
      confirmSession(session.token);
      return me;
    },
    // Navigation owns account freshness. Consumers share its snapshot even
    // when a chunk loads late or an observer becomes enabled afterwards.
    // Mutations, session changes and window focus still refresh it.
    staleTime: Infinity,
    refetchOnMount: (query) => query.state.isInvalidated,
    refetchOnWindowFocus: "always",
  });
/**
 * The session on screen changed (docs/architecture/spaces.md, "Session
 * identity"). The one it replaced is retired: nothing it asked is sent,
 * handled or cached from now on (`lib/session-generation.ts`). For the same
 * account with a new token (a renewal), what is on screen stays (its
 * answers are the same account's, and a half-written form is kept): its
 * in-flight requests are cancelled back to what they had, and everything is
 * asked again with the new session. Another account is reset by the caller.
 * Returns whether this was a same-account renewal.
 */
export function retireSession(
  previous: AuthSession | null | undefined,
  next: AuthSession | null,
  client = queryClient,
) {
  changeSession(previous?.token, next?.token);
  if (
    !previous ||
    !next ||
    previous.accountId !== next.accountId ||
    previous.token === next.token
  )
    return false;
  beginRenewal(next.token);
  void client.cancelQueries({ queryKey: qk.account(previous.accountId) });
  return true;
}
export function invalidateAccount(identity: string) {
  return queryClient.invalidateQueries({ queryKey: qk.account(identity) });
}

/** Sends the terms this tab's sign-up screen showed (lib/terms-shown.ts,
 * loaded only when there are some); a new basis shows at once wherever `/me`
 * does. */
export async function sendTermsShown(session: AuthSession) {
  try {
    if (!sessionStorage.getItem("amp.terms-shown.v1")) return;
    const { postTermsShown } = await import("./terms-shown");
    if (await postTermsShown(session))
      await invalidateAccount(session.accountId);
  } catch (error) {
    console.error("The terms shown at sign-up weren’t sent", error);
  }
}

export async function refreshMe(session: AuthSession) {
  await queryClient.cancelQueries({ queryKey: meKey(session.accountId) });
  return queryClient.fetchQuery({ ...meOptions(session), staleTime: 0 });
}
