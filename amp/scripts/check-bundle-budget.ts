/**
 * The first screens' code budget, checked at the end of `npm run build`.
 * Every visitor's phone downloads and runs an entry's code and stylesheets
 * before any screen: the app's (index.html, every route but `/`) or the
 * pitch's light entry (home.html, `/`). A signed-out visitor from an ad gets
 * the pitch, so its document must not spend bandwidth on anything the pitch
 * doesn't show. An entry's code is its script and every chunk the document
 * preloads for it.
 * Sizes are gzip, as served (docker/nginx.conf, level 6). Measured screens:
 * scripts/measure-first-screens.ts.
 *
 *     npx tsx scripts/check-bundle-budget.ts [dist-dir]
 *
 * Raise a limit only with a measurement that shows why; lower it when a
 * change makes room.
 */
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const KB = 1024;
const budget = {
  /** The app's entry code, which every screen but the pitch runs first
   * (2026-11-15: 288 KB, as three chunks: the app, what it shares with the
   * pitch's entry, and its start). 2026-11-17: main 289.2 KB; sign-up's
   * arrival (why a tab signs up, read on every arrival before any screen,
   * the one-hop clean-up of older sign-up addresses, and the analytics
   * title that reads it) adds 1.1 KB that must run first: 290.3 KB.
   * Later 2026-11-17: main 291.0 KB; a handed device's family icon in the
   * bar (it paints with the bar, so nothing moves) and in-frame waits as
   * overlays add 0.2 KB: 291.2 KB. The one validation pattern every form
   * uses (ui/Form, ui/field-validation: messages in the field's own line,
   * never the browser’s bubble) adds 0.2 KB: 291.4 KB.
   * 2026-11-21: main 291.7 KB (298,684 B). Two public routes must be in the
   * router before any screen: the pilot study's list (`/research/pilot`)
   * and the comparisons (`/versus/{-$slug}`: one route for the hub and
   * every page, its loader line, the path pattern the head and GA share,
   * and four chunk names, about 0.26 KB; their screens, words and head
   * writers load with the route). Together: 292.2 KB.
   * Live sessions add 1.3 KB that must run first, after everything that
   * could wait was moved out (Colorful, the raised hand, the cockpit, the
   * reports and every live loader load with their screens): the class and
   * family session routes, the slot for the bar's session action (it paints
   * with the bar, so nothing moves), and the slots for a student's look
   * and hand. The look this device remembers for a learner, put on before
   * their first paint so a Colorful learner never sees Calm first
   * (features/practice/look-ahead.ts), adds 0.5 KB. Whether the page is
   * being left (lib/page-leave.ts), known from the app's start so a live
   * screen that mounts late starts no request the browser will refuse,
   * adds 0.5 KB. Together, measured: 294.8 KB.
   * 2026-11-24: measured 296.5 KB. The 1.7 KB since is what must be known
   * before any screen: who this tab is (lib/student-device.ts: a child's
   * sign-in in another tab never changes it), a handed device's way back
   * to the screen and scroll the parent left, on every route
   * (lib/family-practice-history.ts), a learner's look asked for before
   * their first screen (features/practice/look-ahead.ts `lookFirst`; the
   * read itself is its own chunk), a layer
   * over a layer with one ✕ each (nav/layer-store.ts, nav/entities.ts),
   * and the math faces asked for before a problem paints
   * (app/preload-math-fonts.ts).
   * 2026-12-02: measured 296.9 KB on main (bd05f9422), 297.5 KB with the
   * asks to buy (docs/commerce-experience.md, "Asking"). The 0.6 KB is
   * what the first screen needs to know or route: the five ask and Plans
   * events' shapes the collector checks (0.13 KB), the account's program
   * and ask class in `/me`'s schema, the menu's Plans entry (who is on a
   * trial, and the screen Plans opens over), and Plans' route under its
   * three hosts. Plans, the cards, their words, store and prices load with
   * their screens.
   * Round qa/2026-12-02: measured 297.7 KB (304,832 B) with the first
   * result beside the asks. The 0.2 KB is the first result's four events'
   * shapes the collector checks and `/me`'s family-student flag; the
   * result's sheet, dots and workbook load with practice, and the asks'
   * card is its own chunk (features/ask/AskCard).
   * Round qa/2026-12-03: measured 299.1 KB (306,261 B), +1.4 KB: the twelve
   * new events' shapes (checkpoints, the visit, the school doors), the visit
   * this browser holds (features/try/visit-store.ts, read by "/start" to route
   * to "Who answered these?"), and the routes and titles of `/try-it`,
   * `/start/keep` and `/schools/study`; their screens load on their own.
   * r2-select-overlays: 306,330 to 306,405 B (the spread is the chunks'
   * hashed names in the preload lists), +43 to +118 B over the round's
   * 306,287 B: the one scrim's chunk in the lists of every layer that
   * dims, a popover kept open by a scroll inside it, and a layer's wait
   * left out of the page's arrival.
   * r3-walk-faults: 299.2 to 299.9 KB, +710 B: "Choose your plan" opens
   * over `/me` and over practice and closes back to them, so the router
   * holds their overlay routes (one builder for every host's), the frame
   * and the scroll rule read a pay overlay's address before any screen
   * (features/pay/overlay-path.ts, a leaf: the rest of features/pay/address
   * stays with pay), and the app screen keeps practice under the sheet. The
   * sheet and the pay screens load with the overlay.
   * 2026-12-06: 307,168 B on main (a68265435), 307,614 B (+446 B) with one
   * address, one page: `/pathways/<skill>` is only the lesson document, and
   * a skill open over your own map is a sheet in the map's history entry.
   * Opening and closing it is what every screen's layer links run
   * (nav/links.tsx `useLayers`), so the sheet's history steps
   * (nav/sheet-state.ts, out of the family screens' chunk) and the map's
   * sheet names (nav/map-sheet.ts) come first; the reader of a lesson
   * page's hand-off to the map loads only when one waits
   * (nav/map-arrival.ts).
   * 2026-12-12: 300.7 KB, +0.2 KB: joining the study (docs/research-join.md)
   * is part of `/me`'s contract (whether the account shares, since when),
   * the `research_join` event's steps, and sign-in's `return=research`,
   * all read before any screen. The page and its words load with it.
   * 2026-12-16: 308,141 B, 19 B over 300.9 KB: the request helper's hook for
   * an answer that shows as it is written (docs/ai-help.md). The reader
   * itself loads with the screens that use it.
   * 2026-12-16: 308,959 B, +818 B: a public page's static copy as its first
   * paint (docs/seo.md, "First paint"). The app takes the copy down on its
   * first screen, keeps the reader's scroll and focus, makes a tap held while
   * the copy was up, and knows the session before that screen.
   * 2026-12-16: 309,377 B, +418 B: Ask AMP's question mark in the family bar
   * (features/family/insights/Entry.tsx). It paints with the bar, so nothing
   * moves; the conversation loads with its own screen.
   * 2026-12-17: 309,534 B, +155 B: a lesson film opened by its address waits
   * for its title, so the page paints once under it (app/router.tsx
   * `filmArrival`), and the map leaves its title to the skill open over it.
   * 2026-12-17: 309,669 B, +126 B: on a screen with no math (sign-in, the
   * school, research and comparison pages) the math fonts start after the
   * page has loaded (app/preload-math-fonts.ts `startMathFontsFor`), so
   * up to 250 KB of faces no longer loads beside that screen's own files.
   * 2026-12-18: 310,514 B, +836 B over main's 309,678 B (ad4bcc5f1): rewards
   * (docs/rewards.md). The router must know before any screen the market's
   * three routes (hub, studio, arcade) with the one module that loads their
   * screens, the shell's pattern that gives them the plain bar, the family's
   * and the class's rewards report routes, Settings' check of the class's
   * experience read before it loads the rewards section, and the rule that
   * a route that found nothing keeps the not-found title. Every screen, its
   * loader and its words load with its route.
   * 2026-12-22: 310,608 B, +68 B over main's 310,540 B (aee955fb4), 12 B
   * over the limit: the `landing_view` event and `research_join`'s `stop`
   * step with the name of the question left open, in the one event
   * vocabulary (analytics/events.ts), and the signed-out landing that
   * sends `landing_view` once a tab (lib/SignedOutLanding.tsx).
   * 2026-12-22: 303.7 KB, about +0.4 KB: whether this tab came from the
   * children's games (lib/clean-arrival.ts, docs/public-arcade.md "Clean
   * arrival"). It is what keeps the Google tag and the visitor id off, so
   * it must run before either could start, and it puts the word on links to
   * corpora.inc.
   * 2026-12-24: 311,042 B, +132 B over main's 310,910 B (5d131904b), 46 B
   * over the limit: a menu button waits for a finger to lift, so a scroll
   * that begins on it opens nothing (ui/Menu.tsx, in the app's bar).
   * 2026-12-25: 311,074 B, 32 B over the limit: the row that says who is
   * left off standings and rewards is one part (classroom/LeaveOffRow.tsx),
   * so a chunk the entry's route lists name.
   * 2026-12-25: no code: the entry names the chunks' files, and a stylesheet
   * with a new hash (the market's bar) made it 5 B more than main, which was
   * at its limit to the byte. 32 B are for such names, never for code.
   * 2026-12-28: 311,184 B, +166 B over main's 311,018 B, 78 B over the
   * limit: `/me` says whether rewards are open to your own practice, and
   * `/account` has a loader, so its Rewards section is there from the first
   * frame (docs/rewards.md, "Your own rewards"). The section, its loader and
   * its words are in the settings' chunks. 18 B are for names.
   * 2026-12-28: 311,346 B, 144 B over the limit: a device handed to a child
   * straight into their games is known as that hand-over arriving, and a
   * parent taking it back is ended by the next navigation, both before any
   * screen (lib/family-practice-history.ts); a class's or a school's start
   * opens sign-up, not sign-in (app/sign-in-gate.ts); a school's new year is
   * read ahead only by who may start it (app/school-routes.tsx); and a page
   * asks for the math fonts once (app/preload-math-fonts.ts). 18 B are for names.
   * 2026-12-28: down to 308,690 B, 2.6 KB under the limit: what builds the new
   * address of a link nothing names any more loads when one is opened
   * (app/legacy-alias-hops.ts), and the ad-measurement notices load with
   * Privacy, not with `/me`'s contract (advertising/measurement-view.ts). The
   * limit comes down with it. */
  entryJs: 302 * KB,
  /** The pitch's light entry: React, the pitch and its measurement, no app
   * (2026-11-15: 152 KB). Round qa/2026-12-03: 159.9 KB (163,705 B), +1.4 KB
   * for "Try it free" and the visit it resumes. receipt-reimbursement-ready:
   * 163,848 B, 8 B over 160 KB: the guarantee's footnote says a purchase a
   * scholarship program reimbursed is refunded to that program
   * (features/billing/guarantee.ts `REIMBURSED_REFUND_RULE`).
   * 2026-12-12: 160.3 KB: the `research_join` event's steps, in the one
   * event vocabulary the pitch measures with (docs/research-join.md).
   * 2026-12-15: the library's `guide` page kind and the search pages'
   * kinds on `library_pitch_*`, in that same vocabulary (docs/seo.md,
   * "Search pages").
   * 2026-12-16: 164,272 B, 22 B over 160.4 KB: the request helper's hook for
   * an answer that shows as it is written.
   * 2026-12-16: 164,333 B, +61 B: the document runtime leaves a public
   * page's painted copy to the app (docs/seo.md, "First paint").
   * 2026-12-18: 164,333 B with practice's problem surface shared by a
   * second host (features/practice/PracticeProblem.tsx) and the arcade's
   * games wired to it: within 160.5 KB, so the budget stays.
   * 2026-12-22: +64 B: each of a class's screens has a page title of its
   * own (WCAG 2.4.2), made where every route's title is.
   * 2026-12-22: 164,445 B, +37 B over main's 164,408 B (aee955fb4), 29 B
   * over the limit: `landing_view` and `research_join`'s `stop` step in
   * that same vocabulary.
   * 2026-12-22: +64 B: the arcade's manifest reader learns the optional
   * `pilot` and `smallTargets` fields, and the host's messages that go
   * with them. CI measured 160.6 KB to one decimal, so at most 60 B over;
   * the line below now prints bytes, so the next entry can be exact.
   * 2026-12-22: about +0.4 KB: whether this tab came from the
   * children's games (lib/clean-arrival.ts), read before anything measures. */
  pitchJs: 160.5 * KB + 64 + 29 + 428 + 64,
  /** The global stylesheets, render-blocking everywhere (57 KB). */
  entryCss: 60 * KB,
  /** Pathways' own code; the 3D map (three.js) loads only when chosen. */
  pathwaysJs: 15 * KB,
  /** Practice's code beyond the entry: the app screen and the practice
   * workspace with everything they import (2026-11-15: 525 KB; 696 KB
   * while the coin and bill pictures were inside it). 2026-12-03: 533.2 KB
   * once the first result and the checkpoints became their own chunk
   * (features/level/first-result.ts `loadResultSheets`), asked for as the
   * answer that brings one is given. Round qa/2026-12-03: measured 533.6 KB
   * (546,355 B), with `/try-it` sharing the workspace's chunks, and the
   * same after main's lib/practice-starting.ts. The grown-up view
   * (round 2) stays under it: the dots' own stylesheet
   * (level/LevelDots.module.css) keeps the result sheets' class names out
   * of practice.
   * r2-select-overlays: the select opens an anchored list (a Radix
   * Popover; the old picker was a Radix Dialog that practice already
   * carried) with type-ahead and disabled choices, and the one scrim
   * (ui/scrim.ts): +2.9 KB over the round's 533.6 KB, then 534.9 KB once
   * the round's plan sheet left practice's imports.
   * r2-prism-choices: +1.6 KB, 533.1 KB measured on main after the walk's
   * faults (531.5 KB): figure-letter choices ("Prism A" … "Prism F") keep
   * the figure fitted beside their options before the first paint
   * (scene/fit.ts, lib/layout-measure.ts and the workspace's measuring),
   * where the answer moves (answer-sheet.ts), choices across one or two
   * rows (ChoiceList), and listing panels a figure did not draw
   * (FigurePanelChoice). Their sheet (LetterSheet, scene/fit-sheet.ts)
   * loads on its own as such a problem appears. */
  practiceJs: 535.1 * KB,
  /** The open library (src/library, scripts/build-library.tsx): its pages
   * load no app. Its script: the ask, the hand-off to `/try-it` and its
   * events, and a film's box until play (2026-12-05: 5.6 KB). */
  libraryJs: 8 * KB,
  /** The library's pre-paint gate, a blocking script in each page's head:
   * a refresh inside the map, and the ask's state (2026-12-05: 0.50 KB). */
  libraryGate: 0.5 * KB,
  /** The library's one stylesheet: tokens, figures, printed problems and
   * its own rules (2026-12-05: 6.2 KB). KaTeX's loads only with math.
   * 2026-12-17: 12.1 KB, the films' page (library/films-page.tsx). */
  libraryCss: 12.5 * KB,
  /** The public pages' pre-paint gate (src/web/static-paint-gate.ts), a
   * blocking script in the head of each school, research and comparison
   * document: whether its static copy is the first paint, and a tap held
   * for the app while it is. 2026-12-15: 741 B. */
  staticPaintGate: 0.8 * KB,
  /** The film player a library page loads when a visitor presses play
   * (web/library-film.ts: the app's live player, film/player.ts, with React,
   * KaTeX and the figures it draws), never before: 2026-12-05, 330.3 KB
   * (with the sliced build of #2708).
   * It replaces a video file: one 90 s film was a 2.6 MB MP4.
   * 2026-12-21: 331.6 KB, a highlight's own colour and hold (film/stage.ts);
   * 342.2 KB, the tape part (film/tape.ts and film/tape-view.ts); 3.2 KB more
   * for its columns; 349.3 KB, a grid's own cells, tint, dim and a search's
   * frame (film/cells.ts); 363.1 KB, solids that are cut, leaned, layered and
   * filled (film/solid.ts and film/solid-view.ts, 13.8 KB); 376.0 KB, matrices and
   * their arithmetic (film/matrix.ts and film/matrix-view.ts, 13.2 KB);
   * 387.0 KB, networks (film/network.ts and film/network-view.ts, 11.0 KB);
   * 392.9 KB, sentence cards (film/cards.ts and film/cards-view.ts, 5.9 KB);
   * 397.0 KB, paths, polar curves and circles through a point (film/param.ts, 4.1 KB);
   * 404.7 KB, sets and their members (film/sets.ts and film/sets-view.ts, 7.7 KB). */
  libraryFilmJs: 405.5 * KB,
  /** Its stylesheet (film.css, live.css): 2026-12-05, 5.4 KB;
   * 2026-12-21, 6.0 KB with the kit's new parts (matrices 0.15 KB, cards 0.2 KB,
   * sets 0.16 KB); 2026-12-22, 6.5 KB before captions and 6.7 KB with them (the
   * switch, the band under the picture and its two phone-on-its-side rules,
   * 0.2 KB). */
  libraryFilmCss: 6.8 * KB,
  /** The library's search script (web/library-search.ts: the search over
   * a page and the search screen, with its engine), loaded when a visitor
   * reaches for search, never before: 2026-12-08, 5.8 KB. */
  librarySearchJs: 8 * KB,
  /** Its index (library/search/build-index.ts: the pages, their words and
   * each word's nearest pages by meaning), fetched with it: 2026-12-08,
   * 121.3 KB, about 0.6 s on a 1.6 Mbit/s phone connection.
   * 2026-12-17: 130.2 KB, each film's picture for its result.
   * It holds every film's page, so it grows with the films, and a fixed
   * 134 KB stopped production's build: 2026-12-22, 141.1 KB with 419 films
   * (it was within 134 KB at 374, so a new film adds up to 0.2 KB: new
   * words, and their nearest pages). The limit is a base and a part per
   * film: 152.8 KB at 419 films. */
  librarySearchIndexBase: 69 * KB,
  librarySearchIndexEach: 0.2 * KB,
  /** A build with no embedding model (CI, most machines) writes that index
   * with words only, and it is smaller: 2026-12-22, 112.5 KB where
   * production's is 141.1 KB. Such a build is held to this share of the
   * limit, so the check fails here before it fails in production's build. */
  librarySearchIndexWordsOnly: 0.8,
  /** The films' own index, every word of their narration, loaded on `/films`
   * when a visitor searches: 2026-12-17, 121 KB for 314 films. It grows with
   * the films, so its limit is per film: 2026-12-22, 108.7 KB for 394 films
   * (0.28 KB a film; the newer films are one problem type each, and short). */
  librarySearchFilmsEach: 0.4 * KB,
  /** What the films say, word for word, loaded after that index: 2026-12-17,
   * 357 KB for 314 films. A search never waits for it. Per film too:
   * 2026-12-22, 403.7 KB for 394 films (1.02 KB a film). A fixed 400 KB
   * stopped a batch of new films from publishing. */
  librarySearchSaidEach: 1.2 * KB,
};

