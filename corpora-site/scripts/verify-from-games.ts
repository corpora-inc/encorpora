import assert from "node:assert/strict";
import type { Browser } from "playwright";

/** A production build opened as https://corpora.inc, where Google Analytics
 * and the shared cookies work, with every other site stubbed. An ordinary
 * visit is measured, so the check would see it; a tab opened from the games
 * (`#from-games`, src/from-games.ts) is not. */
export async function verifyFromGames(browser: Browser, productionUrl: string) {
  const site = "https://corpora.inc";
  const visit = async (first: string, then: readonly string[], retired?: string) => {
    const context = await browser.newContext();
    // Google Analytics is never loaded for a driven browser. Text, not a
    // function: tsx would add a helper the page doesn't have.
    await context.addInitScript(
      'Object.defineProperty(navigator, "webdriver", { get: () => false })',
    );
    const elsewhere: string[] = [];
    await context.route(/^https?:/, async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== site) {
        // Following a link to another site asks it for a page. That is not this site measuring.
        if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>AMP</title>" });
        elsewhere.push(url.host + url.pathname);
        return route.fulfill({ status: 204, headers: { "access-control-allow-origin": site } });
      }
      return route.fulfill({ response: await route.fetch({ url: productionUrl + url.pathname }) });
    });
    const page = await context.newPage();
    await page.goto(site + first);
    for (const link of then) {
      // Past the first batch of page time (2 s), then a click, which is counted.
      await page.waitForTimeout(2500);
      await page.locator(`a[href="${link}"]`).last().click();
      await page.waitForURL(site + link);
    }
    await page.waitForTimeout(2500);
    // An address this site retired, typed into the same tab.
    if (retired) {
      await page.goto(site + retired);
      await page.waitForURL((address) => address.origin !== site);
    }
    const landed = retired ? { landed: page.url() } : {};
    const cookies = (await context.cookies()).map(({ name }) => name).sort();
    const kept = await page.evaluate(() => Object.keys(localStorage).sort());
    await context.close();
    return { elsewhere, cookies, kept, ...landed };
  };
  const ordinary = await visit("/esa/arkansas-efa/", []);
  for (const request of ["www.googletagmanager.com/gtag/js", "app.example.invalid/api/v1/site-events", "app.example.invalid/api/v1/campaign-events"])
    assert.ok(ordinary.elsewhere.includes(request), `An ordinary visit sends ${request}`);
  assert.deepEqual(ordinary.cookies, ["amp_analytics_entry", "amp_analytics_visitor"]);
  const none = { elsewhere: [], cookies: [], kept: [] };
  for (const [first, then] of [
    ["/esa/#from-games", ["/legal/privacy/", "/amp/"]],
    ["/esa/arkansas-efa/?gclid=Ad_1#from-games", ["/esa/"]],
    ["/plans/#from-games", ["/legal/terms/"]],
    ["/legal/privacy/#from-games", ["/esa/"]],
  ] as const)
    assert.deepEqual(await visit(first, then), none, `${first} then ${then.join(", ")}`);
  // A retired address sends its reader to AMP's site. From a marked tab the
  // mark goes too, in place of any section, so AMP does not measure either.
  assert.equal((await visit("/esa/", [], "/compare/amp-vs-ixl/?utm_source=x#top")).landed, "https://amp.corpora.inc/versus/ixl?utm_source=x#top");
  assert.deepEqual(await visit("/esa/#from-games", ["/legal/privacy/"], "/compare/amp-vs-ixl/?utm_source=x#top"), { ...none, landed: "https://amp.corpora.inc/versus/ixl?utm_source=x#from-games" });
  assert.deepEqual(await visit("/lessons/#from-games", []), none);
  console.log("A tab opened from the games: no analytics, identifier, cookie or request to another site.");
}
