import { renderToStaticMarkup } from "react-dom/server";
import { areaOf, areas } from "../curriculum/areas";
import { skills } from "../curriculum/catalog";
import { gradeBandOrder } from "../content/lesson-text";
import { filmPosterUrl } from "../content/film-posters";
import {
  MAP_PATH,
  TITLE_SUFFIX,
  absoluteUrl,
  clockTime,
  gradeLabel,
  libraryPages,
  type FilmPage,
  type LibraryPageBase,
} from "./catalog";
import { DATA } from "./contract";
import { FindField, FindMessages } from "./find";
import { TryPanel } from "./search-page";
import type { SearchCard } from "./search-pages";
import { FILMS_PATH, filmsGradeId } from "./search/format";
import {
  LibraryDocument,
  breadcrumbData,
  type LibraryAssets,
  type ShareImage,
} from "./shell";
import { ORGANIZATION_ID } from "./structured-data";

/*
 * Every lesson film on one page, `/films`: a card a film, by grade, then by
 * area, with a search of the films over them (library/search/). The cards
 * are in the HTML, so the page reads, links and is indexed without
 * JavaScript. A search shows its films in the cards' place, as the same
 * cards (web/library-search.ts), at `/films/find/<words>`.
 *
 * Two documents: `/films`, and one for every search, which waits for its
 * results instead of showing every film first and is kept out of search
 * engines. Its canonical address is `/films`.
 */

/** Every film's watch page, in the library's order. */
export const filmPages = () =>
  libraryPages().filter((page): page is FilmPage => page.kind === "film");

const skillById = new Map(skills.map((skill) => [skill.id, skill]));

/** The films by grade, then by area: only those that have films. */
export function filmsByGrade() {
  const films = filmPages();
  return gradeBandOrder
    .map((band) => {
      const own = films.filter((page) => page.band === band);
      return {
        band,
        label: gradeLabel(band),
        count: own.length,
        areas: areas
          .map((area) => ({
            id: area.id,
            title: area.title,
            films: own.filter(
              (page) => areaOf(skillById.get(page.skillId)!) === area.id,
            ),
          }))
          .filter((area) => area.films.length > 0),
      };
    })
    .filter((grade) => grade.count > 0);
}

export function filmsPage(): LibraryPageBase & { card: SearchCard } {
  const count = filmPages().length;
  return {
    kind: "films",
    path: FILMS_PATH,
    heading: "Math lesson films",
    title: `Free math videos by grade: ${count} lesson films${TITLE_SUFFIX}`,
    description: `${count} free math lesson films, kindergarten to precalculus. Browse by grade, or search by topic, standard or any words said in a film.`,
    breadcrumbs: [{ label: "Pathways", path: MAP_PATH }, { label: "Films" }],
    card: {
      lines: ["Math lesson films"],
      subtitle: "Free, kindergarten to precalculus",
      skills: [...new Set(filmPages().map((page) => page.skillId))],
      alt: "Math lesson films, on AMP's map of math skills.",
    },
  };
}

/** Searches that show what the films' search reads: a saying, a topic, a
 * standard. */
export const FILM_STARTERS = [
  "Borrowing",
  "Flip and multiply",
  "Slope",
  "Telling time",
  "Pythagorean theorem",
] as const;

/** A film's card: its picture, its title, its length and grade, and its
 * skill. The whole card is the link. */
export function FilmCard({ page, eager }: { page: FilmPage; eager?: boolean }) {
  const { film } = page;
  const poster = filmPosterUrl(film.id);
  const skill = page.skills[0]!.title;
  return (
    <a className="library-film-card" href={page.path} {...{ [DATA.filmCard]: film.slug }}>
      <span className="library-film-poster">
        {poster && (
          <img
            src={poster}
            alt=""
            width={640}
            height={360}
            decoding="async"
            {...(eager ? {} : { loading: "lazy" })}
          />
        )}
      </span>
      <span className="library-film-name">{film.title}</span>
      <span className="library-film-facts">
        {clockTime(film.durationSeconds)} · {page.gradeLabel}
      </span>
      {skill !== film.title && <span className="library-film-skill">{skill}</span>}
    </a>
  );
}

/** A grade's short name, where a row of them sits: "K", "4", "Geometry". */
const shortGrade = (band: string) =>
  band === "K" || /^\d+$/.test(band) ? band : gradeLabel(band);

function Catalog() {
  const grades = filmsByGrade();
  return (
    <div className="library-films-all">
      <nav className="library-grades" aria-label="Grades and courses">
        <ul>
          {grades.map(({ band, label }) => (
            <li key={band}>
              <a href={`#${filmsGradeId(band)}`} aria-label={label}>
                {shortGrade(band)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {grades.map(({ band, label, count, areas: own }, g) => (
        <section
          key={band}
          id={filmsGradeId(band)}
          className="library-films-grade"
          aria-labelledby={`${filmsGradeId(band)}-heading`}
        >
          <h2 id={`${filmsGradeId(band)}-heading`}>
            <span id={`${filmsGradeId(band)}-name`}>{label}</span>
            <span className="library-note">
              {" "}
              {count === 1 ? "1 film" : `${count} films`}
            </span>
          </h2>
          {own.map((area, a) => (
            <section
              key={area.id}
              // Named with its grade, so no two regions share a name.
              aria-labelledby={`${filmsGradeId(band)}-name ${filmsGradeId(band)}-${area.id}`}
            >
              <h3 id={`${filmsGradeId(band)}-${area.id}`}>{area.title}</h3>
              <ul className="library-film-grid">
                {area.films.map((page, i) => (
                  <li key={page.film.slug}>
                    <FilmCard page={page} eager={g === 0 && a === 0 && i < 4} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      ))}
    </div>
  );
}

/** The films' structured data: a collection, its films in order. */
export function filmsPageData() {
  const page = filmsPage();
  const url = absoluteUrl(page.path);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#page`,
        name: page.heading,
        description: page.description,
        url,
        inLanguage: "en",
        isAccessibleForFree: true,
        publisher: { "@id": ORGANIZATION_ID },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: filmPages().length,
          itemListElement: filmPages().map((film, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: film.film.title,
            url: absoluteUrl(film.path),
          })),
        },
      },
      breadcrumbData(page),
    ],
  };
}

/** `/films`, or (`search`) the document of every `/films/find/<words>`. */
export function renderFilmsPage(
  assets: LibraryAssets,
  image: ShareImage,
  { search = false }: { search?: boolean } = {},
): string {
  const page = filmsPage();
  const html = renderToStaticMarkup(
    <LibraryDocument
      page={page}
      assets={{ ...assets, findIndex: assets.findFilms }}
      image={image}
      data={filmsPageData()}
      math={false}
      noindex={search}
    >
      <header className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">
          {filmPages().length} free films, kindergarten to precalculus.
        </p>
      </header>
      <div
        className="library-finder library-finder--films"
        {...{ [DATA.finder]: "films", "data-find-state": search ? "wait" : "empty" }}
      >
        <FindField
          place="films"
          label="Search lesson films"
          placeholder="Topic, code or phrase"
        />
        <div className="library-find-body">
          <ul
            id="find-films-results"
            className="library-find-results library-film-grid"
            role="listbox"
            aria-label="Films found"
          />
          <FindMessages
            place="films"
            starters={FILM_STARTERS}
            browse={{ href: FILMS_PATH, label: "See every film" }}
          />
          <Catalog />
        </div>
        <p className="library-visually-hidden" aria-live="polite" data-find-status="" />
      </div>
      <TryPanel heading="Practice what the films teach" />
    </LibraryDocument>,
  );
  return `<!doctype html>${html}`;
}