const dist = process.argv[2]
  ? new URL(`file://${process.argv[2].replace(/\/?$/, "/")}`)
  : new URL("../dist/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, dist));
const gz = (path: string) => gzipSync(read(path), { level: 6 }).length;
const home = read("home.html").toString();
const shell = read("index.html").toString();
/** A document's entry script and the modules it preloads. */
const code = (html: string) =>
  [
    ...html.matchAll(
      /<(?:script type="module"[^>]*src|link rel="modulepreload"[^>]*href)="\/(assets\/[^"]+\.js)"/g,
    ),
  ].map((match) => match[1]!);
const sheets = (html: string) =>
  [
    ...html.matchAll(
      /<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"/g,
    ),
  ].map((match) => match[1]!);
const entry = code(shell);
const css = sheets(shell);
const pitch = code(home);
if (!entry.length || !css.length || !pitch.length)
  throw new Error("check-bundle-budget: no entry in index.html or home.html");
const total = (files: string[]) =>
  files.reduce((sum, file) => sum + gz(file), 0);
const assets = readdirSync(new URL("assets/", dist));
const pathways = assets.find((name) => /^PathwaysScreen-.*\.js$/.test(name));
if (!pathways) throw new Error("check-bundle-budget: no PathwaysScreen chunk");

/** A chunk and every chunk it imports statically, as built. */
const closure = (file: string, seen = new Set<string>()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, next] of read(file)
    .toString()
    .matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g))
    closure(`assets/${next}`, seen);
  return seen;
};
const chunk = (pattern: RegExp) => {
  const name = assets.find((file) => pattern.test(file));
  if (!name) throw new Error(`check-bundle-budget: no chunk ${pattern}`);
  return `assets/${name}`;
};
const shared = new Set<string>();
for (const file of entry) closure(file, shared);
const practice = [
  ...new Set([
    ...closure(chunk(/^LegacyApp-.*\.js$/)),
    ...closure(chunk(/^PracticeWorkspace-.*\.js$/)),
  ]),
].filter((file) => !shared.has(file));

