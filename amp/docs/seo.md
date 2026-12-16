# Search engines and AI crawlers

Every public AMP page reads without JavaScript. GPTBot, ClaudeBot,
PerplexityBot and most AI crawlers never run the app. Googlebot does run it,
but later and less often. So each public document carries the page's own
words, headings, links and pictures in its HTML, along with its title,
description, canonical address, share tags and structured data.

People never see this copy. A browser running the app paints the loading wave
and then the page, exactly as before.

## How each kind of page gets its words

| Pages | Built by | Words |
| --- | --- | --- |
| `/pathways/<skill>`, `/films/<slug>` | `scripts/build-library.tsx` | Whole documents. They load no app. |
| `/worksheets`, `/worksheets/<grade>`, `/math-placement-test`, `/math-ai`, `/learn-algebra` | `scripts/build-library.tsx` (`src/library/search-page.tsx`) | Whole library documents ([Search pages](#search-pages)). |
| `/pathways` | `scripts/build-public-pathways.ts` | A skill list inside `#root`, hidden by `@media (scripting: enabled)`. |
| `/research`, `/versus`, `/versus/<slug>` | `scripts/build-public-documents.ts` | Written from the page's own data (`src/research/static-document.ts`, `src/versus/static-document.ts`). |
| `/`, `/schools`, `/schools/scope-and-sequence`, `/schools/trust`, `/schools/study`, `/research/pilot` | `scripts/build-prerender.ts`, then `build-home-document.ts` and `build-public-documents.ts` | The screens themselves, rendered at build time (`src/web/prerender.tsx`). |

### Prerendered screens

`scripts/build-prerender.ts` bundles `src/web/prerender.tsx` with
`vite build --ssr` into `artifacts/prerender/`. The bundle uses the browser
build's CSS module names and hashed asset names. Each page then renders with
`renderToStaticMarkup`:

- as a signed-out visitor's first paint, inside a jsdom window at the page's
  own address (`scripts/lib/prerender-window.ts`);
- with the data its route loads (`curriculumSummary()`, `scopeAndSequence()`),
  computed by the same functions the API answers with;
- with no prices. Prices come from the live API, and the build has none, so
  the pitch shows its "Get started" layout.

The build fails when a page renders anything but one `h1`, renders a script,
or names an `/assets/` file the browser build doesn't have. A copy edit to a
screen reaches its static words on the next build, with nothing else to
change.

### Where the words sit (`scripts/lib/static-words.ts`)

- After `#root`, never inside it. `#root` keeps the loading wave as its only
  child, so the entry guard (`public/entry-guard.js`) can still replace it.
- Hidden by a `<style>` in the head, before the first paint. They are never
  marked with the `hidden` attribute, because text extractors that crawlers
  use (Mozilla Readability among them) drop hidden elements. Those extractors
  don't read stylesheets.
- Removed by the document runtime when the app starts
  (`src/web/app/document-runtime.ts`). The live page never holds a second copy
  of its ids, and Googlebot's rendered page is the app alone.
- Shown by `<noscript>` when JavaScript is off. The prerendered screens'
  stylesheets load inside the same `<noscript>`, so the page looks like the
  screen. A browser running the app never fetches them.

Why not hydrate? `/` chooses between the pitch and the app only after it checks
the session. If the pitch were painted ahead of that check, a signed-in visitor
would see it flash. A hidden copy gives crawlers every word and changes nothing
for people.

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
| `/math-placement-test`, `/math-ai`, `/learn-algebra` | `WebPage`, `BreadcrumbList` |

## Sitemap and robots

- `/sitemap.xml` is an index. `/sitemap-pages.xml` lists every public page
  (`src/library/sitemap.ts`).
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
  - no robots.txt rule that shuts it out.
- Against a served site: `npm run check:public-documents -- --origin https://amp.corpora.inc`.
  This adds three checks: a missing page is a 404, `/sign-in` says noindex,
  and `/schools/` names `/schools`.
- `tests/public-documents.test.ts`: static-word placement, sitemap dates and
  structured data. `src/library/__tests__/sitemap.test.ts`: robots.txt keeps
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
- CLS: the static words are `display: none` before the first paint and are
  removed before the app renders, so nothing moves.

## Adding a public page

1. Add its route head (title and description) to `src/analytics/page-titles.ts`
   and `src/web/app/route-head.ts`, and its path to `publicDocumentPaths`
   (`src/web/app/document-index.ts`) and `SITE_PAGES` (`src/library/sitemap.ts`).
2. Prerender its screen: add a case to `src/web/prerender.tsx`. Or write its
   static words from its data, as `/research` does. `build-public-documents.ts`
   refuses a public document without words.
3. Add its breadcrumb trail to `scripts/lib/structured-data.ts`, and its nginx
   location if it needs one.
4. `npm run build` checks the result.

## Search pages

Pages for searches that lead people to try AMP: the converting search terms in
the 2026-12-14 paid-media read (generic learn-and-practice searches such as
"6th grade math worksheets", "free math test", "math ai" and "how to learn
algebra"), and the worksheet searches below. `src/library/search-pages.ts`
owns their addresses, titles and descriptions; `src/library/search-page.tsx`
renders them; `scripts/build-library.tsx` writes them with the library's
shell, stylesheet and script. They are in `/sitemap-pages.xml` after the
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
- nginx serves `/worksheets/<grade>` with or without a trailing slash, and an
  unknown grade is a 404.

Still open: skill-level worksheet searches ("adding fractions worksheet",
"long division worksheet", "pythagorean theorem worksheet"). Each skill
already has `/pathways/<skill>` with a lesson, worked examples and problems
with answers.
