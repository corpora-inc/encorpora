import { currentBrowserKind } from "../analytics/browser-kind";
import { deviceClass, referrerCategory } from "../analytics/entry-context";
import { browserIdentity } from "../analytics/browser-identity";
import {
  CAMPAIGN_MEDIA,
  CAMPAIGN_NAMES,
  CAMPAIGN_SOURCES,
} from "../analytics/campaign-names";
import type {
  LibraryEvent,
  LibraryEventProps,
} from "../analytics/library-events";
import { cleanArrival } from "../web/lib/clean-arrival";
import { studentDevice } from "./device";
import type { FilmReport } from "./watched";

/*
 * The library's first-party events (design §4.6), sent to the app's own
 * collector (`POST /api/v1/events`) under the browser's first-party id
 * (analytics/browser-identity.ts). Props are public catalog ids and fixed
 * words only: nothing a visitor types, no address, and from the query only
 * an ad's campaign labels in AMP's fixed vocabulary. Nothing is
 * sent under Global Privacy Control, from a student's device or in a tab
 * that came from the children's games, as the app does (web/lib/analytics.ts `analyticsAllowed`). No third party is loaded.
 */

type Queued = {
  event: LibraryEvent;
  props: unknown;
  at: number;
  id: string;
  sessionId: string;
};

const ENDPOINT = "/api/v1/events";
const FLUSH_MS = 2000;
const MAX_BATCH = 25;
const session = crypto.randomUUID();
let queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export function measurementAllowed(): boolean {
  return (
    !(navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl && !studentDevice() && !cleanArrival()
  );
}

// The app's identity: its id and internal flag only. Its entry context
// (validated with zod, which this script doesn't carry: the build stands a
// stub in for it) is never asked for here.
let identity: ReturnType<typeof browserIdentity> | undefined;

/** An ad's campaign labels on this page's address: each only when it is in
 * AMP's fixed vocabulary (analytics/campaign-names.ts), so an unknown label
 * is dropped and nothing a visitor typed is sent. Read once, as the page
 * starts, before the address is cleaned. */
let labels:
  | { utmCampaign?: string; utmSource?: string; utmMedium?: string }
  | undefined;
function campaignLabels() {
  if (labels) return labels;
  const query = new URLSearchParams(location.search);
  const known = (key: string, list: readonly string[]) => {
    const value = query.get(key);
    return value && list.includes(value) ? value : undefined;
  };
  const campaign = known("utm_campaign", CAMPAIGN_NAMES);
  const source = known("utm_source", CAMPAIGN_SOURCES);
  const medium = known("utm_medium", CAMPAIGN_MEDIA);
  labels = {
    ...(campaign ? { utmCampaign: campaign } : {}),
    ...(source ? { utmSource: source } : {}),
    ...(medium ? { utmMedium: medium } : {}),
  };
  return labels;
}

/** What an ad puts on a library page's address, which the page then takes
 * off (`cleanArrivalAddress`): its campaign labels (`utm_*`), read above,
 * and the platforms' click identifiers, which a library page never reads,
 * keeps or sends. */
const CLICK_KEYS = ["gclid", "gbraid", "wbraid", "fbclid", "oppref"];

/** Reads the campaign labels, then removes them and any click identifier
 * from the address in place: no reload and no new history entry, so a link
 * copied from the page is the page's own address. */
export function cleanArrivalAddress() {
  campaignLabels();
  const url = new URL(location.href);
  const keys = [...new Set(url.searchParams.keys())].filter(
    (key) => key.startsWith("utm_") || CLICK_KEYS.includes(key),
  );
  if (!keys.length) return;
  for (const key of keys) url.searchParams.delete(key);
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
}

/** Where this browser came from: categories, and an ad's known campaign
 * labels. Sent as it is, not kept here: the collector keeps a visitor's
 * first context (analytics/repository.ts), so a later ad's or the app's own
 * never replaces a search arrival. */
function context() {
  return {
    ...campaignLabels(),
    referrer: referrerCategory(document.referrer, location.hostname),
    device: deviceClass(
      innerWidth,
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches,
    ),
  };
}

function flush(leaving = false) {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const events = queue.splice(0, MAX_BATCH);
  try {
    identity ??= browserIdentity();
    const body = JSON.stringify({
      visitorId: identity.visitor(),
      context: context(),
      traffic: identity.traffic(navigator.webdriver === true),
      events,
    });
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: leaving,
      credentials: "same-origin",
    })
      .then((response) => {
        if (!response.ok)
          console.warn(`AMP library: events not taken (${response.status})`);
      })
      .catch((error: unknown) =>
        console.warn("AMP library: events not sent", error),
      );
  } catch (error) {
    console.warn("AMP library: events dropped", error);
  }
  if (queue.length) flush(leaving);
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  addEventListener("pagehide", () => flush(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush(true);
  });
}

/** Record one event; sent within a moment, or as the page is left. */
export function record<E extends LibraryEvent>(
  event: E,
  ...[props]: LibraryEventProps<E> extends Record<string, never>
    ? [props?: LibraryEventProps<E>]
    : [props: LibraryEventProps<E>]
): void {
  if (!measurementAllowed()) return;
  queue.push({
    event,
    props: props ?? {},
    at: Date.now(),
    id: crypto.randomUUID(),
    sessionId: session,
  });
  listen();
  if (queue.length >= MAX_BATCH) flush();
  else timer ??= setTimeout(flush, FLUSH_MS);
}

/** Send what is queued now (before the page is left by a link). */
export const flushNow = () => flush(true);

/** A film's row (library/watched.ts), from the page or screen it played on.
 * What was watched is reported as the page is hidden or left, after the
 * queue's own last send, so it goes at once. */
export function recordFilm(
  film: string,
  place: LibraryEventProps<"library_video">["place"],
  what: FilmReport,
) {
  record("library_video", { film, place, ...what });
  if (what.step === "watched") flushNow();
}

/** `landing_view`, once per tab session, as the app counts it
 * (web/lib/analytics.ts `trackOnce("landing", …)`). */
export function recordLanding() {
  const slot = "amp.analytics.once.landing";
  try {
    if (sessionStorage.getItem(slot)) return;
    sessionStorage.setItem(slot, "1");
  } catch (error) {
    console.warn("AMP library: a landing may count twice", error);
  }
  record("landing_view", { ...context(), browser: currentBrowserKind() });
}
