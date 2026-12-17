/**
 * Browsers our scripts drive, kept out of AMP's customer measurement
 * (docs/engagement-measurement.md#separate-tests-from-customer-activity).
 *
 * Stock Playwright sets `navigator.webdriver` in Chromium and in WebKit, and
 * the collectors count such a browser `automated`. A check that sets it
 * false, to load a page as a visitor's browser does (the Google tag loads
 * only then), needs both of these:
 *
 * - `markDriven(context)`: the first-party marker
 *   (`amp.analytics.traffic` = `automated`), set before any page runs, so
 *   every event the collectors send says `automated`.
 * - `sealedFromProduction()`: context options whose proxy refuses every
 *   connection. `route()` does not see a keepalive request a page sends as
 *   it unloads (WebKit as its context closes; Chromium as its page navigates
 *   or closes): that request goes to the real host. A check that served
 *   production's address through `route()` sent its unsent event queue to
 *   production that way, as "external" phone visitors that pressed Try it
 *   free (verify-hostile-entry-ui.ts, 2026-11-17 to 2026-12-07). Through
 *   this proxy such a request fails instead. Loopback stays direct, so the
 *   check's own local server still answers `route.fetch`.
 */
import type { BrowserContext, BrowserContextOptions } from "playwright";
import { TRAFFIC_KEY } from "../../src/analytics/browser-identity";

/** Tell AMP's first-party collectors this browser is ours. */
export async function markDriven(context: BrowserContext): Promise<void> {
  await context.addInitScript((key: string) => {
    try {
      localStorage.setItem(key, "automated");
    } catch {
      // A document without storage (about:blank, a sandbox) sends nothing.
    }
  }, TRAFFIC_KEY);
}

/** Context options that keep every request `route()` misses off the
 * network. `direct`: hosts a check really needs (a script it loads
 * unchanged), beside loopback. */
export function sealedFromProduction(
  ...direct: string[]
): Pick<BrowserContextOptions, "proxy"> {
  return {
    proxy: {
      // Port 9 (discard): nothing listens, so every connection is refused.
      server: "http://127.0.0.1:9",
      bypass: ["127.0.0.1", "localhost", "[::1]", ...direct].join(","),
    },
  };
}