const failures: string[] = [];
const check = (name: string, size: number, limit: number) => {
  console.log(
    `${name}: ${(size / KB).toFixed(1)} KB gzip, ${size} B (budget ${limit / KB} KB, ${limit} B)`,
  );
  if (size > limit) failures.push(`${name} is over its budget`);
};
check("entry JS", total(entry), budget.entryJs);
check("pitch JS", total(pitch), budget.pitchJs);
check("entry CSS", total(css), budget.entryCss);
check("Pathways JS", gz(`assets/${pathways}`), budget.pathwaysJs);
check(
  "practice JS",
  practice.reduce((sum, file) => sum + gz(file), 0),
  budget.practiceJs,
);
// The open library: what one of its pages links (a skill page; every page
// type links the same three).
const libraryPage = read("pathways/fraction-addition/index.html").toString();
const linked = (pattern: RegExp) => {
  const path = pattern.exec(libraryPage)?.[1];
  if (!path) throw new Error(`check-bundle-budget: no library file ${pattern}`);
  return path;
};
check(
  "library JS",
  gz(linked(/<script defer="" src="\/(assets\/library-[\w-]+\.js)"/)),
  budget.libraryJs,
);
check(
  "library gate",
  gz(linked(/<script src="\/(assets\/library-gate-[\w-]+\.js)"/)),
  budget.libraryGate,
);
// The public pages' pre-paint gate (docs/seo.md, "First paint").
const schoolsPage = read("schools/index.html").toString();
const gateFile =
  /<script src="\/(assets\/static-paint-gate-[\w-]+\.js)"><\/script>/.exec(
    schoolsPage,
  )?.[1];
