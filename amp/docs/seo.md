# Search engines and AI crawlers

Every public AMP page reads without JavaScript. GPTBot, ClaudeBot,
PerplexityBot and most AI crawlers never run the app. Googlebot does run it,
but later and less often. So each public document carries the page's own
words, headings, links and pictures in its HTML, along with its title,
description, canonical address, share tags and structured data.

On `/` people never see this copy: a browser running the app paints the
loading wave and then the page. On the school, research and comparison pages
the copy is the prerendered screen itself, and it is a signed-out reader's
first paint (see "First paint" below).

## How each kind of page gets its words

| Pages | Built by | Words |
| --- | --- | --- |
| `/pathways/<skill>`, `/films/<slug>` | `scripts/build-library.tsx` | Whole documents. They load no app. |
| `/worksheets`, `/worksheets/<grade>`, `/math-placement-test`, `/math-ai`, `/learn-algebra` | `scripts/build-library.tsx` (`src/library/search-page.tsx`) | Whole library documents ([Search pages](#search-pages)). |
| `/pathways` | `scripts/build-public-pathways.ts` | A skill list inside `#root`, hidden by `@media (scripting: enabled)`. |
| `/`, `/schools`, `/schools/scope-and-sequence`, `/schools/trust`, `/schools/study`, `/research`, `/research/pilot`, `/versus`, `/versus/<slug>` | `scripts/build-prerender.ts`, then `build-home-document.ts` and `build-public-documents.ts` | The screens themselves, rendered at build time (`src/web/prerender.tsx`). `/research` adds the report's abstract, which its screen shows only as a card, as words for readers alone. |

### Prerendered screens

`scripts/build-prerender.ts` bundles `src/web/prerender.tsx` with
`vite build --ssr` into `artifacts/prerender/`. The bundle uses the browser
build's CSS module names and hashed asset names. Each page then renders with
`renderToStaticMarkup`:

- as a signed-out visitor's first paint, inside a jsdom window at the page's
  own address (`scripts/lib/prerender-window.ts`);
- with the data its route loads (`curriculumSummary()`, `scopeAndSequence()`,
  a comparison's file), computed by the same functions the API answers with;
- with no prices. Prices come from the live API, and the build has none, so
  the pitch shows its "Get started" layout.

The build fails when a page renders anything but one `h1`, renders a script,
or names an `/assets/` file the browser build doesn't have. A comparison's
copy must carry its sections in order, every source its citations link to,
its research links, the address for corrections, its date and its related
comparisons; the hub every comparison; `/research` every component at its
address (`scripts/lib/comparison-copy.ts`). A copy edit to a
screen reaches its static words on the next build, with nothing else to
change.

### Where the words sit (`scripts/lib/static-words.ts`)

- After `#root`, never inside it. `#root` keeps the loading wave as its only
  child, so the entry guard (`public/entry-guard.js`) can still replace it.
- Never marked with the `hidden` attribute, because text extractors that
  crawlers use (Mozilla Readability among them) drop hidden elements. Those
  extractors don't read stylesheets.
- On `/`: hidden by a `<style>` in the head and removed by the document
  runtime when the app starts (`src/web/app/document-runtime.ts`). `/`
  chooses between the pitch and the app only after it checks the session, so
  a painted pitch would flash for a signed-in visitor. Shown by `<noscript>`
  with its stylesheets when JavaScript is off.
- On every other prerendered page: the first paint, below.

## First paint

The school, research and comparison pages paint their prerendered screen
before any of the app's code runs. Before, they painted nothing but the wave
until the app's ~300 KB entry had loaded and run: on a throttled phone
that was 4 to 5 seconds of wave on `/schools`.

How it works:

1. The document links the screen's own stylesheets, in the order the app's
   router loads them (`routeSheets`, from Vite's manifest), so the copy is
   styled exactly as the screen is. The build refuses a copy whose markup
   uses a stylesheet the route doesn't load.
2. A blocking gate in the head (`src/web/static-paint-gate.ts`, 0.8 KB
   budget) sets `html[data-static-paint]` before the first paint. `on`
   shows the copy as an opaque layer over `#root`. It is `off` for anyone
   whose first screen may differ from the signed-out one
   (`src/web/static-paint-rule.ts`): signed in on this browser (the session
   hint or a school sign-in's cookie), a student's device, anything kept that
   a page shows (a visit, a study draft, a pilot application, a payment's
   return), an address the app acts on as it starts, or storage it can't
   read. Off, the page loads exactly as before.
3. The app boots as before, under the copy: the same routes, the same events.
   Under the copy the router reads the session (and a signed-in account)
   before the first screen, and keeps the scroll where the reader has it.
4. On the app's first rendered screen with no full-screen wave left, the copy
   is removed in the same task (`src/web/app/static-paint.ts`): no frame shows
   neither, nothing fades in, nothing moves.

Measured 2026-12-16 with Playwright Chromium at 390 px, 4× CPU slowdown,
150 ms latency and 1.6 Mbps, cache off, median of 5 runs, on a build of
`main` and of this change served with gzip as nginx serves them. "Heading" is
when the page's `h1` is first visible; LCP is Chrome's (none is recorded on
`main`'s comparison pages, whose screen fades in).

| Page | Heading before | Heading after | LCP before | LCP after |
| --- | ---: | ---: | ---: | ---: |
| `/schools` | 4,760 ms | 892 ms | 4,872 ms | 920 ms |
| `/research` | 4,978 ms | 1,205 ms | 5,320 ms | 1,240 ms |
| `/versus/ixl` | 4,825 ms | 953 ms | none | 1,000 ms |
| `/` (unchanged) | 2,125 ms | 2,126 ms | none | none |

In the copy, forms are inert (`<div role="presentation" inert>`, the form's
own class kept) and their buttons send nothing, so nothing is typed before
the app can keep it. A tap on a link or button is held by the gate and made
by the app on its own screen when the copy leaves: the same navigation, the
same events, the visit's campaign labels kept. Links to other sites, in-page
anchors and clicks that open a new tab go at once. Keyboard focus moves to
the screen's own control. Without JavaScript, `<noscript>` shows the copy in
the flow and hides `#root`.

## Head

- Titles and descriptions: `src/analytics/page-titles.ts` and
  `src/web/app/route-head.ts` for the site's pages, `src/library/catalog.ts`
  for the library. They are unique across the site, enforced by the build. A
  description runs from 70 to 150 characters. `DESCRIPTION_MIN` lengthens a
  film page's description when its transcript opens too briefly.
- Canonical: `https://amp.corpora.inc<path>`, with no query and no trailing
  slash. `/schools/` and `/schools?x=1` serve the same document, so they name
  the same canonical. There is no redirect.
- Share cards: 1200×630 for every public page (`scripts/build-share-cards.ts`).
- `hreflang`: none. AMP is English only.

## Structured data

Only what the page itself says. No ratings, reviews or prices.

| Page | Types |
| --- | --- |
| `/` | `Organization` (Corpora Inc), `WebSite`, `WebApplication` (`scripts/lib/structured-data.ts`) |
| `/schools`, `/schools/*`, `/research/pilot` | `BreadcrumbList` |
| `/research` | `ScholarlyArticle`, `BreadcrumbList` |
| `/versus` | `BreadcrumbList` |
| `/versus/<slug>` | `FAQPage`, `BreadcrumbList` |
| `/pathways/<skill>`, `/films/<slug>` | `LearningResource`, `BreadcrumbList` |
| `/worksheets/<grade>` | `LearningResource` (its skills' lessons as parts), `BreadcrumbList` |
| `/worksheets` | `CollectionPage`, `BreadcrumbList` |
| `/films` | `CollectionPage` (its films as an `ItemList`), `BreadcrumbList` |
| `/math-placement-test`, `/math-ai`, `/learn-algebra` | `WebPage`, `BreadcrumbList` |

## Sitemap and robots

- `/sitemap.xml` lists every public page (`src/library/sitemap.ts`). It is the
  list itself, not an index of one file: a crawler that reads the index does
  not always go on to the file. The list's address until 2026-12-21,
  `/sitemap-pages.xml`, still answers with it. Neither is cached, so a
  release's new pages are listed as it goes live.
- `<lastmod>` is the date a page's words last changed, not the date of the last
  build. Search engines trust a lastmod only while it stays accurate.
  `scripts/sitemap-dates.mjs digest` records a digest of each page's title,
  description and text, never its hashed file names. The Dockerfile's
  `web-assets` stage then runs `sitemap-dates.mjs date`. A page keeps the
  previous web image's date (`/usr/share/amp-web/page-dates.json`, carried
  like `releases.json`) while its digest is unchanged. A new or changed page
  gets `BUILT_AT`. A local build dates every page now.
- `/robots.txt` opens the site to every crawler, search engines and AI
  assistants alike. It disallows the signed-in screens (`PRIVATE_PREFIXES`),
  but never `/api/`: a crawler that renders a public page has to fetch what
  that page reads. It also never disallows a screen a public page links to
  (sign-in, sign-up, try it, starting a class). Those screens send `noindex`
  themselves, and a crawler shut out of them could never read it.

## Status codes and duplicates (`docker/nginx.conf`)

- An unknown address, skill, film or comparison returns `404` with the
  `404.html` page and `X-Robots-Tag: noindex`.
- App screens return the shell with `X-Robots-Tag: noindex, follow`, and so
  does `/index.html`.
- Library, skill map, school, research and comparison documents answer with or
  without a trailing slash. Their canonical is the address without one.

## Checks

- `npm run build` ends with `scripts/check-public-documents.ts`. For every page
  in the sitemap it checks:
  - status 200;
  - one unique title and one unique description of at least 70 characters;
  - its own canonical, and no `noindex`;
  - Open Graph and Twitter tags;
  - structured data that parses;
  - exactly one `h1` and at least 600 characters of text without JavaScript;
  - static words not marked hidden;
  - a sitemap `lastmod`;
  - a way to it from `/` by links;
  - no robots.txt rule that shuts it out.
- Against a served site: `npm run check:public-documents -- --origin https://amp.corpora.inc`.
  This adds three checks: a missing page is a 404, `/sign-in` says noindex,
  and `/schools/` names `/schools`.
- `tests/public-documents.test.ts`: static-word placement, the painted copy,
  sitemap dates and structured data. `tests/static-paint.test.ts`: who gets
  the copy, and how it leaves. `src/library/__tests__/sitemap.test.ts`: robots.txt keeps
  every public page open and the signed-in screens closed.

## Routes, raw HTML without JavaScript

Text is the characters of text in the body with scripts, styles and markup
removed, as a crawler that doesn't run JavaScript reads it. "Before" is
production on 2026-12-15, before this change; "after" is this change's build.

| Route | Before | After | h1 before → after | In sitemap | Structured data after |
| --- | ---: | ---: | --- | --- | --- |
| `/` | 0 | 2,089 | 0 → 1 | yes | Organization, WebSite, WebApplication |
| `/schools` | 0 | 4,125 | 0 → 1 | yes | BreadcrumbList |
| `/schools/scope-and-sequence` | 0 | 41,198 | 0 → 1 | yes | BreadcrumbList |
| `/schools/trust` | 0 | 9,136 | 0 → 1 | yes | BreadcrumbList |
| `/schools/study` | 0 | 1,016 | 0 → 1 | yes | BreadcrumbList |
| `/research` | 5,536 | 5,584 | 1 → 1 | yes | ScholarlyArticle, BreadcrumbList |
| `/research/pilot` | 0 | 1,207 | 0 → 1 | yes | BreadcrumbList |
| `/pathways` | 10,688 | 10,692 | 1 → 1 | yes | none |
| `/pathways/<skill>` (336) | 5,049–95,632 | 5,115–95,709 | 1 → 1 | yes | LearningResource, BreadcrumbList |
| `/films/<slug>` (298) | 2,053–12,282 | 2,053–12,297 | 1 → 1 | yes | LearningResource, BreadcrumbList |
| `/versus` | 11,870 | 11,870 | 1 → 1 | yes | BreadcrumbList |
| `/versus/<slug>` (67) | 8,347–13,587 | 8,355–13,607 | 1 → 1 | yes | FAQPage, BreadcrumbList |
| `/sign-in`, `/sign-up`, `/try-it`, `/try`, `/start`, `/lessons`, `/books`, `/invoice/*`, `/purchase/*` | 0 | 0 | app shell | no, `noindex` header | none |
| `/me`, `/family`, `/account`, `/school/*`, other signed-in screens | 0 | 0 | app shell | no, `noindex` header and robots.txt | none |
| unknown address | 404 | 404 | 1 | no, `noindex` | none |

This change leaves the text of the library and comparison pages alone: all 701
read the same as a build of `main` without it. The small differences from
production are content merged since production's last web release. On 20 film
pages the description changed: they were under 70 characters and now say what
the film teaches.

Every sitemap page, before and after: status 200; its own canonical; Open
Graph image, title and description; Twitter card; unique title and
description. The trailing-slash and query variants name the bare canonical.

`/schools/study` and `/research/pilot` are mostly application forms. Their
words are the form's labels and the study's terms.

## Core Web Vitals

- LCP: `/` preloads the showcase's first picture in the theme and width the
  `<picture>` will choose (`build-home-document.ts`). The static words add
  about 3 KB of gzip to `home.html` and none to the scripts it runs. They never
  paint, so they can't become the LCP element.
- Fonts: a document preloads KaTeX's fonts only when its first screen shows
  math. The app's shell (`index.html`, for problem screens) keeps its three
  preloads. `/`, the school, research and comparison pages and the skill map
  drop them (`scripts/lib/math-font-preloads.ts`). A lesson page preloads them
  only when a formula can be in its first screen: in its opening or "On this
  page", or in its lesson when it has no film (`SkillFirstScreen` in
  `src/library/skill-page.tsx`); 55 of 336 lesson pages do, against 332
  before. The app still starts the fonts as it boots on every screen but the
  pitch (`src/web/app/preload-math-fonts.ts`), and KaTeX's stylesheet loads
  any face its text uses, so pages look the same.
- CLS: on `/` the static words are `display: none` before the first paint and
  are removed before the app renders. Elsewhere the copy and the app's screen
  are the same markup with the same styles, swapped in one task: nothing
  moves.

## Adding a public page

1. Add its route head (title and description) to `src/analytics/page-titles.ts`
   and `src/web/app/route-head.ts`, and its path to `publicDocumentPaths`
   (`src/web/app/document-index.ts`) and `SITE_PAGES` (`src/library/sitemap.ts`).
2. Prerender its screen: add a case to `src/web/prerender.tsx`, and its route
   module to `screenModule` in `build-public-documents.ts`.
   `build-public-documents.ts` refuses a public document without words. If
   the screen shows anything kept in the browser, add its key to
   `src/web/lib/page-state-keys.ts`.
3. Add its breadcrumb trail to `scripts/lib/structured-data.ts`, and its nginx
   location if it needs one.
4. `npm run build` checks the result.

## The films' page

`/films` lists every lesson film by grade and area, as cards in the HTML
(`src/library/films-page.tsx`, written by `scripts/build-library.tsx`). It is
in `/sitemap.xml`. The library's header and footer, every watch page,
skill page with a film, grade's worksheet page and the home page link to it.
A search of it is `/films/find/<words>`, kept out of search engines
([deployment.md](deployment.md)).

## The public arcade

`/games`, a page for each game and `/games/avatar-maker`, only while the arcade
is on ([public-arcade.md](public-arcade.md)). `scripts/build-library.tsx` writes
them from `src/public-arcade/pages.tsx` and lists them in the sitemap; off, there
is no page and no address. They are directed to children: they load nothing from
another site, and nginx gives them a stricter policy.

## Search pages

Pages for searches that lead people to try AMP: the converting search terms in
the 2026-12-14 paid-media read (generic learn-and-practice searches such as
"6th grade math worksheets", "free math test", "math ai" and "how to learn
algebra"), and the worksheet searches below. `src/library/search-pages.ts`
owns their addresses, titles and descriptions; `src/library/search-page.tsx`
renders them; `scripts/build-library.tsx` writes them with the library's
shell, stylesheet and script. They are in `/sitemap.xml` after the
site's own pages.

| Page | Search | What it holds |
| --- | --- | --- |
| `/worksheets` | "math worksheets by grade", "free math worksheets" | Every grade's page; the five parts of a workbook (`sectionCopy` in `src/workbook/render.tsx`) |
| `/worksheets/kindergarten` … `/worksheets/8th-grade` | "kindergarten math worksheets" … "8th grade math worksheets", "6th grade math problems", "math practice 8th grade" | A sample workbook from the composer, with its answer key; the grade's skills by area, each linking its lesson; the grade's films |
| `/worksheets/algebra-1`, `geometry`, `algebra-2`, `precalculus` | "algebra 1 worksheets" … "precalculus worksheets", "algebra practice test" | The same, for the course |
| `/math-placement-test` | "free math placement test", "free math test" | How the free start works (`/try-it`), and one generated problem from each place to begin, with its worked answer |
| `/math-ai` | "math ai" | How AMP was built (with AI, checked by code), how it adapts, one worked problem |
| `/learn-algebra` | "how to learn algebra" | The algebra strand through Algebra 2 in prerequisite order, each skill linking its lesson; a worked first step; the films |

Rules every page keeps (`src/library/__tests__/search-pages.test.ts`):

- Its words come from AMP: the curriculum, the library's lessons and films,
  and problems from the real generator. A grade's sample is the workbook
  `composePublicEdition` (`src/workbook/public-edition.ts`, shared with
  `scripts/regenerate-free-workbooks.ts`) makes for a learner starting that
  grade, from fixed inputs (`SAMPLE_DATE`, `SAMPLE_SEED`), so a build changes
  a page's words only when AMP's content changes.
- Two grade pages share less than a quarter of their sentences.
- Workbooks are "infinite, personalized" (the pitch's own words). The search
  term may be in the title, `h1` and description; the page never calls AMP's
  product printable worksheets. No price, no other program's name, no reader
  assumed.
- The hand-off is the pitch's (`TryLink`, to `/try-it`), so a signed-in
  browser sees "Practice in AMP" and a student's device sees no ask.
- Events: `library_view` with kind `worksheet` (and its band), `hub` or
  `guide`; `library_pitch_*` with the same kind. Like every library page,
  a search page reads an ad's campaign labels and removes click identifiers
  from its address without keeping them (`src/library/collect.ts`); the
  landing pages that keep a click (docs/ad-click-attribution.md) are
  unchanged.
- A film's `library_video` rows are `play`, `complete` and `watched`:
  `watched` carries the seconds watched since the last such row and where in
  the film the viewer was, sent as the page is hidden or left and as the film
  ends or is closed (`src/library/watched.ts`). Their sum is the time watched;
  the last one is where a viewer stopped. `place` is `skill` or `film`, the
  page, or `app`: a film opened in the app with nobody signed in. A learner's
  own watching is in the learner's record, never here.
- nginx serves `/worksheets/<grade>` with or without a trailing slash, and an
  unknown grade is a 404.

Still open: skill-level worksheet searches ("adding fractions worksheet",
"long division worksheet", "pythagorean theorem worksheet"). Each skill
already has `/pathways/<skill>` with a lesson, worked examples and problems
with answers.
