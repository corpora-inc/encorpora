import type { ReactNode } from "react";
import { VISIT_ANSWERS } from "../learning/visit-start";
import { brand, brandTitle } from "../brand";
import {
  MAP_PATH,
  TRY_PATH,
  absoluteUrl,
  type Crumb,
  type LibraryPageBase,
} from "./catalog";
import {
  DATA,
  LIBRARY_CLASS,
  type LibraryKind,
  type VisitLabel,
} from "./contract";
import { WaveMark } from "../web/ui/WaveMark";
import { FinderDialog, SearchIcon } from "./find";
import { FILMS_PATH, FIND_PATH } from "./search/format";
import { publicArcadeOn } from "../public-arcade/switch";
import { GAMES_PATH } from "../public-arcade/contracts";

/*
 * The library's page shell: one document frame for every library page type
 * (head, header, breadcrumbs, footer, and the hand-off to `/try-it`). A page type renders its own `<main>` content and passes it in.
 * Static markup only: the document reads in full with JavaScript off.
 */

/** The files a library document links, named by the build. */
export type LibraryAssets = {
  /** The library stylesheet (`/assets/library-<hash>.css`). */
  css: string;
  /** KaTeX's stylesheet for documents with math, and the fonts a page
   * with math in its first screen preloads. */
  mathCss: string;
  mathFonts: readonly string[];
  /** The pre-paint gate, a classic blocking script. */
  gate: string;
  /** The library's script, deferred. */
  script: string;
  /** The film player's module and stylesheet (web/library-film.ts), loaded
   * when a visitor reaches for a film. */
  filmPlayer: string;
  filmCss: string;
  /** Search's script (web/library-search.ts) and its index
   * (library/search/build-index.ts), loaded when a visitor reaches for
   * search. */
  find: string;
  findIndex: string;
  /** The films' own index, which `/films` searches, and what they say. */
  findFilms: string;
  findSaid: string;
};

/** A page's share image; 1200×630 unless it says otherwise. */
export type ShareImage = { url: string; alt: string; width?: number; height?: number };

const numberWords: Record<number, string> = {
  5: "five",
  6: "six",
  7: "seven",
  8: "eight",
  9: "nine",
  10: "ten",
};
/** "eight": the visit's answers, from the visit's own count. */
export function visitAnswersWord(): string {
  const word = numberWords[VISIT_ANSWERS];
  if (!word) throw new Error(`No word for ${VISIT_ANSWERS} answers`);
  return word;
}

/** JSON-LD as a data block: `<` escaped so it never closes the script. */
export const jsonLdText = (data: object) =>
  JSON.stringify(data).replace(/</g, "\\u003c");

/** The words of the hand-off to `/try-it`, one per visitor, chosen by
 * `html[data-ask="member"]` (the gate, before first paint) and
 * `html[data-visit]` (the library script; the hand-offs sit below the first
 * screen). Without JavaScript, the fresh words. */
const tryLabels: readonly [VisitLabel | "member", string][] = [
  ["fresh", "Try it free"],
  ["resume", "Pick up where you left off"],
  ["result", "See your result"],
  ["member", "Practice in AMP"],
];

/** A plain link to `/try-it`: the whole hand-off without JavaScript.
 * `fresh` words a new reader's label for its place (the pitch's "Start with
 * a free assessment"); a held visit and a signed-in browser keep theirs. */
export function TryLink({
  place,
  fresh,
  className = "library-button",
}: {
  place: "pitch" | "page";
  fresh?: string;
  className?: string;
}) {
  return (
    <a className={className} href={TRY_PATH} {...{ [DATA.tryLink]: place }}>
      {tryLabels.map(([label, words]) => (
        <span key={label} {...{ [DATA.tryLabel]: label }}>
          {label === "fresh" && fresh ? fresh : words}
        </span>
      ))}
    </a>
  );
}

