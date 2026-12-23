/**
 * The public arcade (docs/public-arcade.md): off unless it is turned on, only
 * games made for the web, a day's free play that asks each minute and stops,
 * and pages directed to children that load nothing from another site.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import {
  assertChildDirected,
  foreignInCode,
  foreignInDocument,
} from "../scripts/lib/child-directed.js";
import { arcadePageHeaders } from "../scripts/lib/public-arcade-site.js";
import { changeCopy, previewWords, withFreeSeconds } from "../scripts/lib/arcade-preview-copy.js";
import { libraryScript } from "../scripts/lib/library-script.js";
import { SiteFooter } from "../src/library/shell.js";
import { publicPagePaths } from "../src/library/sitemap.js";
import {
  arcadePages,
  avatarPage,
  hubPage,
  publicGames,
} from "../src/public-arcade/catalog.js";
import { ASKS, COUNTS_PATH, SHELF_PATH, type PublicShelf } from "../src/public-arcade/contracts.js";
import { BAR_ASKS, barAskIds, LIMIT_WAYS, lineDue, rotatingAsk } from "../src/public-arcade/asks.js";
import {
  FREE_PLAY_SECONDS,
  freePlayOn,
  freePlayWords,
  freeSecondsLeft,
  localDay,
} from "../src/public-arcade/free-play.js";
import { arcadeDocuments, WAYS, type ArcadeAssets } from "../src/public-arcade/pages.js";
import { FROM_GAMES } from "../src/web/lib/clean-arrival.js";
import { SCHEDULE, SCHEDULES } from "../src/public-arcade/schedule.js";
import { PUBLIC_ARCADE, publicArcadeOn } from "../src/public-arcade/switch.js";
import { GAME_FILES, arcadeShelf, directoryFiles, loadShelf, rememberedFiles } from "../src/rewards/shelf.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, type Repository } from "../src/server/repository.js";
import { testManifest, writeTestShelf } from "./fixtures/arcade-shelf.js";

const assets: ArcadeAssets = {
  css: "/assets/library-x.css",
  arcadeCss: "/assets/arcade-x.css",
  gate: "/assets/library-gate-x.js",
  script: "/assets/arcade-x.js",
  player: "/assets/arcade-player-x.js",
  playerCss: "/assets/arcade-player-x.css",
  cards: new Map(arcadePages().map(({ image }) => [image.file, `/assets/${image.file.replace("/", "-")}`])),
};
const documents = new Map(
  arcadeDocuments(assets).map(([page, html]) => [page.path, html]),
);

test("the arcade is on, and the environment can say otherwise for one build", () => {
  assert.equal(PUBLIC_ARCADE, true);
  assert.equal(publicArcadeOn({}), true);
  assert.equal(publicArcadeOn({ AMP_PUBLIC_ARCADE: "on" }), true);
  assert.equal(publicArcadeOn({ AMP_PUBLIC_ARCADE: "off" }), false);
  assert.throws(() => publicArcadeOn({ AMP_PUBLIC_ARCADE: "yes" }), /"yes" is neither/);
});

test("off, nothing public names it: no sitemap address, no link", () => {
  assert.ok(!publicPagePaths([]).some((path) => path.startsWith("/games")));
  const footer = (games: boolean) =>
    renderToStaticMarkup(createElement(SiteFooter, { games }));
  assert.ok(!footer(false).includes("/games"));
  assert.ok(footer(true).includes('href="/games"'));
  assert.deepEqual(
    publicPagePaths([], { arcade: true }).filter((path) => path.startsWith("/games")),
    arcadePages().map((page) => page.path),
  );
});

test("the free amount is the day's, and a day is this browser's own", () => {
  assert.equal(freePlayWords, "10 minutes");
  const today = localDay(new Date(2026, 11, 21, 23, 59));
  assert.equal(today, "2026-12-21");
  assert.equal(freeSecondsLeft(freePlayOn(today, { day: today, used: 240 })), 360);
  assert.equal(freeSecondsLeft(freePlayOn(today, { day: "2026-12-20", used: 600 })), 600);
  assert.equal(freeSecondsLeft(freePlayOn(today, { day: today, used: 9e9 })), 0);
  for (const kept of [null, "x", { day: today }, { day: today, used: -5 }, { day: today, used: "600" }])
    assert.equal(freeSecondsLeft(freePlayOn(today, kept)), 600);
});

test("the preview lists every game and moves the free amount in its own copy only", () => {
  assert.deepEqual(previewWords({}), { shelf: "all", freeSeconds: 14_400 });
  assert.deepEqual(
    previewWords({ AMP_PUBLIC_ARCADE_SHELF: "public", AMP_PUBLIC_ARCADE_FREE_SECONDS: "real" }),
    { shelf: "public", freeSeconds: null },
  );
  assert.throws(() => previewWords({ AMP_PUBLIC_ARCADE_SHELF: "some" }), /neither/);
  assert.throws(() => previewWords({ AMP_PUBLIC_ARCADE_FREE_SECONDS: "0" }), /neither/);

  // The real file: a change to it that the preview cannot follow fails here.
  const real = readFileSync(new URL("../src/public-arcade/free-play.ts", import.meta.url), "utf8");
  const changed = withFreeSeconds(real, 20);
  assert.match(changed, /FREE_PLAY_SECONDS(?:: number)? = 20;/);
  assert.ok(changed.includes(`freePlayWords = "${freePlayWords}";`), "the pages' words stay the real ones");
  assert.throws(() => withFreeSeconds("export const FREE = 1;", 20), /has changed/);

  const root = mkdtempSync(join(tmpdir(), "arcade-preview-"));
  const game = join(root, "arcade/games/unlisted");
  mkdirSync(game, { recursive: true });
  writeFileSync(join(game, "game.json"), JSON.stringify({ id: "unlisted", stage: "internal" }));
  changeCopy(root, { shelf: "public", freeSeconds: null });
  const read = () => JSON.parse(readFileSync(join(game, "game.json"), "utf8"));
  assert.equal(read().public, undefined);
  changeCopy(root, { shelf: "all", freeSeconds: null });
  assert.deepEqual(read(), { id: "unlisted", stage: "internal", public: true });
});

const day = "2026-12-22";

test("with rotating lines, a new one each minute of play, once, and none at the end", () => {
  const schedule = SCHEDULES.eachMinute;
  const every = schedule.line.everySeconds;
  // Second by second, as the game's clock runs.
  const due: [number, string][] = [];
  for (let at = 0; at < schedule.stopAtSeconds; at++) {
    const line = lineDue(schedule, at, at + 1, day, true);
    if (line) due.push([at + 1, line.way]);
  }
  assert.deepEqual(
    due,
    ["account", "plans", "funds", "study", "account", "plans", "funds", "study", "account"].map(
      (way, i) => [(i + 1) * every, way],
    ),
  );
  assert.equal(lineDue(schedule, null, 0, day, true), null, "a game opens with none");
  // Play another tab added is not asked about minute by minute: the latest.
  assert.equal(lineDue(schedule, every - 1, 3 * every + 1, day, true)?.way, "funds");
  // A game opened later in the day waits for the next minute.
  assert.equal(lineDue(schedule, every + 10, every + 11, day, true), null);
});

test("with a standing line, one as a game opens and no other, true where it is said", () => {
  const schedule = SCHEDULES.quiet;
  assert.equal(lineDue(schedule, null, 0, day, true)?.id, "account-earns");
  assert.ok(!lineDue(schedule, null, 0, day, false)?.earns);
  for (let at = 0; at < schedule.stopAtSeconds; at++)
    assert.equal(lineDue(schedule, at, at + 1, day, true), null);
});

test("every schedule pauses before it stops, and the one in use is one of them", () => {
  assert.ok(Object.values(SCHEDULES).some((one) => one === SCHEDULE));
  for (const one of Object.values(SCHEDULES))
    assert.ok(one.pauseAtSeconds > 0 && one.pauseAtSeconds < one.stopAtSeconds);
});

test("a way's wordings take turns, and only true ones are said", () => {
  for (const { way, lines } of BAR_ASKS) {
    assert.ok(lines.length > 1, "more than one wording");
    assert.notEqual(rotatingAsk([way], 1, day, false).id, rotatingAsk([way], 2, day, false).id);
    // Every wording is the first of its kind on some day.
    const first = new Set(
      ["2026-12-22", "2026-12-23", "2026-12-24"].map((on) => rotatingAsk([way], 1, on, true).id),
    );
    assert.equal(first.size, lines.length);
    // Earned play is promised only where an account earns it.
    for (let nth = 1; nth < 10; nth++) assert.ok(!rotatingAsk([way], nth, day, false).earns);
    // AMP is free to those in the study, and to no one else.
    if (way === "study")
      for (const line of lines) assert.match(line.text, /learners .*\bstudy\b/, line.id);
    for (const line of lines)
      assert.ok(line.text.length <= 53, `${line.id}: ${line.text.length} characters beside its link`);
  }
});

test("each ask has a name of its own the table takes, and an address on every page", () => {
  assert.equal(new Set(ASKS).size, ASKS.length);
  for (const ask of ASKS) assert.match(ask, /^[a-z-]{1,40}$/);
  assert.ok(barAskIds.every((id) => ASKS.includes(id)));
  for (const { way } of [...BAR_ASKS, ...LIMIT_WAYS]) {
    if (way === "account" || way === "sign-in") continue;
    const { href } = WAYS.find((entry) => entry.way === way)!;
    for (const [page, html] of documents)
      assert.ok(html.includes(`href="${href}${FROM_GAMES}" data-arcade-way="${way}"`), `${page}: ${way}`);
  }
  // The bar asks a grown-up to buy, so no page says it is free of ads.
  for (const [page, html] of documents) assert.doesNotMatch(html, /no ads/i, page);
});

test("every link out of the arcade says where it came from, and none within it does", () => {
  for (const [page, html] of documents) {
    const links = [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map(([, href]) => href!);
    const out = links.filter((href) => !/^(?:#main$|\/games(?:\/|$))/.test(href));
    assert.ok(out.length >= 12, `${page}: ${out.length} links out`);
    for (const href of out) assert.ok(href.endsWith(FROM_GAMES), `${page}: ${href}`);
    assert.ok(links.some((href) => href === "/games") || page === hubPage.path);
  }
});

test("each page is whole without JavaScript: its words, its title, its picture, its link home", () => {
  assert.equal(documents.size, publicGames.length + 2);
  assert.ok(!documents.has("/games/hello"), "the sample is on no page");
  const titles = new Set<string>();
  for (const page of arcadePages()) {
    const html = documents.get(page.path)!;
    const text = html
      .replace(/<head>[\s\S]*?<\/head>/, "")
      .replace(/<script[\s\S]*?<\/script>|<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    assert.ok(text.length >= 600, `${page.path}: ${text.length} characters`);
    assert.equal(html.match(/<h1[ >]/g)?.length, 1, page.path);
    assert.ok(page.description.length >= 70 && page.description.length <= 170, `${page.path}: a description of ${page.description.length}`);
    const title = /<title>([^<]*)</.exec(html)![1]!;
    assert.ok(!titles.has(title), title);
    titles.add(title);
    assert.ok(html.includes(`<link rel="canonical" href="https://amp.corpora.inc${page.path}"`));
    assert.match(html, /<meta property="og:image" content="https:\/\/amp\.corpora\.inc\/assets\/[^"]+\.webp"/);
    const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]!);
    assert.equal(data["@graph"][0].url, `https://amp.corpora.inc${page.path}`);
    assert.ok(!/\?[a-z]+=/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "no query string");
  }
  for (const page of [avatarPage, ...arcadePages().filter((page) => page !== hubPage)])
    assert.ok(documents.get(hubPage.path)!.includes(`href="${page.path}"`), page.path);
});

test("a page directed to children loads only AMP's own files, and nothing on it can be typed into", async () => {
  // 16 CFR 312.2 ("Personal information": a persistent identifier) and 312.5(a).
  const script = await libraryScript("src/web/arcade-entry.ts");
  // Nor the library's events, which carry a visitor id (library/collect.ts).
  assert.doesNotMatch(script, /\/api\/v1\/|library_video/);
  assertChildDirected(documents, [
    ["arcade.js", script],
    ["library-gate.js", await libraryScript("src/web/library-gate.ts")],
  ]);
  // The check itself: each of these is refused.
  const page = documents.get(hubPage.path)!;
  const added = (markup: string) => foreignInDocument(page.replace("</head>", `${markup}</head>`));
  assert.deepEqual(added(""), []);
  for (const tag of [
    '<script async src="https://www.googletagmanager.com/gtag/js"></script>',
    '<script src="//connect.facebook.net/en_US/fbevents.js"></script>',
    "<script>gtag('config','G-1')</script>",
    '<img src="https://www.facebook.com/tr?id=1" alt="">',
    '<iframe src="https://www.youtube.com/embed/x"></iframe>',
    '<link rel="preconnect" href="https://fonts.gstatic.com">',
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2">',
    '<input name="email">',
  ])
    assert.equal(added(tag).length, 1, tag);
  assert.deepEqual(foreignInCode('import("https://cdn.example.com/x.js")'), ["names cdn.example.com"]);
  // The pages' script is not the site's: it loads no analytics code of ours.
  const entry = readFileSync("src/web/arcade-entry.ts", "utf8");
  assert.doesNotMatch(entry, /collect|analytics\/|library-entry/);
});

test("each page links the notice of what is collected from children", () => {
  // The site's request log holds the visitor's address, for running and
  // protecting the site: no consent is asked for that (16 CFR 312.5(c)(7)),
  // but the notice must be linked from where children land (312.4(d)).
  for (const [page, html] of documents)
    assert.match(
      html.slice(html.indexOf("<main"), html.indexOf("</main>")),
      /<a [^>]*href="https:\/\/corpora\.inc\/legal\/privacy\/#from-games">Privacy (?:&amp;|&#x26;) children’s data<\/a>/,
      page,
    );
});

test("the server's own policy keeps every other site off an arcade page", () => {
  const policies = arcadePageHeaders()["Content-Security-Policy"]!;
  assert.equal(policies.length, 2, "the site's, and the stricter one");
  const strict = policies[1]!;
  assert.match(strict, /default-src 'self'/);
  assert.doesNotMatch(strict, /https?:|\*|unsafe-eval/);
  assert.doesNotMatch(/script-src ([^;]*)/.exec(strict)![1]!, /unsafe-inline/);
});

// ─── The server ──────────────────────────────────────────────────────────────

const refuse = async () => {
  throw new ApiError(401, "Sign in to continue");
};
const made = () =>
  writeTestShelf([
    testManifest("open-canyon", { public: true }),
    testManifest("house-canyon"),
    testManifest("sample-canyon", { stage: "sample", public: true }),
  ]);

test("off, the server answers none of it; on, it plays the web's games and no other", async () => {
  const files = made();
  try {
    const shelf = await loadShelf(directoryFiles(files.directory));
    const server = (publicArcade: boolean) =>
      buildApp({
        repository: {} as Repository,
        authenticate: refuse,
        ...(publicArcade ? { publicArcade: { shelf, origins: [], earns: false } } : {}),
      });
    const entry = (id: string) => `${GAME_FILES}/${id}/${files.hashes[id]}/index.html`;

    const off = server(false);
    for (const url of [SHELF_PATH, entry("open-canyon")])
      assert.equal((await off.inject({ url })).statusCode, 404, url);
    assert.equal(
      (await off.inject({ method: "POST", url: COUNTS_PATH, payload: { page: "games", what: "opened" } })).statusCode,
      404,
    );
    await off.close();

    const on = server(true);
    const reply = await on.inject({ url: SHELF_PATH });
    assert.equal(reply.statusCode, 200);
    assert.equal(reply.headers["set-cookie"], undefined);
    const { games, earns } = reply.json<PublicShelf>();
    assert.equal(earns, false);
    assert.deepEqual(games.map((game) => (game.manifest as { id: string }).id), ["open-canyon"]);
    assert.equal(games[0]!.entry, entry("open-canyon"));
    const played = await on.inject({ url: entry("open-canyon") });
    assert.equal(played.statusCode, 200);
    assert.match(String(played.headers["content-security-policy"]), /sandbox/);
    // Rewards are off here: a game that is not the web's stays unserved.
    assert.equal((await on.inject({ url: entry("house-canyon") })).statusCode, 404);
    await on.close();
  } finally {
    files.remove();
  }
});

test("the public arcade alone loads the shelf, and lists no game for the meter", async () => {
  const files = made();
  const env = { AMP_ARCADE_SHELF: files.directory };
  try {
    assert.equal(await arcadeShelf(env, undefined, false), undefined);
    assert.equal((await arcadeShelf(env, undefined, true))?.games.length, 2);
  } finally {
    files.remove();
  }
});

test("a game's file is read once, however many visitors ask for it", async () => {
  let reads = 0;
  const files = rememberedFiles({
    read: async () => {
      reads++;
      return Buffer.from("game");
    },
  } as unknown as Parameters<typeof rememberedFiles>[0]);
  const path = `open-canyon/${"a".repeat(20)}/index.html`;
  const all = await Promise.all(Array.from({ length: 50 }, () => files.read(path)));
  assert.equal(all.length, 50);
  assert.equal(reads, 1);
});
