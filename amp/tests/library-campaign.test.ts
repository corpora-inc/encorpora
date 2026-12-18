import test, { before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { libraryScript } from "../scripts/lib/library-script.js";
import { pageAt, type FilmPage } from "../src/library/catalog.js";
import type { LibraryAssets } from "../src/library/shell.js";
import { renderWatchPage } from "../src/library/watch-page.js";

/*
 * An ad's arrival on an open library page, as the build ships its scripts
 * (web/library-entry.ts), run on a real watch page in jsdom. The page's
 * events carry a known campaign, source and medium; an unknown label is
 * dropped. The page never reads, keeps or sends a click identifier. It
 * leaves its own address, with no reload and no new history entry.
 * scripts/verify-library-campaign-ui.ts runs the same in Chromium against
 * the real routes and database.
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

const assets: LibraryAssets = {
  css: "/assets/library-00000000.css",
  mathCss: "/assets/library-katex-00000000.css",
  mathFonts: [],
  gate: "/assets/library-gate-00000000.js",
  script: "/assets/library-00000000.js",
  filmPlayer: "/assets/library-film-00000000.js",
  filmCss: "/assets/library-film-00000000.css",
  find: "/assets/library-search-00000000.js",
  findIndex: "/assets/library-search-index-00000000.json",
  findFilms: "/assets/library-search-films.json", findSaid: "/assets/library-search-said.json",
};
const PATH = "/films/count-objects";
const html = renderWatchPage(pageAt(PATH) as FilmPage, assets, {});

let gate = "";
let entry = "";
before(async () => {
  gate = await libraryScript("src/web/library-gate.ts");
  entry = await libraryScript("src/web/library-entry.ts");
});

type Sent = { url: string; body: string };
/** A library page at `search`, its scripts run as the page runs them, its
 * events sent as it is left. */
function visit(search: string, setup: (window: Window) => void = () => {}) {
  const { window } = new jsdom.JSDOM(html, {
    url: `https://amp.corpora.inc${PATH}${search}`,
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const sent: Sent[] = [];
  window.fetch = async (url: string, init?: { body?: string }) => {
    sent.push({ url: String(url), body: init?.body ?? "" });
    return new Response(null, { status: 202 });
  };
  setup(window);
  const entries = window.history.length;
  window.eval(gate);
  window.eval(entry);
  window.dispatchEvent(new window.Event("pagehide"));
  const result = {
    sent,
    events: sent.filter((s) => s.url.endsWith("/api/v1/events")),
    address: window.location.pathname + window.location.search,
    addedHistory: window.history.length - entries,
    cookie: window.document.cookie,
    scripts: [...window.document.querySelectorAll("script[src]")].length,
  };
  window.close();
  return result;
}
const context = (sent: Sent[]) =>
  (JSON.parse(sent[0]!.body) as { context: Record<string, string> }).context;

const click =
  "?gclid=Library_Click_1&gbraid=Braid_1&wbraid=Braid_2&fbclid=Meta_1&oppref=Opaque_1";
const lessons = "&utm_campaign=lessons-search&utm_source=google&utm_medium=cpc";

test("a search ad's campaign is in the page's events; its click identifiers are nowhere", () => {
  const before = visit("");
  const page = visit(`${click}${lessons}&utm_content=made-up`);
  assert.equal(page.events.length, 1);
  assert.deepEqual(
    {
      utmCampaign: context(page.events).utmCampaign,
      utmSource: context(page.events).utmSource,
      utmMedium: context(page.events).utmMedium,
      utmContent: context(page.events).utmContent,
    },
    {
      utmCampaign: "lessons-search",
      utmSource: "google",
      utmMedium: "cpc",
      utmContent: undefined,
    },
  );
  // Nothing goes to the acquisition endpoint, nothing carries an
  // identifier, no cookie is set and no script is added.
  assert.deepEqual(
    page.sent.filter((s) => s.url.includes("/advertising/")),
    [],
  );
  for (const value of ["Library_Click_1", "Braid_1", "Braid_2", "Meta_1", "Opaque_1"])
    assert.ok(
      page.sent.every((s) => !s.body.includes(value) && !s.url.includes(value)),
      value,
    );
  assert.ok(!/gclid|gbraid|wbraid|fbclid|oppref/.test(page.sent.map((s) => s.body).join()));
  const names = (cookie: string) =>
    cookie.split(";").map((part) => part.trim().split("=")[0]).filter(Boolean);
  assert.deepEqual(names(page.cookie), names(before.cookie));
  assert.ok(!page.cookie.includes("amp-acquisition"));
  assert.equal(page.scripts, before.scripts);
  // The page's own address, in place.
  assert.equal(page.address, PATH);
  assert.equal(page.addedHistory, 0);
});

test("an unknown campaign label is dropped; other address parameters stay", () => {
  const page = visit("?utm_campaign=made-up&utm_source=nowhere&utm_medium=cpc&utm_term=x&keep=1");
  assert.equal(context(page.events).utmCampaign, undefined);
  assert.equal(context(page.events).utmSource, undefined);
  assert.equal(context(page.events).utmMedium, "cpc");
  assert.equal(page.address, `${PATH}?keep=1`);
});

for (const campaign of [
  "compare-search",
  "programs-search",
  "free-search",
  "research-search",
  "parents-video",
  "parents-social",
  "world-search",
  "growth-pmax",
  "aln-pilot",
])
  test(`a ${campaign} label is known too; its click is still nowhere`, () => {
    const page = visit(`${click}&utm_campaign=${campaign}&utm_source=google&utm_medium=cpc`);
    assert.equal(context(page.events).utmCampaign, campaign);
    assert.deepEqual(
      page.sent.filter((s) => s.url.includes("/advertising/")),
      [],
    );
    assert.ok(!/gclid|gbraid|wbraid|fbclid|oppref|Library_Click_1/.test(page.sent.map((s) => s.body).join()));
    assert.equal(page.address, PATH);
  });

test("Global Privacy Control and a student's device send nothing; the address is still the page's", () => {
  for (const setup of [
    (window: Window) =>
      Object.defineProperty(window.navigator, "globalPrivacyControl", {
        value: true,
      }),
    (window: Window) => window.sessionStorage.setItem("amp.student", "{}"),
  ]) {
    const page = visit(`${click}${lessons}`, setup);
    assert.deepEqual(page.sent, []);
    assert.equal(page.address, PATH);
  }
});

test("a page arriving without labels keeps its address and its history", () => {
  const page = visit("");
  assert.equal(page.address, PATH);
  assert.equal(page.addedHistory, 0);
  assert.equal(context(page.events).utmCampaign, undefined);
});
