import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { Pool } from "pg";
import { registerAcquisitionRoutes } from "../src/advertising/acquisition.js";
import { adClickSourceSchema } from "../src/advertising/click-evidence.js";
import {
  adClickSourceUrl,
  appLandingPages,
} from "../src/advertising/ad-click-sources.js";
import versusCatalog from "../src/versus/catalog.json";
import { libraryDocumentPaths } from "../src/library/catalog.js";
import { LIBRARY_PAGE } from "../src/library/paths.js";
import {
  CAMPAIGN_NAMES,
  CAMPAIGN_PROGRAMS,
  FUNDED_CAMPAIGN_NAMES,
} from "../src/analytics/campaign.js";
import { fundedCampaignSchema } from "../src/analytics/funded-campaign.js";

const site = "https://corpora.inc";
const app = "https://amp.corpora.inc";
const clicks = [{ provider: "google", identifiers: { gclid: "Synthetic_1" } }];

/** A path the route accepts reaches the database; this pool has none, so an
 * accepted capture answers 503 and a refused one answers 400 first. */
async function capture(origin: string, body: object) {
  let connected = 0;
  const pool = {
    connect: async () => {
      connected++;
      throw new Error("no database in this test");
    },
  } as unknown as Pool;
  const server = Fastify();
  await registerAcquisitionRoutes(server, { pool, origin: site });
  const response = await server.inject({
    method: "POST",
    url: "/api/v1/advertising/acquisition",
    headers: { origin },
    payload: body,
  });
  await server.close();
  return { status: response.statusCode, connected };
}
const accepted = { status: 503, connected: 1 };
const refused = { status: 400, connected: 0 };

test("the app's comparison pages record a click, with or without labels", async () => {
  assert.ok(versusCatalog.length > 0);
  for (const sourcePath of [
    "/versus",
    "/versus/",
    ...versusCatalog.map((entry) => `/versus/${entry.slug}`),
    "/versus/aleks/",
  ])
    assert.deepEqual(
      await capture(app, { sourcePath, clicks }),
      accepted,
      sourcePath,
    );
  assert.deepEqual(
    await capture(app, {
      sourcePath: "/versus/aleks",
      clicks,
      labels: { campaign: "ar-efa-launch", source: "google", medium: "cpc" },
    }),
    accepted,
  );
});

test("every education-funds guide on the site records a click", async () => {
  for (const sourcePath of [
    "/esa/",
    "/esa/utah-fits-all/",
    "/esa/utah-carson-smith-opportunity-scholarship/",
    "/esa/wyoming-esa/",
    "/esa/arkansas-efa/",
    "/amp/",
  ])
    assert.deepEqual(
      await capture(site, { sourcePath, clicks }),
      accepted,
      sourcePath,
    );
});

test("made-up pages and pages from the other origin are refused", async () => {
  for (const [origin, sourcePath] of [
    [app, "/versus/not-a-real-comparison"],
    [app, "/versus/aleks/extra"],
    [app, "/esa/utah-fits-all/"],
    [app, "/try"],
    [app, "/family"],
    [site, "/versus/aleks"],
    [site, "/sign-up"],
    [site, "/esa/utah-fits-all"],
    [site, "/esa/Utah/"],
    [site, "/esa/../amp/"],
    [site, "/esa/utah-fits-all/extra/"],
    [site, "/samples/"],
    [site, "https://evil.invalid/esa/"],
  ])
    assert.deepEqual(
      await capture(origin, { sourcePath, clicks }),
      refused,
      `${origin} ${sourcePath}`,
    );
  // The app must name its page; only the site's legacy client may omit it.
  assert.deepEqual(await capture(app, { clicks }), refused);
  assert.deepEqual(await capture(site, { clicks }), accepted);
  assert.deepEqual(
    await capture("https://evil.invalid", { sourcePath: "/esa/", clicks }),
    { status: 403, connected: 0 },
  );
});

test("an app path with a trailing slash is stored without it", () => {
  assert.equal(
    adClickSourceUrl(app, "/versus/aleks/"),
    "https://amp.corpora.inc/versus/aleks",
  );
  assert.equal(
    adClickSourceUrl(app, "/versus/"),
    "https://amp.corpora.inc/versus",
  );
  assert.equal(adClickSourceUrl(app, "/sign-up/"), undefined);
});

test("the repository stores only real landing pages", () => {
  for (const url of [
    "https://amp.corpora.inc/versus",
    "https://amp.corpora.inc/versus/aleks",
    "https://corpora.inc/esa/",
    "https://corpora.inc/esa/wyoming-esa/",
    "https://corpora.inc/esa/arkansas-efa/",
    "https://amp.corpora.inc/",
    "https://amp.corpora.inc/sign-up",
    "https://corpora.inc/amp/",
  ])
    assert.ok(adClickSourceSchema.safeParse(url).success, url);
  for (const url of [
    "https://amp.corpora.inc/versus/not-a-real-comparison",
    "https://amp.corpora.inc/versus/aleks/",
    "https://corpora.inc/versus/aleks",
    "https://amp.corpora.inc/esa/",
    "https://corpora.inc/esa/wyoming-esa",
    "https://corpora.inc/esa/wyoming-esa/?gclid=x",
    "http://corpora.inc/esa/",
    "https://evil.invalid/esa/",
  ])
    assert.ok(!adClickSourceSchema.safeParse(url).success, url);
});