if (!gateFile)
  throw new Error("check-bundle-budget: no static-paint gate on /schools");
check("public pages' gate", gz(gateFile), budget.staticPaintGate);
check(
  "library CSS",
  gz(linked(/<link rel="stylesheet" href="\/(assets\/library-[\w-]{8}\.css)"/)),
  budget.libraryCss,
);
// The film player: named by a page with a film, loaded on play.
const watchPage = read("films/count-objects/index.html").toString();
const named = (name: string) => {
  const path = new RegExp(
    `<meta name="${name}" content="/(assets/library-film-[\\w-]+\\.(?:js|css))"`,
  ).exec(watchPage)?.[1];
  if (!path) throw new Error(`check-bundle-budget: no ${name} on a watch page`);
  return path;
};
check(
  "library film player JS",
  gz(named("amp-film-player")),
  budget.libraryFilmJs,
);
check(
  "library film player CSS",
  gz(named("amp-film-css")),
  budget.libraryFilmCss,
);
// Search: named by every page, loaded when a visitor reaches for it.
const searchNamed = (name: string, extension: string) => {
  const path = new RegExp(
    `<meta name="${name}" content="/(assets/library-search-[\\w-]+\\.${extension})"`,
  ).exec(libraryPage)?.[1];
  if (!path)
    throw new Error(`check-bundle-budget: no ${name} on a library page`);
  return path;
};
check(
  "library search JS",
  gz(searchNamed("amp-find", "js")),
  budget.librarySearchJs,
);
// The films published: what holds every film has a limit that grows with them.
const films = new Set(
  Object.values(
    JSON.parse(
      readFileSync(
        new URL("../src/content/films/manifest.json", import.meta.url),
        "utf8",
      ),
    ) as Record<string, { id: string }>,
  ).map((film) => film.id),
).size;
const forFilms = (each: number, base = 0) =>
  Math.ceil((base + films * each) / KB) * KB;
{
  const index = searchNamed("amp-find-index", "json");
  // Stored as [counts, pages, weights] (library/search/wire.ts): no pages, no nearness by meaning.
  const near = (
    JSON.parse(read(index).toString()) as {
      near?: [unknown, { length: number }, unknown];
    }
  ).near;
  const semantic = !!near && near[1].length > 0;
  const limit = forFilms(
    budget.librarySearchIndexEach,
    budget.librarySearchIndexBase,
  );
  check(
    semantic ? "library search index" : "library search index (words only)",
    gz(index),
    semantic
      ? limit
      : Math.floor((limit * budget.librarySearchIndexWordsOnly) / KB) * KB,
  );
}
const filmsPage = read("films/index.html").toString();
const filmsIndex =
  /<meta name="amp-find-index" content="\/(assets\/library-search-films-[\w-]+\.json)"/.exec(
    filmsPage,
  )?.[1];
