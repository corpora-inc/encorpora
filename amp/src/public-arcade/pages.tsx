import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LIBRARY_CLASS } from "../library/contract";
import { FUNDS_URL } from "../library/pitch";
import { TITLE_SUFFIX, TRY_PATH, absoluteUrl } from "../library/catalog";
import {
  Breadcrumbs,
  HeadIcons,
  HeadShare,
  HeadWords,
  SiteFooter,
  SiteHeader,
} from "../library/shell";
import { ORGANIZATION_ID } from "../library/structured-data";
import { FROM_GAMES } from "../web/lib/clean-arrival";
import {
  avatarPage,
  avatarPieces,
  gamePage,
  gradesWords,
  hubPage,
  inputsWords,
  notesWords,
  publicGames,
  roundWords,
  type ArcadePage,
  type PublicGame,
} from "./catalog";
import type { Way } from "./asks";
import { GAMES_PATH } from "./contracts";
import { freePlayWords } from "./free-play";
import { ARCADE } from "./page-contract";

/*
 * The public arcade's documents (docs/public-arcade.md): the shelf, a page
 * for each game and the avatar maker's, each whole without JavaScript.
 *
 * They are directed to children, so they load only AMP's own files: no
 * analytics tag, no ad or remarketing pixel, no other site's script, image
 * or font, and nothing on them can be typed into (16 CFR 312.2, 312.5). The
 * site's request log holds a visitor's address, as for any page, so each
 * links the notice that says so (312.4(d), 312.5(c)(7)).
 * tests/public-arcade.test.ts and scripts/lib/public-arcade-build.ts fail if
 * one appears.
 */

export type ArcadeAssets = {
  /** The library's stylesheet, then the arcade's own. */
  css: string;
  arcadeCss: string;
  gate: string;
  script: string;
  player: string;
  playerCss: string;
  /** Each picture's served address, by its file (catalog.ts). */
  cards: ReadonlyMap<string, string>;
};

const cardUrl = (assets: ArcadeAssets, file: string) => {
  const url = assets.cards.get(file);
  if (!url) throw new Error(`No picture ${file}`);
  return url;
};

const crumbs = (page: ArcadePage) =>
  page === hubPage
    ? [{ label: "AMP", path: "/" }, { label: page.heading }]
    : [
        { label: "AMP", path: "/" },
        { label: hubPage.heading, path: GAMES_PATH },
        { label: page.heading },
      ];

/** Free is true of every page here: a game plays for `freePlayWords` a day
 * with no account, and an account costs nothing. */
const pageData = (page: ArcadePage, image: string, about: object) => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      name: page.heading,
      description: page.description,
      url: absoluteUrl(page.path),
      image,
      inLanguage: "en",
      isAccessibleForFree: true,
      publisher: { "@id": ORGANIZATION_ID },
      ...about,
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: crumbs(page).map((crumb, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: crumb.label,
        item: absoluteUrl(crumb.path ?? page.path),
      })),
    },
  ],
});

function Document({
  page,
  assets,
  about,
  children,
}: {
  page: ArcadePage;
  assets: ArcadeAssets;
  /** The page's own structured data. */
  about: object;
  children: ReactNode;
}) {
  const title = page.title + TITLE_SUFFIX;
  const image = absoluteUrl(cardUrl(assets, page.image.file));
  return (
    <html lang="en">
      <head>
        <HeadWords gate={assets.gate} title={title} description={page.description} />
        <HeadIcons path={page.path} />
        <link rel="stylesheet" href={assets.css} />
        <link rel="stylesheet" href={assets.arcadeCss} />
        <script defer src={assets.script} />
        <meta name={ARCADE.playerMeta} content={assets.player} />
        <meta name={ARCADE.playerCssMeta} content={assets.playerCss} />
        <HeadShare
          type="website"
          path={page.path}
          title={title}
          description={page.description}
          image={{
            url: image,
            alt: page.image.alt,
            width: page.image.width,
            height: page.image.height,
          }}
          data={pageData(page, image, about)}
        />
      </head>
      <body className={LIBRARY_CLASS}>
        <a className="library-skip" href="#main">
          Skip to the {page === hubPage ? "games" : "game"}
        </a>
        <SiteHeader />
        <div className="library-page">
          <Breadcrumbs items={crumbs(page)} />
          <main
            id="main"
            className="library-main arcade-main"
            {...{ [ARCADE.page]: page.id }}
          >
            {children}
          </main>
        </div>
        <SiteFooter games />
      </body>
    </html>
  );
}

