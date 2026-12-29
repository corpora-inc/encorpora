import React from "./react.js";
import type { SiteConfig } from "./config.js";
import { commandCopy, commandPath } from "./command.js";
import { product } from "./product.js";
import { lessonFilms } from "../../amp/src/content/lesson-films.js";
import arcade from "../../amp/src/public-arcade/games.json";

/** The company's home. One idea: a corpus is a body of knowledge, and Corpora
 * builds any of them into whatever teaches it. Each band below is one proof,
 * in that product's own colours, with a way straight into the product. The
 * counts come from the products' own sources at build time. */

const count = (value: number) => value.toLocaleString("en-US");
const small = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** A count that opens a sentence: a word up to twelve, figures after. */
export const spoken = (value: number) => {
  const word = small[value];
  return word ? word[0]!.toUpperCase() + word.slice(1) : count(value);
};

export const homeFigures = {
  skills: product.skillsWithProblems,
  problemTypes: product.summary.templatesPresent,
  films: new Set(Object.values(lessonFilms).map((film) => film.id)).size,
  games: arcade.games.length,
};

/** Four films, one from each stretch of school. Each is a page on AMP under
 * the kind of problem it teaches, and the build fails if AMP drops one. */
const films = [
  { id: "number-line-hops", title: "Adding with number-line hops" },
  { id: "line-slope", title: "Slope through two points" },
  { id: "parabola-derive-equation", title: "A parabola from its focus and directrix" },
  { id: "unit-circle-symmetry-derivation", title: "Symmetry on the unit circle" },
];
for (const film of films)
  if (!(film.id in lessonFilms)) throw new Error(`The home page shows a film AMP no longer has: ${film.id}`);

/** What Corpora Command has built from public manuals; its own page says the same.
 * Each is a floor: the modules keep growing. */
export const commandFigures = { chapters: "150+", items: "30,000+" };

export const homeDescription =
  "Corpora builds bodies of knowledge into ways of learning them: AMP, a complete math curriculum; games and films; and Corpora Command, which trains people from an organization’s own manuals.";

const more = [
  {
    name: "Corpán",
    what: "Languages",
    line: "Fifty-one languages with 10,000 phrases in each, and ten ways to learn: a reader that flies a book past you in 3D, a turntable, a tutor that runs on your phone.",
    href: "/corpan/",
    picture: "/home/more/corpan.webp",
  },
  {
    name: "Atlas",
    what: "World history",
    line: "Eight centuries on a globe you can turn: 1,373 linked articles, a timeline, a map of moving borders and 707 exam questions.",
    href: "https://ap-world-history-modern.corpora.inc/",
    picture: "/home/more/atlas.webp",
  },
  {
    name: "History of Thailand",
    what: "In print",
    line: "Journey through the Land of Smiles. A book in paperback.",
    href: "https://www.amazon.com/dp/B0F8WL4PV1",
    picture: "/home/more/thailand.webp",
  },
];