test("an OpenAI reference is kept only from home or sign-up", async () => {
  const openai = { provider: "openai", identifiers: { oppref: "Opaque" } };
  for (const sourcePath of ["/", "/sign-up"])
    assert.deepEqual(
      await capture(app, { sourcePath, clicks: [openai] }),
      accepted,
      sourcePath,
    );
  // A comparison page keeps the Google click and drops the OpenAI one; with
  // nothing else to keep, it records nothing.
  assert.deepEqual(
    await capture(app, { sourcePath: "/versus/aleks", clicks: [openai] }),
    { status: 204, connected: 0 },
  );
  assert.deepEqual(
    await capture(app, {
      sourcePath: "/versus/aleks",
      clicks: [openai, ...clicks],
    }),
    accepted,
  );
  assert.deepEqual(
    await capture(site, { sourcePath: "/esa/", clicks: [openai] }),
    { status: 204, connected: 0 },
  );
});

test("every open library page records a click, and only the library's pages do", async () => {
  // The server's library pages are exactly the ones the library builds.
  const built = libraryDocumentPaths();
  assert.ok(built.some((path) => path.startsWith("/films/")));
  assert.ok(built.some((path) => path.startsWith("/pathways/")));
  assert.deepEqual(
    [...appLandingPages].filter((path) => LIBRARY_PAGE.test(path)).sort(),
    [...built].sort(),
  );
  for (const path of built) {
    assert.match(path, LIBRARY_PAGE);
    assert.equal(adClickSourceUrl(app, path), `${app}${path}`, path);
    assert.equal(adClickSourceUrl(app, `${path}/`), `${app}${path}`, path);
  }
  for (const sourcePath of [
    "/films/count-objects",
    "/films/count-objects/",
    "/pathways/fraction-addition",
    "/pathways/fraction-addition/",
  ])
    assert.deepEqual(
      await capture(app, { sourcePath, clicks }),
      accepted,
      sourcePath,
    );
  // A funded campaign's labels ride with the click, as on a comparison page.
  assert.deepEqual(
    await capture(app, {
      sourcePath: "/films/count-objects",
      clicks,
      labels: { campaign: "ar-efa-launch", source: "google", medium: "cpc" },
    }),
    accepted,
  );
});

test("a library page from the wrong origin, a made-up one or the map is refused", async () => {
  for (const [origin, sourcePath] of [
    [site, "/films/count-objects"],
    [site, "/pathways/fraction-addition"],
    [site, "/films/count-objects/"],
    [app, "/films/not-a-real-film"],
    [app, "/pathways/not-a-real-skill"],
    [app, "/films/count-objects/extra"],
    [app, "/films/Count-Objects"],
    [app, "/films"],
    [app, "/films/"],
    [app, "/pathways"],
    [app, "/pathways/"],
    [app, "/pathways/fraction-addition?gclid=x"],
    [app, "/pathways/../versus"],
    [app, "/find"],
  ])
    assert.deepEqual(
      await capture(origin, { sourcePath, clicks }),
      refused,
      `${origin} ${sourcePath}`,
    );
  assert.deepEqual(
    await capture("https://evil.invalid", {
      sourcePath: "/films/count-objects",
      clicks,
    }),
    { status: 403, connected: 0 },
  );
  for (const url of [
    "https://amp.corpora.inc/films/count-objects",
    "https://amp.corpora.inc/pathways/fraction-addition",
  ])
    assert.ok(adClickSourceSchema.safeParse(url).success, url);
  for (const url of [
    "https://amp.corpora.inc/films/count-objects/",
    "https://amp.corpora.inc/films/not-a-real-film",
    "https://amp.corpora.inc/pathways",
    "https://corpora.inc/films/count-objects",
  ])
    assert.ok(!adClickSourceSchema.safeParse(url).success, url);
});

test("a library page keeps no OpenAI reference", async () => {
  const openai = { provider: "openai", identifiers: { oppref: "Opaque" } };
  assert.deepEqual(
    await capture(app, { sourcePath: "/films/count-objects", clicks: [openai] }),
    { status: 204, connected: 0 },
  );
});

test("a campaign with no program is never a click's funded attribution", async () => {
  for (const campaign of ["lessons-search", "compare-search"]) {
    assert.ok(CAMPAIGN_NAMES.includes(campaign as never));
    assert.ok(!FUNDED_CAMPAIGN_NAMES.includes(campaign as never));
    assert.ok(!Object.hasOwn(CAMPAIGN_PROGRAMS, campaign));
    assert.ok(
      !fundedCampaignSchema.safeParse({
        campaign,
        source: "google",
        medium: "cpc",
      }).success,
    );
    // The page's capture never sends one (web/library-ad-click.ts); if a
    // client did, the server refuses the request rather than store it.
    assert.deepEqual(
      await capture(app, {
        sourcePath: "/films/count-objects",
        clicks,
        labels: { campaign, source: "google", medium: "cpc" },
      }),
      refused,
    );
  }
  // Every funded campaign has its program; nothing else does.
  assert.deepEqual(
    Object.keys(CAMPAIGN_PROGRAMS).sort(),
    [...FUNDED_CAMPAIGN_NAMES].sort(),
  );
  assert.deepEqual(
    CAMPAIGN_NAMES.filter((name) => !FUNDED_CAMPAIGN_NAMES.includes(name as never)),
    ["lessons-search", "compare-search"],
  );
});