const filmsSaid =
  /<meta name="amp-find-said" content="\/(assets\/library-search-said-[\w-]+\.json)"/.exec(
    filmsPage,
  )?.[1];
if (!filmsIndex || !filmsSaid)
  failures.push("/films doesn't name its index and narration");
else {
  // Both hold every film, so their limits grow with the films published.
  check(
    "films search index",
    gz(filmsIndex),
    forFilms(budget.librarySearchFilmsEach),
  );
  check(
    "films narration",
    gz(filmsSaid),
    forFilms(budget.librarySearchSaidEach),
  );
}
if (/<(?:script|link)[^>]+library-search-/.test(libraryPage))
  failures.push("a library page loads search before it is asked for");
// A page never loads the player itself: only its name is in the document.
if (
  /<(?:script|link)[^>]+library-film-/.test(watchPage) ||
  /<(?:script|link)[^>]+library-film-/.test(libraryPage)
)
  failures.push("a library page loads the film player before play");
// A library page loads no app code, ever: its address is its page.
if (entry.some((file) => libraryPage.includes(`src="/${file}"`)))
  failures.push("a library page loads the app's entry");
// Coins and bills are files the browser caches (src/web/scene/money-art.ts),
// never pictures inside the code every deploy re-sends.
for (const file of assets.filter((name) => name.endsWith(".js")))
  if (
    /data:image\/(?:webp|svg\+xml);base64,/.test(
      read(`assets/${file}`).toString(),
    )
  )
    failures.push(`${file} embeds a picture as a data URL`);
