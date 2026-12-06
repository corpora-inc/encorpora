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

/*
 * The library's page shell: one document frame for every library page type
 * (head, header, breadcrumbs, footer, the ask slot and the hand-off to
 * `/try-it`). A page type renders its own `<main>` content and passes it in.
 * Static markup only: the document reads in full with JavaScript off.
 */

/** The files a library document links, named by the build. */
export type LibraryAssets = {
  /** The library stylesheet (`/assets/library-<hash>.css`). */
  css: string;
  /** KaTeX's stylesheet for documents with math, and its fonts to preload. */
  mathCss: string;
  mathFonts: readonly string[];
  /** The pre-paint gate, a classic blocking script. */
  gate: string;
  /** The library's script, deferred. */
  script: string;
  /** The app's entry and stylesheets, for "See it on the map". */
  appEntry: string;
  appCss: readonly string[];
  /** The film player's module and stylesheet (web/library-film.ts), loaded
   * when a visitor reaches for a film. */
  filmPlayer: string;
  filmCss: string;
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
 * screen). Without JavaScript, "Try it free". */
const tryLabels: readonly [VisitLabel | "member", string][] = [
  ["fresh", "Try it free"],
  ["resume", "Pick up where you left off"],
  ["result", "See your result"],
  ["member", "Practice in AMP"],
];

/** A plain link to `/try-it`: the whole hand-off without JavaScript. */
export function TryLink({
  place,
  className = "library-button",
}: {
  place: "ask" | "page";
  className?: string;
}) {
  return (
    <a className={className} href={TRY_PATH} {...{ [DATA.tryLink]: place }}>
      {tryLabels.map(([label, words]) => (
        <span key={label} {...{ [DATA.tryLabel]: label }}>
          {words}
        </span>
      ))}
    </a>
  );
}

/** The one ask of a library page (design §4), in the flow, in the HTML:
 * the gate hides it before first paint, so nothing moves. It asks for
 * answering, never paying, and shows no price. A signed-in browser gets a
 * plain link instead; a student's device gets nothing. */
export function AskSlot({ heading }: { heading: string }) {
  return (
    <aside
      className="library-ask"
      aria-labelledby="library-ask-heading"
      {...{ [DATA.askSlot]: "" }}
    >
      <div className="library-ask-card">
        <h2 id="library-ask-heading">{heading}</h2>
        <p>
          Answer {visitAnswersWord()} problems. No account needed. AMP finds a
          level in each part of math and picks what comes next.
        </p>
        <div className="library-ask-actions">
          <TryLink place="ask" />
          <button
            type="button"
            className="library-button library-button--quiet"
            {...{ [DATA.askDismiss]: "" }}
          >
            Not now
          </button>
        </div>
      </div>
    </aside>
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
  hub: "Skip to the skills",
  grade: "Skip to the skills",
  skill: "Skip to the lesson",
  film: "Skip to the film",
  worksheet: "Skip to the worksheet",
};

/** A whole library document. `children` is the page's `<main>` content. */
export function LibraryDocument({
  page,
  assets,
  image,
  data,
  math,
  poster,
  film,
  children,
}: {
  page: LibraryPageBase;
  assets: LibraryAssets;
  image?: ShareImage;
  /** One `@graph` for the page (design §3.2). */
  data: object;
  /** The page shows KaTeX math: link its stylesheet and preload its fonts. */
  math: boolean;
  /** The page's main image, fetched first (a watch page's poster). */
  poster?: string;
  /** The page plays a film: name the player's files, for when it's wanted. */
  film?: boolean;
  children: ReactNode;
}) {
  const canonical = absoluteUrl(page.path);
  // The app's head writer adopts tags marked this way when "See it on the
  // map" boots it over the page (features/pathways/pathways-metadata.ts).
  const own = { "data-pathways-static": "" };
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Before any stylesheet, so it never waits on one: it decides the
            ask, the hand-off's words and a boot before first paint. */}
        <script src={assets.gate} />
        <title>{page.title}</title>
        <meta name="description" content={page.description} />
        <link rel="canonical" href={canonical} {...own} />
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
        <meta name={DATA.appEntryMeta} content={assets.appEntry} />
        {assets.appCss.map((css) => (
          <meta key={css} name={DATA.appCssMeta} content={css} />
        ))}
        {film && (
          <>
            <meta name={DATA.filmPlayerMeta} content={assets.filmPlayer} />
            {/* The film sets its math in KaTeX, with KaTeX's faces. */}
            {[assets.filmCss, assets.mathCss].map((css) => (
              <meta key={css} name={DATA.filmCssMeta} content={css} />
            ))}
          </>
        )}
        <meta property="og:type" content="article" {...own} />
        <meta property="og:site_name" content={brandTitle} />
        <meta property="og:title" content={page.title} {...own} />
        <meta property="og:description" content={page.description} {...own} />
        <meta property="og:url" content={canonical} {...own} />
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
      </head>
      <body className={LIBRARY_CLASS}>
        <a className="library-skip" href="#main">
          {skipWords[page.kind]}
        </a>
        <header className="library-header">
          <div className="library-bar">
            <a className="library-brand" href="/" aria-label={brandTitle}>
              <WaveMark />
              <span className="library-wordmark">{brand.name}</span>
              <span className="library-expansion">{brand.expansion}</span>
            </a>
            <nav aria-label="AMP">
              <a href={MAP_PATH}>Skill map</a>
              <a href="/sign-in">Sign in</a>
            </nav>
          </div>
        </header>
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
        <footer className="library-footer">
          <div className="library-bar">
            <p>{brandTitle}</p>
            <nav aria-label="More from AMP">
              <a href={MAP_PATH}>Skill map</a>
              <a href="/schools">For schools</a>
              <a href="https://corpora.inc/support/">Help</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