export function Breadcrumbs({ items }: { items: readonly Crumb[] }) {
  return (
    <nav className="library-crumbs" aria-label="Breadcrumb">
      <ol>
        {items.map((item, i) => (
          <li key={i}>
            {item.path ? (
              <a href={item.path}>{item.label}</a>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The `BreadcrumbList` for visible breadcrumbs: every crumb but the page
 * itself links, and the page is the last item. */
export function breadcrumbData(page: LibraryPageBase) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: page.breadcrumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.label,
      item: absoluteUrl(crumb.path ?? page.path),
    })),
  };
}

/** The skip link's words: where it lands on each kind of page. */
const skipWords: Record<LibraryKind, string> = {
  hub: "Skip to the grades",
  grade: "Skip to the skills",
  skill: "Skip to the lesson",
  film: "Skip to the film",
  worksheet: "Skip to the worksheet",
  find: "Skip to the search",
  guide: "Skip to the page",
  films: "Skip to the films",
};

/* The parts of a public page's document that are the same on every kind of
   page AMP builds as plain HTML: the library's here, and the public arcade's
   (public-arcade/pages.tsx). They load no script but the ones they are
   given, and nothing from another site. */

/** The page's own tags (the map's head writer once adopted them). */
const own = { "data-pathways-static": "" };

/** The start of the head: encoding, the pre-paint gate, title and words. */
export function HeadWords({
  gate,
  title,
  description,
}: {
  gate: string;
  title: string;
  description: string;
}) {
  return (
    <>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      {/* Before any stylesheet, so it never waits on one: it decides the
          ask, the hand-off's words and the header's way in before first
          paint. */}
      <script src={gate} />
      <title>{title}</title>
      <meta name="description" content={description} />
    </>
  );
}

/** The page's address, the browser's colors and the site's icons. */
export function HeadIcons({ path }: { path: string }) {
  return (
    <>
      <link rel="canonical" href={absoluteUrl(path)} {...own} />
      <meta
        name="theme-color"
        media="(prefers-color-scheme: light)"
        content="#f7f6f0"
      />
      <meta
        name="theme-color"
        media="(prefers-color-scheme: dark)"
        content="#122522"
      />
      <link rel="icon" href="/favicon.ico" sizes="48x48" />
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <link rel="manifest" href="/site.webmanifest" />
    </>
  );
}

/** What a shared link shows, and the page's structured data. */
export function HeadShare({
  type,
  path,
  title,
  description,
  image,
  data,
}: {
  type: "article" | "website";
  path: string;
  title: string;
  description: string;
  image?: ShareImage;
  data: object;
}) {
  return (
    <>
      <meta property="og:type" content={type} {...own} />
      <meta property="og:site_name" content={brandTitle} />
      <meta property="og:title" content={title} {...own} />
      <meta property="og:description" content={description} {...own} />
      <meta property="og:url" content={absoluteUrl(path)} {...own} />
      <meta name="twitter:card" content="summary_large_image" {...own} />
      {image && (
        <>
          <meta property="og:image" content={image.url} {...own} />
          <meta
            property="og:image:width"
            content={String(image.width ?? 1200)}
            {...own}
          />
          <meta
            property="og:image:height"
            content={String(image.height ?? 630)}
            {...own}
          />
          <meta property="og:image:alt" content={image.alt} {...own} />
          <meta name="twitter:image" content={image.url} {...own} />
          <meta name="twitter:image:alt" content={image.alt} {...own} />
        </>
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdText(data) }}
      />
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="library-header">
      <div className="library-bar">
        {/* Named by its own words (WCAG 2.5.3), as the app's frames
            name theirs. */}
        <a
          className="library-brand"
          href="/"
          aria-label={`${brand.name} ${brand.expansion}, home`}
        >
          <WaveMark />
          <span className="library-wordmark">{brand.name}</span>{" "}
          <span className="library-expansion">{brand.expansion}</span>
        </a>
        <nav aria-label="AMP">
          <a href={FIND_PATH} className="library-find-link" {...{ [DATA.findLink]: "" }}>
            <SearchIcon />
            <span className="library-find-link-label">Search</span>
          </a>
          <a href={FILMS_PATH} className="library-films-link">Films</a>
          <a href={MAP_PATH} className="library-map-link">Skill map</a>
          {/* One shows, chosen by the gate before first paint. */}
          <a href="/sign-in" {...{ [DATA.signInLink]: "" }}>
            Sign in
          </a>
          <a href="/" {...{ [DATA.memberLink]: "" }}>
            Open AMP
          </a>
        </nav>
      </div>
    </header>
  );
}

/** The footer. `games`: the public arcade is on the web
 * (public-arcade/switch.ts), and every public page links to it. */
export function SiteFooter({ games = publicArcadeOn(process.env) }: { games?: boolean }) {
  return (
    <footer className="library-footer">
      <div className="library-bar">
        <p>{brandTitle}</p>
        <nav aria-label="More from AMP">
          <a href={MAP_PATH}>Skill map</a>
          <a href={FILMS_PATH}>Films</a>
          {games && <a href={GAMES_PATH}>Games</a>}
          <a href="/worksheets">Worksheets</a>
          <a href="/math-placement-test">Placement test</a>
          <a href="/schools">For schools</a>
          <a href="https://corpora.inc/support/">Help</a>
        </nav>
      </div>
    </footer>
  );
}

/** A whole library document. `children` is the page's `<main>` content. */
export function LibraryDocument({
  page,
  assets,
  image,
  data,
  math,
  mathFirst = false,
  poster,
  film,
  noindex,
  children,
}: {
  page: LibraryPageBase;
  assets: LibraryAssets;
  image?: ShareImage;
  /** One `@graph` for the page (design §3.2). */
  data: object;
  /** The page shows KaTeX math: link its stylesheet. */
  math: boolean;
  /** Its first screen shows math too: preload the common faces, so the
   * formulas there paint with the page. Lower down, KaTeX's stylesheet
   * loads each face as its text is laid out, well before it is seen, and
   * the preloads would only take bandwidth from the first paint. */
  mathFirst?: boolean;
  /** The page's main image, fetched first (a watch page's poster). */
  poster?: string;
  /** The page plays a film: name the player's files, for when it's wanted. */
  film?: boolean;
  /** Kept out of search engines' results (a search's own page). */
  noindex?: boolean;
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <HeadWords
          gate={assets.gate}
          title={page.title}
          description={page.description}
        />
        {noindex && <meta name="robots" content="noindex, follow" />}
        <HeadIcons path={page.path} />
        {poster && (
          // Shown in the light theme only (library.css).
          <link
            rel="preload"
            as="image"
            href={poster}
            fetchPriority="high"
            media="(prefers-color-scheme: light)"
          />
        )}
        <link rel="stylesheet" href={assets.css} data-library-css="" />
        {math && (
          <link rel="stylesheet" href={assets.mathCss} data-library-css="" />
        )}
        {math &&
          mathFirst &&
          assets.mathFonts.map((font) => (
            <link
              key={font}
              rel="preload"
              as="font"
              type="font/woff2"
              crossOrigin="anonymous"
              href={font}
            />
          ))}
        <script defer src={assets.script} />
        <meta name={DATA.findScriptMeta} content={assets.find} />
        <meta name={DATA.findIndexMeta} content={assets.findIndex} />
        {page.kind === "films" && (
          <meta name={DATA.findSaidMeta} content={assets.findSaid} />
        )}

        {film && (
          <>
            <meta name={DATA.filmPlayerMeta} content={assets.filmPlayer} />
            {/* The film sets its math in KaTeX, with KaTeX's faces. */}
            {[assets.filmCss, assets.mathCss].map((css) => (
              <meta key={css} name={DATA.filmCssMeta} content={css} />
            ))}
          </>
        )}
        <HeadShare
          type="article"
          path={page.path}
          title={page.title}
          description={page.description}
          image={image}
          data={data}
        />
      </head>
      <body className={LIBRARY_CLASS}>
        <a className="library-skip" href="#main">
          {skipWords[page.kind]}
        </a>
        <SiteHeader />
        <div className="library-page">
          <Breadcrumbs items={page.breadcrumbs} />
          <main
            id="main"
            className="library-main"
            {...{
              [DATA.kind]: page.kind,
              ...(page.band ? { [DATA.band]: page.band } : {}),
              ...(page.skillId ? { [DATA.skill]: page.skillId } : {}),
            }}
          >
            {children}
          </main>
        </div>
        {page.kind !== "find" && page.kind !== "films" && <FinderDialog />}
        <SiteFooter />
      </body>
    </html>
  );
}
