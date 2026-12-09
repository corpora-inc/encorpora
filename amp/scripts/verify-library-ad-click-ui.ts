/**
 * An ad's click on an open library page, in Chromium, against the real
 * acquisition and event routes and a disposable database:
 *
 * - a watch page reached from a search ad (`gclid`, `utm_campaign=
 *   lessons-search`) loads the capture script once, records the click once
 *   against its canonical page, sets the secure host-only cookie and leaves
 *   the address without the click; its events record the campaign, so the
 *   monetization scorecard counts the browser under `ad:lessons-search`;
 *   a reload records nothing more;
 * - a page reached without a click loads no capture script and sends none;
 * - Global Privacy Control sends only the opt-out; a student's device sends
 *   nothing; both still clean the address.
 *
 * The pages are the library's own documents (library/watch-page.tsx,
 * skill-page.tsx) with its scripts as the build makes them
 * (scripts/lib/library-script.ts); every request is answered here, and
 * nothing leaves the machine.
 *
 *     AMP_TEST_DATABASE_URL=… npx tsx scripts/verify-library-ad-click-ui.ts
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
const CAPTURE = "/assets/library-ad-click-test.js";
const assets: LibraryAssets = {
  css: "/assets/library-test.css",
  mathCss: "/assets/library-katex-test.css",
  mathFonts: [],
  gate: "/assets/library-gate-test.js",
  script: "/assets/library-test.js",
  filmPlayer: "/assets/library-film-test.js",
  filmCss: "/assets/library-film-test.css",
};
const files = new Map<string, { type: string; body: string }>([
  [assets.gate, { type: "text/javascript", body: await libraryScript("src/web/library-gate.ts") }],
  [
    assets.script,
    {
      type: "text/javascript",
      body: await libraryScript("src/web/library-entry.ts", true, {
        __AMP_LIBRARY_AD_CLICK__: JSON.stringify(CAPTURE),
      }),
    },
  ],
  [CAPTURE, { type: "text/javascript", body: await libraryScript("src/web/library-ad-click.ts") }],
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

await fixture(async (pool) => {
  const app = Fastify({ trustProxy: false });
  await registerAcquisitionRoutes(app, { pool, origin: "https://corpora.inc" });
  await registerAnalyticsRoutes(app, { pool });
  const browser = await chromium.launch();
  /** What each context's pages asked this origin for. */
  type Asked = { path: string; method: string; body: unknown; status?: number };
  async function open(init: string[] = []) {
    const context = await browser.newContext();
    const asked: Asked[] = [];
    // A person's browser, not a driven one: the capture skips WebDriver.
    await context.addInitScript(
      "Object.defineProperty(Navigator.prototype, 'webdriver', {get() {return false;}, configurable: true});",
    );
    for (const script of init) await context.addInitScript(script);
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== ORIGIN) return route.abort();
      const entry: Asked = {
        path: url.pathname,
        method: request.method(),
        body: request.postDataJSON() ?? undefined,
      };
      asked.push(entry);
      const page = documents.get(url.pathname.replace(/\/$/, ""));
      if (page) return route.fulfill({ contentType: "text/html", body: page });
      const file = files.get(url.pathname);
      if (file) return route.fulfill({ contentType: file.type, body: file.body });
      if (url.pathname.startsWith("/api/")) {
        const headers = await request.allHeaders();
        const response = await app.inject({
          method: request.method() as "GET" | "POST",
          url: url.pathname,
          headers,
          payload: request.postData() ?? undefined,
        });
        entry.status = response.statusCode;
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
  const captures = (asked: Asked[]) =>
    asked.filter((a) => a.path === CAPTURE).length;
  const acquisitions = (asked: Asked[]) =>
    asked.filter((a) => a.path === "/api/v1/advertising/acquisition");
  const evidence = async () =>
    (
      await pool.query<{ source_url: string; campaign_labels: object }>(
        "SELECT source_url,campaign_labels FROM amp_ad_click_evidence ORDER BY first_observed_at",
      )
    ).rows;
  const cookie = async (context: BrowserContext) =>
    (await context.cookies(ORIGIN)).find((c) => c.name === ACQUISITION_COOKIE);
  /** The page's events, sent as a person would leave it. */
  const leave = async (page: Awaited<ReturnType<typeof open>>["page"]) => {
    const sent = page.waitForResponse((r) => r.url().endsWith("/api/v1/events"));
    await page.evaluate(() => dispatchEvent(new Event("pagehide")));
    assert.equal((await sent).status(), 202);
  };

  try {
    // 1. A search ad to a film's page.
    {
      const { context, asked, page } = await open();
      const recorded = page.waitForResponse((r) =>
        r.url().endsWith("/api/v1/advertising/acquisition"),
      );
      await page.goto(
        `${ORIGIN}${FILM}?gclid=Library_Google&utm_campaign=lessons-search&utm_source=google&utm_medium=cpc`,
      );
      assert.equal((await recorded).status(), 204);
      await page.waitForFunction(() => !location.search.includes("gclid"));
      assert.equal(
        new URL(page.url()).search,
        "?utm_campaign=lessons-search&utm_source=google&utm_medium=cpc",
      );
      await leave(page);
      assert.equal(captures(asked), 1);
      assert.deepEqual(
        acquisitions(asked).map((a) => a.body),
        [
          {
            sourcePath: FILM,
            clicks: [
              { provider: "google", identifiers: { gclid: "Library_Google" } },
            ],
          },
        ],
      );
      assert.deepEqual(await evidence(), [
        { source_url: `${ORIGIN}${FILM}`, campaign_labels: {} },
      ]);
      const kept = await cookie(context);
      assert.ok(kept?.httpOnly && kept.secure && kept.sameSite === "Lax");
      assert.deepEqual(
        (
          await pool.query(
            "SELECT utm_campaign,utm_source,utm_medium FROM amp_funnel_visitors",
          )
        ).rows,
        [{ utm_campaign: "lessons-search", utm_source: "google", utm_medium: "cpc" }],
      );
      // A reload (the address no longer carries the click) records nothing.
      await page.reload();
      await leave(page);
      assert.equal(captures(asked), 1);
      assert.equal(acquisitions(asked).length, 1);
      assert.equal((await evidence()).length, 1);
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

    // 2. A page without a click loads nothing more.
    {
      const { context, asked, page } = await open();
      await page.goto(`${ORIGIN}${SKILL}`);
      await leave(page);
      assert.equal(captures(asked), 0);
      assert.equal(acquisitions(asked).length, 0);
      // The page's own files, and no other script.
      assert.deepEqual(
        [...new Set(asked.filter((a) => a.path.startsWith("/assets/")).map((a) => a.path))].sort(),
        [assets.css, assets.gate, assets.mathCss, assets.script].sort(),
      );
      assert.equal(await cookie(context), undefined);
      await context.close();
    }

    // 3. Global Privacy Control: only the opt-out, and a clean address.
    {
      const { context, asked, page } = await open([
        "Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {get() {return true;}, configurable: true});",
      ]);
      const cleared = page.waitForResponse((r) =>
        r.url().endsWith("/api/v1/advertising/acquisition"),
      );
      await page.goto(`${ORIGIN}${SKILL}/?gclid=Do_Not_Collect`);
      assert.equal((await cleared).status(), 204);
      await page.waitForFunction(() => !location.search.includes("gclid"));
      assert.deepEqual(acquisitions(asked).map((a) => a.body), [{ optOut: true }]);
      assert.equal(await cookie(context), undefined);
      assert.equal((await evidence()).length, 1);
      await context.close();
    }

    // 4. A student's device: nothing sent, a clean address.
    {
      const { context, asked, page } = await open([
        "sessionStorage.setItem('amp.student', '{}');",
      ]);
      await page.goto(`${ORIGIN}${FILM}?gclid=Student_Device`);
      await page.waitForFunction(() => !location.search.includes("gclid"));
      await page.waitForTimeout(500);
      assert.equal(acquisitions(asked).length, 0);
      assert.equal(asked.filter((a) => a.path === "/api/v1/events").length, 0);
      assert.equal((await evidence()).length, 1);
      await context.close();
    }
    console.log(
      "PASS: a library page records an ad's click once, against its page, cleans the address and counts its campaign; no click, no capture; GPC opts out; a student's device sends nothing.",
    );
  } finally {
    await browser.close();
    await app.close();
  }
});