// The signed-out pitch carries no app code it doesn't show: not the app's
// auth layer, nor the auth clients it wraps, nor the router (the pitch moves
// through features/pitch/nav.tsx). Each is recognized by a string only it
// contains; the app's entry, which does carry them, proves the strings
// still identify them in a build.
const authCode: [string, string][] = [
  ["src/web/auth.ts", "School sign out did not finish"],
  ["better-auth", "better-auth:focus-manager"],
  ["oidc-client-ts", '"oidc."'],
  ["@simplewebauthn/browser", "WebAuthn is not supported in this browser"],
  ["@tanstack/react-router", "__TSR_index"],
];
const pitchClosure = new Set<string>();
for (const file of pitch) closure(file, pitchClosure);
const appClosure = new Set<string>();
for (const file of entry) closure(file, appClosure);
const contains = (files: Set<string>, text: string) =>
  [...files].some((file) => read(file).toString().includes(text));
for (const [module, text] of authCode) {
  if (contains(pitchClosure, text))
    failures.push(`the pitch's code includes ${module}, which it never shows`);
}
// One of them must still be found where it belongs, or the check proves
// nothing (a string renamed away in a build).
if (!authCode.some(([, text]) => contains(appClosure, text)))
  failures.push("check-bundle-budget: no app code found in the app entry");
// The pitch shows no math and needs no math fonts.
if (/as="font"/.test(home))
  failures.push("the pitch document preloads fonts it doesn't show");
// The pitch asks for its two boot answers with the document.
for (const api of ["/api/v1/auth-config", "/api/auth/get-session"])
  if (!home.includes(`href="${api}"`))
    failures.push(`the pitch document doesn't preload ${api}`);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("Bundle budget met.");
