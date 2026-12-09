import test, { before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { libraryScript } from "../scripts/lib/library-script.js";
import { pageAt, type FilmPage } from "../src/library/catalog.js";
import type { LibraryAssets } from "../src/library/shell.js";
import { renderWatchPage } from "../src/library/watch-page.js";

/*
 * An ad's click on an open library page, as the build ships its scripts
 * (web/library-entry.ts, web/library-ad-click.ts), run on a real watch page
 * in jsdom: the capture loads only for a click, sends it once with the
 * page's path, cleans the address, follows Global Privacy Control and skips
 * a student's device; the page's events carry only a known campaign.
 * scripts/verify-library-ad-click-ui.ts runs the same in Chromium against
 * the real server and database.
 */

type Window = {
  document: Document;
  location: Location;
  eval(code: string): unknown;
  close(): void;
  fetch: unknown;
  navigator: Navigator;
  sessionStorage: Storage;
  history: History;
  dispatchEvent(event: Event): boolean;
  Event: typeof Event;
};
const jsdom = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string, options: object) => { window: Window };
};

const CAPTURE = "/assets/library-ad-click-00000000.js";
const assets: LibraryAssets = {
  css: "/assets/library-00000000.css",
  mathCss: "/assets/library-katex-00000000.css",
  mathFonts: [],
  gate: "/assets/library-gate-00000000.js",
  script: "/assets/library-00000000.js",
  filmPlayer: "/assets/library-film-00000000.js",
  filmCss: "/assets/library-film-00000000.css",
};
const PATH = "/films/count-objects";
const html = renderWatchPage(pageAt(PATH) as FilmPage, assets, {});

let gate = "";
let entry = "";
let capture = "";
before(async () => {
  gate = await libraryScript("src/web/library-gate.ts");
  entry = await libraryScript("src/web/library-entry.ts", true, {
    __AMP_LIBRARY_AD_CLICK__: JSON.stringify(CAPTURE),
  });
  capture = await libraryScript("src/web/library-ad-click.ts");
});

type Sent = { url: string; body: Record<string, unknown> };
/** A library page at `search`, its scripts run as the page runs them; the
 * capture runs when the page has asked for it. */