const HERE = new RegExp(`^${GAMES_PATH}(?:/|$)`);
/** Every link from here to a page of ours outside the arcade carries the word
 * that says so, and that page measures no one who brings it
 * (web/lib/clean-arrival.ts). All of them, the header's and the footer's
 * too, so no way out is missed. */
const render = (document: ReactNode) =>
  `<!doctype html>${renderToStaticMarkup(document)}`.replace(
    /(<a\b[^>]*\shref=")((?:https:\/\/corpora\.inc)?\/[^"#]*)"/g,
    (whole, before: string, href: string) =>
      HERE.test(href) ? whole : `${before}${href}${FROM_GAMES}"`,
  );

/** The picture with the way in over it. A student's device is not offered
 * it: there an adult has said, in AMP, whether and when games open. */
function Start({
  page,
  assets,
  label,
  line,
  orientation,
}: {
  page: ArcadePage;
  assets: ArcadeAssets;
  label: string;
  line: string;
  orientation?: string;
}) {
  return (
    <>
      <div className="arcade-start" {...{ [ARCADE.start]: page.id }}>
        <img
          src={cardUrl(assets, page.image.file)}
          width={page.image.width}
          height={page.image.height}
          alt={page.image.alt}
          fetchPriority="high"
        />
        <button type="button" className="library-button arcade-play">
          {label}
        </button>
        <a className="library-button arcade-open-amp" href="/">
          Open AMP
        </a>
      </div>
      <p className="arcade-line" role="status" {...{ [ARCADE.line]: "" }}>
        <span className="arcade-line-free">
          {line}
          {orientation === "landscape" && (
            <span className="arcade-hold"> Hold your phone sideways.</span>
          )}
        </span>
        <span className="arcade-line-student">
          On this device, games open inside AMP.
        </span>
      </p>
      <noscript>
        <p>Playing needs JavaScript, which is off in this browser.</p>
      </noscript>
    </>
  );
}

function Tile({ page, assets }: { page: ArcadePage; assets: ArcadeAssets }) {
  return (
    <li>
      <a className="arcade-tile" href={page.path}>
        <img
          src={cardUrl(assets, page.image.file)}
          width={page.image.width}
          height={page.image.height}
          alt=""
          loading="lazy"
        />
        <span className="arcade-tile-name">{page.heading}</span>
        <span className="arcade-tile-lead">{page.lead}</span>
      </a>
    </li>
  );
}

/** Whose games these are. What an account changes about playing is said at
 * the ask (web/features/public-arcade/Ask.tsx), where the server's word on it
 * is known. */
function InAmp() {
  return (
    <section className="library-section">
      <h2>Made by AMP</h2>
      <p>
        These games are part of AMP, which teaches math one problem at a time
        and picks the next one from every answer.
      </p>
      <p className="arcade-try">
        <a className="library-button" href={TRY_PATH}>
          Try AMP free
        </a>
      </p>
    </section>
  );
}

/** A row of other games, then the way to them all. */
function MoreGames({
  title,
  games,
  assets,
}: {
  title: string;
  games: readonly PublicGame[];
  assets: ArcadeAssets;
}) {
  return (
    <section className="library-section">
      <h2>{title}</h2>
      <ul className="arcade-tiles arcade-tiles-row">
        {games.map((game) => (
          <Tile key={game.id} page={gamePage(game)} assets={assets} />
        ))}
      </ul>
      <a className="arcade-link" href={GAMES_PATH}>
        All the games
      </a>
    </section>
  );
}

/** Where the asks lead, besides AMP's own sign-up and sign-in: links on the
 * page, which the player reads (web/features/public-arcade/ways.ts). Each
 * page is for the grown-up, and loads nothing until its link is followed. */
export const WAYS: readonly { way: Way; href: string; words: string }[] = [
  { way: "plans", href: "https://corpora.inc/plans/", words: "Plans and prices" },
  { way: "funds", href: FUNDS_URL, words: "Pay with ESA or school-choice funds" },
  { way: "study", href: "/research/pilot", words: "Join the study and use AMP free" },
];

function GrownUps() {
  return (
    <section className="library-section">
      <h2>For grown-ups</h2>
      <ul>
        <li>
          No other company’s ads, no chat, and nothing for sale inside a game.
        </li>
        <li>
          Nothing asks for a name, an age or an email. Best scores and avatars
          stay in this browser.
        </li>
        <li>
          Games play free for {freePlayWords} a day. As one plays, a line above
          it tells you about AMP.
        </li>
      </ul>
      <ul className="arcade-ways">
        {WAYS.map(({ way, href, words }) => (
          <li key={way}>
            <a className="arcade-link" href={href} {...{ [ARCADE.way]: way }}>
              {words}
            </a>
          </li>
        ))}
      </ul>
      <p>
        <a className="arcade-link" href="https://corpora.inc/legal/privacy/">
          Privacy &amp; children’s data
        </a>
      </p>
    </section>
  );
}

export function renderHub(assets: ArcadeAssets): string {
  return render(
    <Document
      page={hubPage}
      assets={assets}
      about={{
        "@type": "CollectionPage",
        mainEntity: {
          "@type": "ItemList",
          itemListElement: [...publicGames.map(gamePage), avatarPage].map(
            (page, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: page.heading,
              url: absoluteUrl(page.path),
            }),
          ),
        },
      }}
    >
      <div className="library-intro">
        <h1>{hubPage.heading}</h1>
        <p className="library-lead">{hubPage.lead}</p>
      </div>
      <ul className="arcade-tiles">
        <Tile page={avatarPage} assets={assets} />
        {publicGames.map((game) => (
          <Tile key={game.id} page={gamePage(game)} assets={assets} />
        ))}
      </ul>
      <GrownUps />
      <InAmp />
    </Document>,
  );
}

