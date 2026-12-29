import { accountChannel, broadcastAccountChange } from "./lib/account-signals";
import { nativeRuntime } from "./native-runtime";
import { endHandOver } from "./lib/hand-over";
import {
  nativeSession,
  nativeSignIn,
  nativeSignOut,
  nativeSessionEvents,
} from "./native-session";
import type { User, UserManager } from "oidc-client-ts";
import { accountClient } from "./account-client";
import { AppError } from "./lib/AppError";
import { fetchAuthConfig, type AuthConfig } from "./auth-config";
import {
  clearStudentDevice,
  handedReturnPath,
  handedStudentDevice,
  studentSession,
} from "./lib/student-device";
// Read where the module loads, so it must also load under Node (print
// export, rendering and tests import screens that sign requests), where
// there is no `import.meta.env`. Each `import.meta.env.VITE_…` stays whole,
// so the build still puts the configured value in its place.
const authority = (import.meta.env && import.meta.env.VITE_AMP_AUTHORITY) as
  string | undefined;
const clientId = (import.meta.env && import.meta.env.VITE_AMP_CLIENT_ID) as
  string | undefined;
/** An external sign-in (OIDC) is built into this deployment. Only then is
 * its client loaded (`oidcManager`): AMP's own accounts never download it,
 * so it stays out of the app's first code. */
const oidcConfigured = !nativeRuntime && !!authority && !!clientId;
let oidc: Promise<UserManager> | null = null;
/** The OIDC client, loaded once, on first use, in OIDC mode only. */
function oidcManager(): Promise<UserManager> {
  oidc ??= import("oidc-client-ts").then(
    ({ UserManager, WebStorageStateStore }) =>
      new UserManager({
        authority: authority!,
        client_id: clientId!,
        redirect_uri: `${location.origin}/`,
        response_type: "code",
        scope: import.meta.env.VITE_AMP_SCOPES ?? "openid profile",
        ...(import.meta.env.VITE_AMP_RESOURCE
          ? { resource: import.meta.env.VITE_AMP_RESOURCE }
          : {}),
        userStore: new WebStorageStateStore({ store: sessionStorage }),
        automaticSilentRenew: true,
      }),
  );
  return oidc;
}
const devSignedOut = "amp.dev.signedOut";

export type { AuthConfig };
export function authConfig(): Promise<AuthConfig> {
  // The native app signs in through its own session layer, not this API.
  if (nativeRuntime) return Promise.resolve({ mode: "native" });
  const fallback: AuthConfig = {
    mode: oidcConfigured ? "oidc" : "development",
  };
  return fetchAuthConfig().catch(() => {
    if (import.meta.env.DEV) return fallback;
    throw new AppError(
      "unavailable",
      "Sign-in options couldn’t load. Please try again.",
      true,
    );
  });
}
/**
 * What the session check goes on when the sign-in configuration didn't load
 * (a blocker, a dropped request, a server hiccup). Whether someone is signed
 * in doesn't depend on which sign-in methods are offered: an external
 * sign-in is built in (`oidcConfigured`), and otherwise AMP's own session
 * endpoint answers for itself (it exists only with AMP's accounts). A school
 * sign-in in hand is checked as though offered; its endpoint says 404 where
 * it isn't. Only the sign-in screens need the methods, and they retry them.
 */
