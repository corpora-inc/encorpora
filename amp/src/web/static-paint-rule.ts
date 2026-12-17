import { deviceHere } from "../library/device";
import { PAGE_STATE_SLOTS } from "./lib/page-state-keys";

/*
 * Whether a public page's static copy is this visitor's first paint
 * (docs/seo.md, "First paint"). The school, research and comparison pages
 * carry their screens, prerendered as a signed-out reader with nothing kept
 * in this browser first sees them. That copy paints at once, and the app's
 * screen replaces it in one frame once it is up (app/static-paint.ts). It
 * may paint only where the app's first screen is that same screen, so it is
 * decided before the first paint (web/static-paint-gate.ts), from what the
 * browser holds and the address alone:
 *
 * - signed in on this browser (the session hint, or a school sign-in's
 *   cookie), or a student's device: off;
 * - anything kept here that a page shows (a visit, a draft, an application,
 *   a payment's return): off;
 * - an address the app acts on as it starts (the root's query, a fragment
 *   that carries a value): off;
 * - storage that can't be read: off.
 *
 * Off, the page paints as every other address does: the app's screen when
 * the app is up. The gate's budget is under a kilobyte, so this is small.
 */

/** On `<html>`: `on` while the static copy is the page. */
export const STATIC_PAINT_ATTRIBUTE = "data-static-paint";
/** On the copy's link or button tapped before the app was up: the app makes
 * that tap on its own screen (app/static-paint.ts). */
export const STATIC_CLICK_ATTRIBUTE = "data-static-click";

/** The root route's query (app/third-party-returns.ts): what the app reads
 * on arrival. tests keep the two lists equal. */
export const ROOT_QUERY_KEYS = [
  "return",
  "next",
  "entry",
  "program",
  "token",
  "error",
  "purchase",
  "billing",
  "sign-in",
  "signed-in",
  "method",
  "reset-password",
] as const;

/** The decision against an address, this browser's storage and its cookies.
 * Throws where storage can't be read. */
export function staticPaintFor(
  search: string,
  hash: string,
  cookie: string,
): "on" | "off" {
  const query = new URLSearchParams(search);
  return deviceHere() !== "reader" ||
    // A school sign-in's hint (identity/provider-principals.ts), as
    // auth.ts reads it.
    /(?:^|;\s*)amp\.provider=1(?:;|$)/.test(cookie) ||
    PAGE_STATE_SLOTS.some(
      (key) =>
        localStorage.getItem(key) !== null ||
        sessionStorage.getItem(key) !== null,
    ) ||
    ROOT_QUERY_KEYS.some((key) => query.has(key)) ||
    hash.includes("=")
    ? "off"
    : "on";
}

/** The gate's whole decision: a storage failure paints nothing early, and
 * logs. */
export function staticPaintHere(): "on" | "off" {
  try {
    return staticPaintFor(location.search, location.hash, document.cookie);
  } catch (error) {
    console.warn("AMP: storage", error);
    return "off";
  }
}