function visit(
  search: string,
  setup: (window: Window) => void = () => {},
) {
  const { window } = new jsdom.JSDOM(html, {
    url: `https://amp.corpora.inc${PATH}${search}`,
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const sent: Sent[] = [];
  window.fetch = async (url: string, init?: { body?: string }) => {
    sent.push({ url: String(url), body: JSON.parse(init?.body ?? "{}") });
    return new Response(null, { status: 204 });
  };
  setup(window);
  window.eval(gate);
  window.eval(entry);
  const asked = [
    ...window.document.querySelectorAll<HTMLScriptElement>("script[src]"),
  ].filter((script) => script.getAttribute("src") === CAPTURE);
  if (asked.length) window.eval(capture);
  // The page's events, sent as it is left.
  window.dispatchEvent(new window.Event("pagehide"));
  const acquisition = sent.filter((s) =>
    s.url.endsWith("/api/v1/advertising/acquisition"),
  );
  const events = sent.filter((s) => s.url.endsWith("/api/v1/events"));
  const address = window.location.pathname + window.location.search;
  window.close();
  return { asked: asked.length, acquisition, events, address };
}

const lessons = "&utm_campaign=lessons-search&utm_source=google&utm_medium=cpc";

test("a page without a click loads no capture and sends none", () => {
  for (const search of ["", "?utm_campaign=lessons-search&utm_source=google"]) {
    const page = visit(search);
    assert.equal(page.asked, 0, search);
    assert.deepEqual(page.acquisition, [], search);
  }
});

test("an ad's click is recorded once, with the page, and leaves the address", () => {
  const page = visit(`?gclid=Google_Click${lessons}`);
  assert.equal(page.asked, 1);
  assert.deepEqual(
    page.acquisition.map((s) => s.body),
    [
      {
        sourcePath: PATH,
        clicks: [{ provider: "google", identifiers: { gclid: "Google_Click" } }],
      },
    ],
  );
  // The campaign stays in the address and in the page's events; the click
  // does not.
  assert.equal(page.address, `${PATH}?${lessons.slice(1)}`);
  const context = page.events[0]?.body.context as Record<string, string>;
  assert.equal(context.utmCampaign, "lessons-search");
  assert.equal(context.utmSource, "google");
  assert.equal(context.utmMedium, "cpc");
});

test("Google's three identifiers and Meta's click travel; an OpenAI reference never does", () => {
  const page = visit(
    "?gbraid=Braid_1&wbraid=Braid_2&fbclid=Meta_1&oppref=Opaque&utm_source=google",
  );
  assert.deepEqual(page.acquisition.map((s) => s.body.clicks), [
    [
      { provider: "google", identifiers: { gbraid: "Braid_1", wbraid: "Braid_2" } },
      { provider: "meta", identifiers: { fbclid: "Meta_1" } },
    ],
  ]);
  assert.equal(page.address, `${PATH}?utm_source=google`);
  // A repeated or malformed identifier is not sent, but still leaves.
  for (const search of ["?gclid=one&gclid=two", "?gclid=person%40example.test"]) {
    const bad = visit(search);
    assert.deepEqual(bad.acquisition, [], search);
    assert.equal(bad.address, PATH, search);
  }
});

test("a funded campaign's labels ride with the click; a campaign with no program does not", () => {
  const funded = visit(
    "?gclid=G&utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc&utm_content=ar-funded-whats-next-responsive-v5",
  );
  assert.deepEqual(funded.acquisition[0]?.body.labels, {
    campaign: "ar-efa-launch",
    source: "google",
    medium: "cpc",
    creative: "ar-funded-whats-next-responsive-v5",
  });
  const unknownCreative = visit(
    "?gclid=G&utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc&utm_content=made-up",
  );
  assert.deepEqual(unknownCreative.acquisition[0]?.body.labels, {
    campaign: "ar-efa-launch",
    source: "google",
    medium: "cpc",
  });
  for (const search of [
    `?gclid=G${lessons}`,
    "?gclid=G&utm_campaign=compare-search&utm_source=google&utm_medium=cpc",
    "?gclid=G&utm_campaign=ar-efa-launch&utm_source=google",
  ])
    assert.equal(visit(search).acquisition[0]?.body.labels, undefined, search);
});

test("an unknown campaign label is dropped from the page's events", () => {
  const page = visit("?gclid=G&utm_campaign=made-up&utm_source=nowhere&utm_medium=cpc");
  const context = page.events[0]?.body.context as Record<string, string>;
  assert.equal(context.utmCampaign, undefined);
  assert.equal(context.utmSource, undefined);
  assert.equal(context.utmMedium, "cpc");
});

test("Global Privacy Control sends only the opt-out and still cleans the address", () => {
  const page = visit(`?gclid=Do_Not_Collect${lessons}`, (window) =>
    Object.defineProperty(window.navigator, "globalPrivacyControl", {
      value: true,
    }),
  );
  assert.deepEqual(page.acquisition.map((s) => s.body), [{ optOut: true }]);
  assert.equal(page.address, `${PATH}?${lessons.slice(1)}`);
  assert.deepEqual(page.events, []);
});

test("a student's device sends nothing and still cleans the address", () => {
  const page = visit(`?gclid=Student${lessons}`, (window) =>
    window.sessionStorage.setItem("amp.student", "{}"),
  );
  assert.deepEqual(page.acquisition, []);
  assert.equal(page.address, `${PATH}?${lessons.slice(1)}`);
  assert.deepEqual(page.events, []);
});

test("an automated browser sends no click", () => {
  const page = visit("?gclid=Robot", (window) =>
    Object.defineProperty(window.navigator, "webdriver", { value: true }),
  );
  assert.deepEqual(page.acquisition, []);
  assert.equal(page.address, PATH);
});
