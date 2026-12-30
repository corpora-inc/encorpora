import React from "./react.js";
import type { SiteConfig } from "./config.js";
import { apps, corpan, type App } from "./apps.js";
import { commandPath } from "./command.js";
import { figures } from "./figures.js";
import { pageCopy } from "./page-copy.js";

/** The company's other pages: every product in one list, and Corpán. */

export function StoreLinks({ app }: { app: App }) {
  return (
    <>
      {app.platforms.map(({ name, link }) => (
        <a key={name} href={link}>
          {name === "Web" ? "Open in a browser" : name === "iOS" ? "App Store" : name === "Android" ? "Google Play" : name}
          <span className="visually-hidden">: {app.name}</span>
        </a>
      ))}
    </>
  );
}

type Row = { name: string; line: string; links: { label: string; href: string }[] };

export function Products({ config }: { config: SiteConfig }) {
  const amp = config.appUrl?.replace(/\/$/, "");
  const store = (app: App) =>
    app.platforms.map(({ name, link }) => ({
      label: name === "Web" ? "Open in a browser" : name === "iOS" ? "App Store" : name === "Android" ? "Google Play" : name,
      href: link,
    }));
  // The smaller apps a family or a school might use. Everything else we have
  // built (experiments, language packs, single games, books) is listed at
  // encorpora.io, which is where this section ends.
  const small = apps.filter((app) => !["amp", "corpan"].includes(app.id));
  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Learning systems",
      rows: [
        {
          name: "AMP",
          line: "A complete math curriculum, from counting to precalculus: adaptive practice, lessons, films and printed workbooks.",
          links: [
            { label: "About AMP", href: "/amp/" },
            ...(amp ? [{ label: "Open in a browser", href: amp }] : store(apps.find((app) => app.id === "amp")!)),
          ],
        },
        ...(config.command
          ? [
              {
                name: "Corpora Command",
                line: "An organization’s manuals, built into a module that trains its people and helps them on the job.",
                links: [{ label: "About Corpora Command", href: commandPath }],
              },
            ]
          : []),
        {
          name: "Corpán",
          line: `A language lab: more than ${figures.languages} languages, in one app.`,
          links: [{ label: "About Corpán", href: "/corpan/" }, ...store(corpan)],
        },
        {
          name: "Atlas",
          line: "World history since 1200 on a globe, with linked articles, a timeline and exam practice.",
          links: [{ label: "Open in a browser", href: "https://ap-world-history-modern.corpora.inc/" }],
        },
      ],
    },
    {
      title: "Games, films and paper",
      rows: [
        ...(amp
          ? [
              {
                name: "Games",
                line: "Games in 2D and 3D, in a browser. Anyone can play free every day, with no account.",
                links: [{ label: "Play", href: `${amp}/games` }],
              },
              {
                name: "Lesson films",
                line: `More than ${figures.films} narrated lesson films, free to watch.`,
                links: [{ label: "Watch", href: `${amp}/films` }],
              },
            ]
          : []),
        {
          name: "Workbooks",
          line: "Free printable math workbooks for every level, with worked answer keys.",
          links: [{ label: "Print one", href: "/workbooks/" }],
        },
        {
          name: "History of Thailand",
          line: "Journey through the Land of Smiles. A paperback.",
          links: [{ label: "Amazon", href: "https://www.amazon.com/dp/B0F8WL4PV1" }],
        },
      ],
    },
    {
      title: "More apps",
      rows: [
        ...small.map((app) => ({ name: app.name, line: app.line, links: store(app) })),
        {
          name: "Encorpora",
          line: "Our workshop: every experiment, language pack, game and book we have built, and the code under them.",
          links: [{ label: "encorpora.io", href: "https://encorpora.io/" }],
        },
      ],
    },
  ];
  return (
    <>
      <div className="company-intro">
        <h1>{pageCopy["/apps/"].heading}</h1>
      </div>
      {groups.map((group) => (
        <section className="catalogue" key={group.title} aria-labelledby={`catalogue-${group.title.replace(/\W+/g, "-").toLowerCase()}`}>
          <h2 id={`catalogue-${group.title.replace(/\W+/g, "-").toLowerCase()}`}>{group.title}</h2>
          <ul>
            {group.rows.map((row) => (
              <li key={row.name}>
                <h3>{row.name}</h3>
                <p>{row.line}</p>
                <div className="catalogue-links">
                  {row.links.map((link) => (
                    <a key={link.href} href={link.href}>
                      {link.label}
                      <span className="visually-hidden">: {row.name}</span>
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** What a person does in each part of Corpán that is in the stores today. */
const ways = [
  ["Phrase Flip", "Flip through the phrases, hear each one, and read it beside the languages you know."],
  ["Stargate Reader", "Listen to a book while its words fly past you in 3D, each one arriving as it is spoken."],
  ["Earthgate Reader", "Read the same books on a calm page, with the spoken word lit."],
  ["beatlounge", "Build a beat and scratch a spoken phrase on a turntable."],
  ["Tutomaton", "Talk with a tutor that runs on your own device, by text or by voice."],
  ["Parlometron", "Say a phrase aloud and see which words came through."],
  ["Hanzipan", `Write more than ${figures.characters} Chinese characters stroke by stroke, with their origins.`],
  ["Hover Runner", "Steer a hoverboard into the right translation."],
  ["Juice Squeeze", "Rebuild a sentence from its pieces."],
  ["World Radio", "Tune in to live stations by language, from a list or a map."],
] as const;

const screens = [
  ["reader-3d", "Stargate Reader: a Greek audiobook’s words streaming toward the reader in 3D"],
  ["hoverboard", "Hover Runner: a hoverboard on a track, with a French sentence to translate"],
  ["characters", "Hanzipan: a Chinese character being written stroke by stroke"],
  ["phrases", "Juice Squeeze: a Spanish sentence being rebuilt from its pieces"],
  ["audiobook", "Earthgate Reader: an Arabic audiobook with the spoken word lit"],
] as const;

export function Corpan() {
  return (
    <>
      <div className="company-intro">
        <h1>{pageCopy["/corpan/"].heading}</h1>
        <p className="company-lead">
          Corpán is our language lab. It starts with more than{" "}
          {figures.phrases} phrases across more than {figures.languages}{" "}
          languages, from Catalan to Cantonese. Read, listen, speak, write,
          play and make music in the language you are learning.
        </p>
        <div className="actions store-actions">
          <StoreLinks app={corpan} />
        </div>
        <p className="fine">Free to start. Corpán Plus lifts the daily limits and opens the full audiobooks.</p>
      </div>
      {/* On a phone the row scrolls sideways, so the keyboard must be able to reach it. */}
      <ul className="phone-row" aria-label="Screens from Corpán" tabIndex={0}>
        {screens.map(([file, alt], index) => (
          <li key={file}>
            <img src={`/corpan/${file}.webp`} alt={alt} width="640" height="1300" loading={index < 3 ? undefined : "lazy"} />
          </li>
        ))}
      </ul>
      <section className="catalogue" aria-labelledby="corpan-ways">
        <h2 id="corpan-ways">The ways in</h2>
        <ul>
          {ways.map(([name, line]) => (
            <li key={name}>
              <h3>{name}</h3>
              <p>{line}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="company-note">
        <p>
          The tutor and the pronunciation practice use open-weight models,
          Qwen3 and Whisper, that run on your device once you have downloaded
          them. Phrases work offline from the start. The app itself is
          translated into every language it teaches.
        </p>
      </section>
    </>
  );
}