export function Home({ config }: { config: SiteConfig }) {
  const amp = config.appUrl?.replace(/\/$/, "");
  const figures = homeFigures;
  return (
    <>
      <section className="home-open">
        <h1>
          <span>Any body of knowledge.</span> <span>Any way of learning it.</span>
        </h1>
        <div className="home-open-under">
          <p className="home-lead">
            A corpus is a body of knowledge. All of school math is one. So is a
            language, and so are the manuals a trade runs on. Corpora turns
            each one into lessons, practice, games, films, tutors and books.
          </p>
          <div className="home-index">
            <div>
              <h2>Bodies of knowledge</h2>
              <ul>
                <li><a href="#amp">School math, K to 12 <span>{count(figures.skills)} skills</span></a></li>
                <li><a href="#more">Fifty-one languages <span>10,000 phrases each</span></a></li>
                <li><a href="/corpan/">Chinese characters <span>3,344</span></a></li>
                <li><a href="#more">World history <span>1,373 articles</span></a></li>
                {config.command && <li><a href="#command">Your manuals <span>any of them</span></a></li>}
              </ul>
            </div>
            <div>
              <h2>Ways of learning</h2>
              <ul>
                <li><a href="#amp">Adaptive practice <span>{count(figures.problemTypes)} kinds of problem</span></a></li>
                <li><a href="#films">Lesson films <span>{count(figures.films)}</span></a></li>
                <li><a href="#play">Games <span>{spoken(figures.games).toLowerCase()}, in 2D and 3D</span></a></li>
                <li><a href={config.command ? "#command" : "/corpan/"}>Tutors <span>by text or by voice</span></a></li>
                <li><a href="/workbooks/">Print <span>workbooks and books</span></a></li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="home-band home-amp" id="amp" aria-labelledby="amp-heading">
        <div className="home-band-in">
          <div className="home-split">
            <div className="home-words">
              <h2 id="amp-heading">All of school math.</h2>
              <p>
                AMP is a complete K–12 math curriculum, from counting to
                precalculus. It finds a learner’s level in every area of math
                and chooses every next problem from what the learner just did.
                Every kind of problem has a lesson, and AMP makes infinite,
                personalized workbooks.
              </p>
              <dl className="home-figures">
                <div><dt>{count(figures.skills)}</dt><dd>skills</dd></div>
                <div><dt>{count(figures.problemTypes)}</dt><dd>kinds of problem</dd></div>
                <div><dt>{count(figures.films)}</dt><dd>lesson films</dd></div>
              </dl>
              <div className="home-actions">
                {amp && <a className="home-button" href={amp}>Try AMP free</a>}
                <a className="home-link" href="/amp/">About AMP</a>
              </div>
            </div>
            <div className="home-shot home-shot-amp">
              <img
                className="home-shot-screen"
                src="/home/amp/practice.webp"
                alt="An AMP problem for grade 8: find the slope of the line through two points on a graph, with a number pad for the answer"
                width="1600"
                height="900"
              />
              <img
                className="home-shot-paper"
                src="/home/amp/workbook.webp"
                alt="The first page of a printed AMP workbook"
                width="680"
                height="880"
                loading="lazy"
              />
            </div>
          </div>
          <div className="home-row" id="films">
            <h3>Every film is free to watch.</h3>
            <ul className="home-tiles" aria-label="Lesson films">
              {films.map((film) => (
                <li key={film.id}>
                  <a href={amp ? `${amp}/films/${film.id}` : "/amp/"}>
                    <img src={`/home/films/${film.id}.webp`} alt="" width="640" height="360" loading="lazy" />
                    <span><strong>{film.title}</strong> Watch</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="home-after">
              {amp && <a className="home-link" href={`${amp}/films`}>All {count(figures.films)} films</a>}
              <a className="home-link" href="/workbooks/">Free workbooks to print</a>
            </p>
          </div>
        </div>
      </section>

      <section className="home-band home-play" id="play" aria-labelledby="play-heading">
        <div className="home-band-in">
          <div className="home-head">
            <h2 id="play-heading">{spoken(figures.games)} games.</h2>
            <p>
              Games in two and three dimensions that run in any browser. Right
              answers in AMP earn time in them, and anyone can play free for
              ten minutes a day, with no account.
            </p>
          </div>
          <ul className="home-tiles" aria-label="Games">
            {arcade.games.map((game) => (
              <li key={game.id}>
                <a href={amp ? `${amp}/games/${game.id}` : "/amp/"}>
                  <img src={`/home/games/${game.image.file}`} alt="" width={game.image.width} height={game.image.height} loading="lazy" />
                  <span><strong>{game.title}</strong> Play</span>
                </a>
              </li>
            ))}
          </ul>
          {amp && (
            <p className="home-after">
              <a className="home-link" href={`${amp}/games`}>All the games</a>
            </p>
          )}
        </div>
      </section>

      {config.command && (
        <section className="home-band home-command" id="command" aria-labelledby="command-heading">
          <div className="home-band-in">
            <div className="home-split">
              <div className="home-words">
                <h2 id="command-heading">{commandCopy.heading}</h2>
                <p>
                  Corpora Command builds an organization’s manuals into a module
                  that trains its people and helps them on the job. A tutor
                  teaches from the manual, in text or on a live call. Ask a
                  question at work and get the exact passage. Every statement
                  cites its source.
                </p>
                <dl className="home-figures">
                  <div><dt>{commandFigures.chapters}</dt><dd>chapters built</dd></div>
                  <div><dt>{commandFigures.items}</dt><dd>knowledge items</dd></div>
                </dl>
                <p className="home-note">
                  Built so far from public manuals of the Navy, the Army, the
                  Air Force, the FAA, NIST, FEMA, OSHA and USCIS.
                </p>
                <div className="home-actions">
                  <a className="home-button" href={commandPath}>See Corpora Command</a>
                </div>
              </div>
              <div className="home-shot home-shot-command">
                <img
                  className="home-shot-screen"
                  src="/home/command/module.webp"
                  alt="A module in Corpora Command built from an aviation maintenance handbook: its chapters drawn as a map, each with the number of ideas in it"
                  width="1800"
                  height="851"
                  loading="lazy"
                />
                <img
                  className="home-shot-card"
                  src="/home/command/job.webp"
                  alt="On the job in Corpora Command: the question “What are the signs of heat stroke?”, found in two manuals, with the Army’s Casualty Care passage and its chapter and page"
                  width="780"
                  height="850"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="home-more" id="more" aria-labelledby="more-heading">
        <h2 id="more-heading">More bodies of knowledge.</h2>
        <ul className="home-cards">
          {more.map((item) => (
            <li key={item.name}>
              <a href={item.href}>
                <img src={item.picture} alt="" width="960" height="720" loading="lazy" />
                <span className="home-card-what">{item.what}</span>
                <h3>{item.name}</h3>
                <span>{item.line}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="home-after"><a className="home-link" href="/apps/">Everything we make</a></p>
      </section>

      <section className="home-close">
        <div id="research">
          <h2>Research</h2>
          <p>
            What helps people learn, and what makes them want to? Every study
            is registered before it starts and published whatever the result.
          </p>
          {amp && (
            <p className="home-after">
              <a className="home-link" href={`${amp}/research`}>Read the research</a>
              <a className="home-link" href={`${amp}/research/pilot`}>Join the pilot study</a>
            </p>
          )}
        </div>
        <div id="work-with-us">
          <h2>Work with us</h2>
          <p>
            Bring us a body of knowledge. We want to hear from schools,
            agencies, researchers and funders.
          </p>
          {config.supportEmail && (
            <p className="home-after">
              <a className="home-link" href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>
            </p>
          )}
        </div>
      </section>
    </>
  );
}