export function renderGame(game: PublicGame, assets: ArcadeAssets): string {
  const page = gamePage(game);
  const notes = notesWords(game.contentNotes);
  const facts: [string, string][] = [
    ["For", gradesWords(game.bands)],
    ["One round", roundWords(game.roundSeconds)],
    ["Plays with", inputsWords(game.inputs)],
    ...(notes ? ([["Has", notes]] as [string, string][]) : []),
  ];
  const others = publicGames.filter((other) => other.id !== game.id);
  // The games after this one on the shelf, round again from the first, so
  // each page leads to others and every game is linked as often.
  const at = publicGames.indexOf(game);
  const next = [...others.slice(at), ...others.slice(0, at)].slice(0, 3);
  return render(
    <Document
      page={page}
      assets={assets}
      about={{
        "@type": "VideoGame",
        genre: game.categories,
        playMode: "https://schema.org/SinglePlayer",
        gamePlatform: "Web browser",
        applicationCategory: "Game",
        operatingSystem: "Any",
      }}
    >
      <div className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">{page.lead}</p>
      </div>
      <Start
        page={page}
        assets={assets}
        label="Play"
        line={`Free for ${freePlayWords} a day. No account.`}
        orientation={game.orientation}
      />
      <section className="library-section">
        <h2>About the game</h2>
        <p>{game.pitch.adult}</p>
        <dl className="arcade-facts">
          {facts.map(([term, words]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{words}</dd>
            </div>
          ))}
        </dl>
      </section>
      <MoreGames title="More games" games={next} assets={assets} />
      <GrownUps />
      <InAmp />
    </Document>,
  );
}

export function renderAvatarMaker(assets: ArcadeAssets): string {
  return render(
    <Document
      page={avatarPage}
      assets={assets}
      about={{
        "@type": "WebApplication",
        applicationCategory: "Entertainment",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
      }}
    >
      <div className="library-intro">
        <h1>{avatarPage.heading}</h1>
        <p className="library-lead">{avatarPage.lead}</p>
      </div>
      <Start
        page={avatarPage}
        assets={assets}
        label="Make an avatar"
        line="Free. No account."
      />
      <section className="library-section">
        <h2>What’s in it</h2>
        <p>
          {avatarPieces} pieces: skin, body and face, hair, tops, bottoms and
          shoes, hats and extras, a friend to stand beside you, an aura, and a
          place to be. Try on anything. Tap your avatar and it reacts; drag to
          turn it round.
        </p>
      </section>
      <MoreGames title="Games" games={publicGames.slice(0, 3)} assets={assets} />
      <GrownUps />
      <InAmp />
    </Document>,
  );
}

/** Every page's document, by its path. */
export const arcadeDocuments = (assets: ArcadeAssets): [ArcadePage, string][] => [
  [hubPage, renderHub(assets)],
  ...publicGames.map((game): [ArcadePage, string] => [
    gamePage(game),
    renderGame(game, assets),
  ]),
  [avatarPage, renderAvatarMaker(assets)],
];
