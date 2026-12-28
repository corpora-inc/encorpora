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

/** AMP's films, by the address each has there. */
const filmSlugs = new Set(Object.values(lessonFilms).map((film) => film.id.split("--")[0]!));
export const homeFigures = {
  skills: product.skillsWithProblems,
  problemTypes: product.summary.templatesPresent,
  films: new Set(Object.values(lessonFilms).map((film) => film.id)).size,
  games: arcade.games.length,
};

/** Four films chosen for their pictures; each is a page on AMP. */
const films = [
  { id: "similarity-theorem-length", title: "The Pythagorean theorem" },
  { id: "graph-quadratic-points", title: "Graphing a quadratic" },
  { id: "inscribed-polygon-reasoning", title: "A hexagon in a circle" },
  { id: "tide-cosine-equation", title: "A tide as a cosine" },
];
for (const film of films)
  if (!filmSlugs.has(film.id)) throw new Error(`The home page shows a film AMP no longer has: ${film.id}`);

export const homeDescription =
  "Corpora builds bodies of knowledge into ways of learning them: AMP, a complete math curriculum; games and films; and Corpora Command, which trains people from an organization’s own manuals.";

const more = [
  {
    name: "Corpán",
    what: "Languages",
    line: "Fifty-one languages, with 10,000 phrases in each, a reader that flies a book past you in 3D, and a tutor that runs on your phone.",
    href: "/corpan/",
    picture: "/home/more/corpan.webp",
  },
  {
    name: "Atlas",
    what: "World history",
    line: "Eight centuries on a globe you can turn, with 1,373 linked articles, a timeline and exam practice.",
    href: "https://ap-world-history-modern.corpora.inc/",
    picture: "/home/more/atlas.webp",
  },
  {
    name: "Workbooks",
    what: "On paper",
    line: "Free printable math workbooks for every level from kindergarten to precalculus, with worked answer keys.",
    href: "/workbooks/",
    picture: "/home/more/workbook.webp",
  },
  {
    name: "Books",
    what: "In print",
    line: "History of Thailand: Journey through the Land of Smiles, in paperback.",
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
            language, and so are the manuals a trade runs on. Corpora builds
            each into whatever teaches it best.
          </p>
          <div className="home-index">
            <div>
              <h2>Bodies of knowledge</h2>
              <ul>
                <li><a href="#amp">School math, K to 12</a></li>
                <li><a href="#more">Fifty-one languages</a></li>
                <li><a href="#more">World history</a></li>
                {config.command && <li><a href="#command">Your manuals</a></li>}
              </ul>
            </div>
            <div>
              <h2>Ways of learning</h2>
              <ul>
                <li><a href="#amp">Adaptive practice</a></li>
                <li><a href="#play">Games and films</a></li>
                {config.command && <li><a href="#command">Voice tutors</a></li>}
                <li><a href="#more">Printed books</a></li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="home-band home-amp" id="amp" aria-labelledby="amp-heading">
        <div className="home-band-in home-split">
          <div className="home-words">
            <h2 id="amp-heading">All of school math.</h2>
            <p>
              AMP is a complete curriculum, from counting to precalculus. It
              finds a learner’s level in every area of math and chooses each
              next problem from the last answer. Every kind of problem has a
              lesson, and every learner can print a workbook made for them.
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
              alt="An AMP problem: an area model splits 49 × 56 by place value, with the worked answer beside it"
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
      </section>

      <section className="home-band home-play" id="play" aria-labelledby="play-heading">
        <div className="home-band-in">
          <div className="home-head">
            <h2 id="play-heading">
              {spoken(figures.games)} games. {count(figures.films)} films.
            </h2>
            <p>
              Learning takes whatever form holds a person’s attention. Our games
              run in a browser, in two and three dimensions, and right answers
              in AMP earn time in them. Our films teach one idea each, and all
              of them are free to watch.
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
          <ul className="home-tiles home-tiles-films" aria-label="Films">
            {films.map((film) => (
              <li key={film.id}>
                <a href={amp ? `${amp}/films/${film.id}` : "/amp/"}>
                  <img src={`/home/films/${film.id}.webp`} alt="" width="640" height="360" loading="lazy" />
                  <span><strong>{film.title}</strong> Watch</span>
                </a>
              </li>
            ))}
          </ul>
          {amp && (
            <p className="home-after">
              <a className="home-link" href={`${amp}/games`}>All the games</a>
              <a className="home-link" href={`${amp}/films`}>All {count(figures.films)} films</a>
            </p>
          )}
        </div>
      </section>

      {config.command && (
        <section className="home-band home-command" id="command" aria-labelledby="command-heading">
          <div className="home-band-in home-split">
            <div className="home-words">
              <h2 id="command-heading">{commandCopy.heading}</h2>
              <p>
                Corpora Command builds an organization’s manuals into a module
                that trains its people and helps them on the job. A tutor
                teaches from the manual in text or on a live call, a question
                at work returns the exact passages, and every statement cites
                its source.
              </p>
              <ul className="home-points">
                <li>Lessons, adaptive practice and assessments</li>
                <li>A tutor, in text or by voice</li>
                <li>Answers on the job, with or without a network</li>
                <li>Notes from your experts, kept with the manual</li>
              </ul>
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
                alt="On the job in Corpora Command: one box that asks every manual on the device, with questions about a tourniquet, a crane and a hazard label"
                width="1100"
                height="487"
                loading="lazy"
              />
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
                <img src={item.picture} alt="" width="640" height="640" loading="lazy" />
                <span className="home-card-what">{item.what}</span>
                <strong>{item.name}</strong>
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
            What helps people learn, and what makes them want to? We build our
            products to answer both. We register each study before it starts
            and publish every result.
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
            We work with schools, agencies, researchers and funders, and we
            want to hear from people who would like to build this with us.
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