function sessionConfiguration(): AuthConfig {
  return oidcConfigured
    ? { mode: "oidc" }
    : { mode: "accounts", passwords: false, providers: [], clever: true };
}
export interface AuthSession {
  token: string;
  accountId: string;
  /** The name the account signed up or in with, when it has one (a Google
   * or Apple sign-in does; an email sign-up asks for none). Display only. */
  name?: string;
}
function session(user: User): AuthSession {
  return {
    token: user.access_token,
    accountId: `${authority}|${user.profile.sub}`,
  };
}
/** AMP's own accounts: the session token doubles as the API bearer token. */
async function accountSession(): Promise<AuthSession | null> {
  const { data, error } = await accountClient.getSession({
    fetchOptions: { timeout: 10000 },
  });
  if (error) throw new Error(error.message ?? "Sign-in could not be checked");
  return data
    ? {
        token: data.session.token,
        accountId: `amp|${data.user.id}`,
        ...(data.user.name?.trim() ? { name: data.user.name.trim() } : {}),
      }
    : null;
}
export async function accessSession(): Promise<AuthSession | null> {
  if (nativeRuntime) return nativeSession();
  const completion = new URLSearchParams(location.hash.slice(1)).get(
    "clever-session",
  );
  // A student on a device with a parent session stays the student until they
  // sign out or a new, explicitly completed Clever staff login replaces it.
  const student = studentSession();
  if (student && !completion) return student;
  const providerHint = /(?:^|;\s*)amp\.provider=1(?:;|$)/.test(document.cookie);
  // AMP's own accounts are the deployment's when no external sign-in is
  // built in. Ask for the session alongside the configuration, not after it:
  // every first screen waits on both. A school sign-in, completing or hinted,
  // is checked first below, so it keeps its order.
  const speculative =
    !oidcConfigured && !student && !completion && !providerHint
      ? accountSession()
      : undefined;
  // Asked early, used below only for AMP's own accounts; whoever uses it
  // shows its failure.
  speculative?.catch((error: unknown) =>
    console.warn("AMP: the early session check failed", error),
  );
  const configuration = await authConfig().catch((error: unknown) => {
    console.warn(
      "AMP: the session is checked without the sign-in configuration",
      error,
    );
    return sessionConfiguration();
  });
  if (configuration.mode === "accounts") {
    // Only where a school sign-in exists (its readable hint cookie) or one
    // is completing: never a round trip and a 401 on every boot.
    if (configuration.clever && (completion || providerHint)) {
      const provider = await fetch("/api/v1/provider/session", {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (provider.ok) {
        const signedIn = (await provider.json()) as AuthSession;
        if (completion) {
          history.replaceState({}, "", location.pathname + location.search);
          if (signedIn.token !== completion) return student ?? null;
          clearStudentDevice();
          return signedIn;
        }
        return student ?? signedIn;
      }
      if (completion) {
        history.replaceState({}, "", location.pathname + location.search);
        return student ?? null;
      }
      if (provider.status === 401) {
        const failure = (await provider.json()) as { error?: string };
        // An expired school login must not reveal another adult's old cookie.
        if (failure.error === "provider_session_expired") return null;
      } else if (provider.status !== 404) {
        throw new Error("School sign-in could not be checked");
      }
    }
    if (student) return student;
    return speculative ?? accountSession();
  }
  if (import.meta.env.DEV && !oidcConfigured) {
    // Development only: `?signed-out` simulates a visitor without an account
    // for this tab, so the "Try free" path can be exercised locally.
    if (new URLSearchParams(location.search).has("signed-out")) {
      sessionStorage.setItem(devSignedOut, "1");
      history.replaceState({}, "", location.pathname);
    }
    if (sessionStorage.getItem(devSignedOut)) return null;
    return {
      token: "amp-local-development",
      accountId: "development-household",
    };
  }
  if (!oidcConfigured) return null;
  const manager = await oidcManager();
  if (new URLSearchParams(location.search).has("code")) {
    await manager.signinRedirectCallback();
    history.replaceState({}, "", location.pathname);
  }
  const user = await manager.getUser();
  return user && !user.expired ? session(user) : null;
}
/** Starts sign-in; `create` opens the new-account form. */
export async function signIn(intent?: "create") {
  if (nativeRuntime) return nativeSignIn();
  if ((await authConfig()).mode === "accounts") {
    location.assign(intent === "create" ? "/sign-up" : "/sign-in");
    return;
  }
  if (import.meta.env.DEV && !oidcConfigured) {
    sessionStorage.removeItem(devSignedOut);
    location.reload();
    return;
  }
  if (!oidcConfigured)
    throw new Error(
      "Account sign-in has not been configured for this deployment.",
    );
  await (await oidcManager()).signinRedirect();
}
/** Signs out, then opens `to` (accounts mode; the other modes go where
 * their provider sends them). */
export async function signOut(to = "/") {
  // A child's sign-in still on its way never arrives after this, and one
  // stored but not yet on screen is let go: this is the adult's sign-out.
  const opening = endHandOver();
  if (nativeRuntime) return nativeSignOut();
  // Nor does the practice it was opening: back to the screen still on view,
  // so a sign-out that fails leaves the adult there, never at the child's.
  if (opening && !studentSession()) window.history.back();
  if (studentSession()) {
    // A child on their parent's device hands it back to the parent.
    const handed = handedStudentDevice();
    const back = handedReturnPath();
    clearStudentDevice();
    notifyDeviceSessionChanged(undefined, { handoff: handed });
    location.assign(handed ? back : "/join");
    return;
  }
  const configuration = await authConfig();
  if (configuration.mode === "accounts") {
    if (configuration.clever) {
      // Recovery must be available while the replacement /me is pending.
      const provider = await fetch("/api/v1/provider/sign-out", {
        method: "POST",
        credentials: "same-origin",
        signal: AbortSignal.timeout(10000),
      });
      if (!provider.ok && provider.status !== 404)
        throw new Error("School sign out did not finish");
    }
    const result = await accountClient.signOut();
    if (result.error)
      throw new Error(result.error.message ?? "Sign out did not finish");
    notifyAccountSessionChanged();
    location.assign(to);
    return;
  }
  if (oidcConfigured) await (await oidcManager()).signoutRedirect();
}

/** How the device's session changed. A family handoff is a parent handing
 * this device to their child ("Practice with Aug") or taking it back: the
 * same family on the same device, each account's data still its own, so
 * nothing on screen need be thrown away (app/providers.tsx). */
export type SessionChange = { handoff?: boolean };
const accountSessionListeners = new Set<
  (session: AuthSession | null, change: SessionChange) => void
>();

/** Publish a checked session in this tab before navigation. Cross-tab messages
 * carry no credentials; other tabs check their own session. */
export function notifyAccountSessionChanged(checked?: AuthSession | null) {
  notifyDeviceSessionChanged(checked);
  broadcastAccountChange();
}

/** A shared-device handoff changes only this tab, not the parent's account
 * cookies or any other tab. Publish it once, without echoing a broadcast. */
export function notifyDeviceSessionChanged(
  checked?: AuthSession | null,
  change: SessionChange = {},
) {
  if (checked === undefined)
    window.dispatchEvent(
      new CustomEvent("amp-account-session-changed", { detail: change }),
    );
  else
    for (const listener of accountSessionListeners) listener(checked, change);
}

export function onSessionChanged(
  update: (session: AuthSession | null, change?: SessionChange) => void,
  error?: (message: string) => void,
) {
  if (nativeRuntime) return nativeSessionEvents(update, error);
  let generation = 0;
  const checked = (session: AuthSession | null, change: SessionChange) => {
    generation++;
    update(session, change);
  };
  accountSessionListeners.add(checked);
  if (!oidcConfigured) {
    const changed = (event: Event) => {
      const current = ++generation;
      // This tab's own handoff says so; another tab's change never is one.
      const change =
        event instanceof CustomEvent ? (event.detail as SessionChange) : {};
      void accessSession()
        .then((session) => {
          if (current === generation) update(session, change);
        })
        .catch((failure) => {
          console.error("AMP: the session wasn’t read after a change", failure);
          if (current === generation) error?.(String(failure));
        });
    };
    const channel = accountChannel();
    if (channel) channel.onmessage = changed;
    window.addEventListener("amp-account-session-changed", changed);
    return () => {
      generation++;
      accountSessionListeners.delete(checked);
      window.removeEventListener("amp-account-session-changed", changed);
      try {
        channel?.close();
      } catch (failure) {
        console.warn(
          "AMP: the cross-tab sign-in channel didn’t close",
          failure,
        );
      }
    };
  }
  // OIDC: its client's events, once it has loaded.
  const loaded = (user: User) => update(session(user));
  const unloaded = () => update(null);
  let active = true;
  let detach = () => {};
  oidcManager()
    .then((manager) => {
      if (!active) return;
      manager.events.addUserLoaded(loaded);
      manager.events.addUserUnloaded(unloaded);
      manager.events.addAccessTokenExpired(unloaded);
      detach = () => {
        manager.events.removeUserLoaded(loaded);
        manager.events.removeUserUnloaded(unloaded);
        manager.events.removeAccessTokenExpired(unloaded);
      };
    })
    .catch((failure) => {
      console.error("The sign-in client didn't load", failure);
      error?.(String(failure));
    });
  return () => {
    active = false;
    accountSessionListeners.delete(checked);
    detach();
  };
}
