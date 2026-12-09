/*
 * An ad's click on an open library page (`/pathways/<skill>`,
 * `/films/<slug>`), recorded as AMP's other landing pages record one
 * (web/lib/openai-acquisition.ts): the click identifiers leave the address
 * at once; Global Privacy Control sends only the opt-out, which clears the
 * browser's reference; otherwise Google's and Meta's identifiers, the page
 * and any funded campaign's labels go to AMP's own server, which checks the
 * page against the library (advertising/ad-click-sources.ts) and keeps the
 * reference in its secure, host-only cookie. A student's device, like an
 * automated browser, sends nothing (library/collect.ts).
 *
 * Its own small script, without zod: the library's script loads it only
 * when the address carries a click (library/ad-click.ts); its budget is in
 * scripts/check-bundle-budget.ts.
 */
import { CLICK_ID } from "../advertising/click-id-shape";
import {
  CAMPAIGN_CREATIVES,
  CAMPAIGN_MEDIA,
  CAMPAIGN_SOURCES,
  FUNDED_CAMPAIGN_NAMES,
} from "../analytics/campaign-names";
import { AD_CLICK_KEYS } from "../library/ad-click";
import { studentDevice } from "../library/device";
import { LIBRARY_PAGE } from "../library/paths";

const ENDPOINT = "/api/v1/advertising/acquisition";

type Click =
  | { provider: "google"; identifiers: Record<string, string> }
  | { provider: "meta"; identifiers: { fbclid: string } };

function send(body: object) {
  void fetch(ENDPOINT, {
    method: "POST",
    credentials: "same-origin",
    keepalive: true,
    signal: AbortSignal.timeout(1500),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then((response) => {
      if (!response.ok)
        console.warn(`AMP library: the ad click wasn’t taken (${response.status})`);
    })
    .catch((error: unknown) =>
      console.warn("AMP library: the ad click wasn’t recorded", error),
    );
}

/** A funded campaign's labels, as the app keeps them with a click
 * (lib/funded-entry.ts `fundedAttribution`): all three, or none; a creative
 * only when it is a known one. A campaign with no program is not funded
 * attribution: the page's events record it (library/collect.ts). */
function fundedLabels(query: URLSearchParams) {
  const one = <T extends string>(key: string, known: readonly T[]) => {
    const value = query.getAll(key).at(-1);
    return known.includes(value as T) ? (value as T) : undefined;
  };
  const campaign = one("utm_campaign", FUNDED_CAMPAIGN_NAMES);
  const source = one("utm_source", CAMPAIGN_SOURCES);
  const medium = one("utm_medium", CAMPAIGN_MEDIA);
  const creative = one("utm_content", CAMPAIGN_CREATIVES);
  return campaign && source && medium
    ? { campaign, source, medium, ...(creative ? { creative } : {}) }
    : undefined;
}

function capture() {
  // AMP's own address only (advertising/landing-paths.ts APP_ORIGIN, not
  // imported: it would bring the app's page titles), never a preview's.
  const path = location.pathname.replace(/\/$/, "");
  if (location.origin !== "https://amp.corpora.inc" || !LIBRARY_PAGE.test(path))
    return;
  const url = new URL(location.href);
  const query = new URLSearchParams(url.search);
  if (!AD_CLICK_KEYS.some((key) => query.has(key))) return;
  // The identifiers leave the address before anything else: a copied or
  // shared link never carries them.
  for (const key of AD_CLICK_KEYS) url.searchParams.delete(key);
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  if (
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl
  ) {
    send({ optOut: true });
    return;
  }
  if (navigator.webdriver || studentDevice()) return;
  const clicks: Click[] = [];
  // An OpenAI reference is kept from AMP's home and sign-up only, so none is
  // sent from here.
  const google = ["gclid", "gbraid", "wbraid"].filter((key) => query.has(key));
  if (
    google.length &&
    google.every(
      (key) =>
        query.getAll(key).length === 1 && CLICK_ID.test(query.get(key)!),
    )
  )
    clicks.push({
      provider: "google",
      identifiers: Object.fromEntries(google.map((key) => [key, query.get(key)!])),
    });
  const fbclid = query.getAll("fbclid");
  if (fbclid.length === 1 && CLICK_ID.test(fbclid[0]!))
    clicks.push({ provider: "meta", identifiers: { fbclid: fbclid[0]! } });
  if (!clicks.length) return;
  const labels = fundedLabels(query);
  send({
    sourcePath: location.pathname,
    clicks,
    ...(labels ? { labels } : {}),
  });
}

try {
  capture();
} catch (error) {
  // A click not recorded never stops the page.
  console.warn("AMP library: the ad click wasn’t read", error);
}
