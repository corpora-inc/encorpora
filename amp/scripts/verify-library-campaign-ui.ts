/**
 * An ad's arrival on an open library page, in Chromium, against the real
 * event and acquisition routes and a disposable database:
 *
 * - a watch page reached from a search ad (`gclid` and its siblings,
 *   `utm_campaign=lessons-search`) records the campaign with the visitor's
 *   arrival, so the monetization scorecard counts the browser under
 *   `ad:lessons-search`; it sends nothing to the acquisition endpoint, sets
 *   no ad cookie, and no request carries a click identifier;
 * - the page then leaves its own address in place: no reload and no new
 *   history entry;
 * - an unknown label is dropped; Global Privacy Control and a student's
 *   device send nothing, and their address is still cleaned.
 *
 * The pages are the library's own documents (library/watch-page.tsx,
 * skill-page.tsx) with its scripts as the build makes them
 * (scripts/lib/library-script.ts); every request is answered here, and
 * nothing leaves the machine.
 *
 *     AMP_TEST_DATABASE_URL=… npx tsx scripts/verify-library-campaign-ui.ts
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import { chromium as rawChromium, type BrowserContext } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { fixture } from "../tests/helpers/advertising.js";
import {
  ACQUISITION_COOKIE,
  registerAcquisitionRoutes,
} from "../src/advertising/acquisition.js";
import { registerAnalyticsRoutes } from "../src/analytics/routes.js";
import { libraryScript } from "./lib/library-script.js";
import { pageAt, type FilmPage, type SkillPage } from "../src/library/catalog.js";
import type { LibraryAssets } from "../src/library/shell.js";
import { renderWatchPage } from "../src/library/watch-page.js";
import { renderSkillPage } from "../src/library/skill-page.js";
import { assertTestDatabaseTarget } from "./test-database-preflight.js";

const chromium = secureChromium(rawChromium);
assertTestDatabaseTarget(process.env.AMP_TEST_DATABASE_URL);
if (!process.env.AMP_TEST_DATABASE_URL)
  throw new Error("Disposable test database required");

const ORIGIN = "https://amp.corpora.inc";
const FILM = "/films/count-objects";
const SKILL = "/pathways/fraction-addition";
const assets: LibraryAssets = {
  css: "/assets/library-test.css",
  mathCss: "/assets/library-katex-test.css",
  mathFonts: [],
  gate: "/assets/library-gate-test.js",
  script: "/assets/library-test.js",
  filmPlayer: "/assets/library-film-test.js",
  filmCss: "/assets/library-film-test.css",
  find: "/assets/library-search-test.js",
  findIndex: "/assets/library-search-index-test.json",
  findFilms: "/assets/library-search-films.json", findSaid: "/assets/library-search-said.json",
};
const files = new Map<string, { type: string; body: string }>([
  [assets.gate, { type: "text/javascript", body: await libraryScript("src/web/library-gate.ts") }],
  [assets.script, { type: "text/javascript", body: await libraryScript("src/web/library-entry.ts") }],
  [assets.css, { type: "text/css", body: "" }],
  [assets.mathCss, { type: "text/css", body: "" }],
]);
const documents = new Map<string, string>([
  [FILM, renderWatchPage(pageAt(FILM) as FilmPage, assets, {})],
  [SKILL, renderSkillPage(pageAt(SKILL) as SkillPage, assets)],
]);
const scorecard = await readFile(
  new URL("./monetization-scorecard.sql", import.meta.url),
  "utf8",
);
const IDS = ["Library_Click_1", "Braid_1", "Braid_2", "Meta_1", "Opaque_1"];
const CLICK = `gclid=${IDS[0]}&gbraid=${IDS[1]}&wbraid=${IDS[2]}&fbclid=${IDS[3]}&oppref=${IDS[4]}`;
const LESSONS = "utm_campaign=lessons-search&utm_source=google&utm_medium=cpc";

await fixture(async (pool) => {
  const app = Fastify();
  // Registered so that a request, if the page ever sent one, would be
  // recorded and seen below.
  await registerAcquisitionRoutes(app, { pool, origin: "https://corpora.inc" });
  await registerAnalyticsRoutes(app, { pool });
  const browser = await chromium.launch();
  type Asked = { path: string; url: string; body: string };
  async function open(init: string[] = []) {
    const context = await browser.newContext();
    const asked: Asked[] = [];
    for (const script of init) await context.addInitScript(script);
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== ORIGIN) return route.abort();
      asked.push({
        path: url.pathname,
        url: request.url(),
        body: request.postData() ?? "",
      });
      const page = documents.get(url.pathname.replace(/\/$/, ""));
      if (page) return route.fulfill({ contentType: "text/html", body: page });
      const file = files.get(url.pathname);
      if (file) return route.fulfill({ contentType: file.type, body: file.body });
      if (url.pathname.startsWith("/api/")) {
        const response = await app.inject({
          method: request.method() as "GET" | "POST",
          url: url.pathname,
          headers: await request.allHeaders(),
          payload: request.postData() ?? undefined,
        });
        return route.fulfill({
          status: response.statusCode,
          headers: Object.fromEntries(
            Object.entries(response.headers).map(([key, value]) => [
              key,
              Array.isArray(value) ? value.join(",") : String(value),
            ]),
          ),
          body: response.body,
        });
      }
      return route.abort();
    });
    return { context, asked, page: await context.newPage() };
  }
  type Page = Awaited<ReturnType<typeof open>>["page"];
  /** The page's events, sent as a person would leave it. */
  const leave = async (page: Page) => {
    const sent = page.waitForResponse((r) => r.url().endsWith("/api/v1/events"));
    await page.evaluate(() => dispatchEvent(new Event("pagehide")));
    assert.equal((await sent).status(), 202);
  };
  /** No identifier anywhere: no acquisition request, no ad cookie, no
   * request whose address or body carries one, and none in the database. */
  const noIdentifier = async (asked: Asked[], context: BrowserContext) => {
    assert.deepEqual(asked.filter((a) => a.path.includes("/advertising/")), []);
    assert.ok(
      !(await context.cookies(ORIGIN)).some((c) => c.name === ACQUISITION_COOKIE),
    );
    for (const id of IDS)
      assert.ok(
        // Only the ad's own navigation to the page carries it.
        asked.every(
          (a) =>
            !a.body.includes(id) &&
            (documents.has(a.path.replace(/\/$/, "")) || !a.url.includes(id)),
        ),
        id,
      );
    assert.ok(
      asked
        .filter((a) => a.path.startsWith("/api/"))
        .every((a) => !/gclid|gbraid|wbraid|fbclid|oppref/.test(a.body)),
    );
    assert.equal(
      (await pool.query("SELECT count(*)::int AS n FROM amp_ad_click_evidence"))
        .rows[0].n,
      0,
    );
    const stored = JSON.stringify(
      (await pool.query("SELECT props FROM amp_visitor_journeys")).rows,
    );
    for (const id of IDS) assert.ok(!stored.includes(id), id);
  };

  try {
    // 1. A search ad to a film's page: the campaign, and no click.
    {
      const { context, asked, page } = await open();
      await page.goto(`${ORIGIN}${FILM}?${CLICK}&${LESSONS}`);
      await page.waitForFunction((film) => location.pathname + location.search === film, FILM);
      // As many entries as a plain visit to the page: the cleanup replaced
      // the arrival's entry rather than adding one.
      const plain = await open();
      await plain.page.goto(`${ORIGIN}${FILM}`);
      assert.equal(
        await page.evaluate(() => history.length),
        await plain.page.evaluate(() => history.length),
      );
      await plain.context.close();
      await leave(page);
      await noIdentifier(asked, context);
      assert.deepEqual(
        (
          await pool.query(
            "SELECT utm_campaign,utm_source,utm_medium FROM amp_funnel_visitors",
          )
        ).rows,
        [{ utm_campaign: "lessons-search", utm_source: "google", utm_medium: "cpc" }],
      );
      // The scorecard counts this browser under its campaign. Chromium here
      // is headless, which the collector files as automated; a person's
      // browser is external.
      await pool.query("UPDATE amp_funnel_visitors SET traffic_kind='external'");
      const rows = (await pool.query(scorecard)).rows as {
        week: string;
        source: string;
        visitors: number;
      }[];
      assert.ok(
        rows.some(
          (row) =>
            row.week !== "all" &&
            row.source === "ad:lessons-search" &&
            row.visitors === 1,
        ),
        JSON.stringify(rows),
      );
      await context.close();
    }

    // 2. An unknown label is dropped; the address is still the page's.
    {
      const { context, asked, page } = await open();
      await page.goto(`${ORIGIN}${SKILL}/?gclid=${IDS[0]}&utm_campaign=made-up&utm_source=google`);
      await page.waitForFunction(() => location.search === "");
      await leave(page);
      await noIdentifier(asked, context);
      const contexts = asked
        .filter((a) => a.path === "/api/v1/events")
        .map((a) => (JSON.parse(a.body) as { context: Record<string, string> }).context);
      assert.ok(contexts.length > 0);
      for (const sent of contexts) {
        assert.equal(sent.utmCampaign, undefined);
        assert.equal(sent.utmSource, "google");
      }
      await context.close();
    }

    // 3. Global Privacy Control, and a student's device: nothing sent, a
    // clean address.
    for (const init of [
      "Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {get() {return true;}, configurable: true});",
      "sessionStorage.setItem('amp.student', '{}');",
    ]) {
      const { context, asked, page } = await open([init]);
      await page.goto(`${ORIGIN}${FILM}?${CLICK}&${LESSONS}`);
      await page.waitForFunction((film) => location.pathname + location.search === film, FILM);
      await page.evaluate(() => dispatchEvent(new Event("pagehide")));
      await page.waitForTimeout(500);
      assert.deepEqual(asked.filter((a) => a.path.startsWith("/api/")), []);
      await noIdentifier(asked, context);
      await context.close();
    }
    console.log(
      "PASS: a library page records a search ad's known campaign for the scorecard, never a click identifier (no acquisition request, no ad cookie, none in any request or row), and leaves its own address with no reload or history entry; unknown labels dropped; GPC and a student's device send nothing.",
    );
  } finally {
    await browser.close();
    await app.close();
  }
});
