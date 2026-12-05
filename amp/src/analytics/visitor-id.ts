/**
 * The browser's first-party analytics id and its internal-traffic flag,
 * shared with corpora.inc by a cookie on the parent domain. No zod and no
 * other imports: the open library's small script reads them too
 * (src/library/collect.ts). The entry context, which is validated, stays in
 * browser-identity.ts.
 */
/** A first-party analytics identifier, never an authentication credential. */
export const VISITOR_KEY = "amp.visitor";
export const FIRST_VISIT_KEY = "amp.visitor.first";
export const TRAFFIC_KEY = "amp.analytics.traffic";
const VISITOR_COOKIE = "amp_analytics_visitor";
const TRAFFIC_COOKIE = "amp_analytics_traffic";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_AGE = 90 * 86400;
export type IdentityEnvironment = {
  hostname: string;
  protocol: string;
  storage: Pick<Storage, "getItem" | "setItem">;
  readCookie: () => string;
  writeCookie: (value: string) => void;
  randomUUID: () => string;
  now: () => number;
};
export function sharedDomain(e: IdentityEnvironment) {
  return (
    e.protocol === "https:" &&
    (e.hostname === "corpora.inc" || e.hostname.endsWith(".corpora.inc"))
  );
}
export function readCookie(e: IdentityEnvironment, name: string) {
  try {
    const matches = e
      .readCookie()
      .split(";")
      .map((v) => v.trim())
      .filter((v) => v.startsWith(name + "="));
    return matches.length === 1 ? matches[0].slice(name.length + 1) : undefined;
  } catch {
    return undefined;
  }
}
export function writeCookie(
  e: IdentityEnvironment,
  name: string,
  value: string,
) {
  if (!sharedDomain(e)) return;
  try {
    e.writeCookie(
      `${name}=${value}; Domain=corpora.inc; Path=/; Max-Age=${MAX_AGE}; Secure; SameSite=Lax`,
    );
  } catch {
    /* Browser storage refusal must not break learning or checkout. */
  }
}
/** The browser's id: the shared cookie's, else this origin's, else the one
 * this document already made (`memory`), else a new one. Kept in all three
 * places it can be. */
export function visitorIdIn(e: IdentityEnvironment, memory?: string): string {
  let local: string | null = null;
  try {
    local = e.storage.getItem(VISITOR_KEY);
  } catch {
    /* Session-only fallback. */
  }
  const cookie = sharedDomain(e) ? readCookie(e, VISITOR_COOKIE) : undefined;
  const id =
    (cookie && UUID.test(cookie) ? cookie : undefined) ??
    (local && UUID.test(local) ? local : undefined) ??
    memory ??
    e.randomUUID();
  try {
    e.storage.setItem(VISITOR_KEY, id);
    if (local !== id) e.storage.setItem(FIRST_VISIT_KEY, String(e.now()));
  } catch {
    /* Retain the memory identity while this document is open. */
  }
  writeCookie(e, VISITOR_COOKIE, id);
  return id;
}
/** Our own browsers, flagged on this origin or corpora.inc. */
export function internalTraffic(e: IdentityEnvironment): boolean {
  let local = false;
  try {
    local = e.storage.getItem(TRAFFIC_KEY) === "internal";
  } catch {
    /* Cookie may still be available. */
  }
  const shared = sharedDomain(e) && readCookie(e, TRAFFIC_COOKIE) === "internal";
  if (local || shared) {
    writeCookie(e, TRAFFIC_COOKIE, "internal");
    return true;
  }
  return false;
}
/** This browser, as the identity reads it. */
export function browserEnvironment(): IdentityEnvironment {
  // Read localStorage inside the methods: access to the property itself can throw.
  return {
    hostname: location.hostname,
    protocol: location.protocol,
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    readCookie: () => document.cookie,
    writeCookie: (value) => {
      document.cookie = value;
    },
    randomUUID: () => crypto.randomUUID(),
    now: () => Date.now(),
  };
}
