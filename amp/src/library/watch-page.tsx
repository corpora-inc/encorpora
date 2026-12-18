import { FILMS_PATH, filmsGradeId } from "./search/format";
import { renderToStaticMarkup } from "react-dom/server";
import { brand } from "../brand";
import {
  absoluteUrl,
  clockTime,
  skillPath,
  type FilmPage,
} from "./catalog";
import {
  LibraryDocument,
  breadcrumbData,
  type LibraryAssets,
  type ShareImage,
} from "./shell";
import { Pitch } from "./pitch";
import { FilmPlayer } from "./film-player";
import { ORGANIZATION_ID } from "./structured-data";

/*
 * A film's watch page, `/films/<slug>` (design §2.1): the film is the
 * page's main content, near the top at every width, with its transcript as
 * text, the skills it teaches, and the pitch (what AMP adds, and the
 * hand-off to `/try-it`).
 * The film plays in the app's own live player, drawn in the browser from
 * its published data (library/film-player.tsx): there is no video file, so
 * the page names none. Everything else is in the HTML and reads without
 * JavaScript.
 */

/** The files a watch page links that the build writes for it. */
export type WatchFiles = {
  /** The transcript as a text file (`/assets/<slug>-transcript-<hash>.txt`),
   * when the film has one. */
  transcript?: string;
};

/** ISO 8601 duration of whole seconds: "PT1M30S". */
export function isoDuration(seconds: number): string {
  const whole = Math.max(1, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  return `PT${minutes ? `${minutes}M` : ""}${whole % 60}S`;
}

const paragraphs = (transcript: string) =>
  transcript
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

/** One `@graph` (design §3.2): the film as a `LearningResource`, part of
 * its skill's lesson, and the breadcrumbs. No `VideoObject`: a video
 * result needs a file the page plays, and the page plays none. */
export function filmPageData(page: FilmPage) {
  const url = absoluteUrl(page.path);
  const { film } = page;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LearningResource",
        "@id": `${url}#film`,
        name: film.title,
        description: page.description,
        url,
        inLanguage: "en",
        isAccessibleForFree: true,
        educationalLevel: page.gradeLabel,
        learningResourceType: "Lesson",
        timeRequired: isoDuration(film.durationSeconds),
        ...(film.poster ? { image: film.poster.url } : {}),
        isPartOf: { "@id": `${absoluteUrl(skillPath(page.skillId))}#lesson` },
        creator: {
          "@type": "Organization",
          "@id": ORGANIZATION_ID,
          name: brand.company,
          url: "https://corpora.inc/",
        },
        publisher: { "@id": ORGANIZATION_ID },
      },
      breadcrumbData(page),
    ],
  };
}

export function WatchPageView({
  page,
  files,
}: {
  page: FilmPage;
  files: WatchFiles;
}) {
  const { film } = page;
  return (
    <>
      <header className="library-intro">
        <h1>{film.title}</h1>
        <p className="library-placement">
          {clockTime(film.durationSeconds)} · {page.gradeLabel}
        </p>
      </header>
      <section className="library-film" aria-label="Film">
        <FilmPlayer film={film} />
      </section>
      {film.transcript && (
        <section
          className="library-section library-transcript"
          aria-labelledby="library-transcript"
        >
          <h2 id="library-transcript">Transcript</h2>
          {paragraphs(film.transcript).map((paragraph, i) => (
            <p key={i} className="library-transcript-text">
              {paragraph}
            </p>
          ))}
          {files.transcript && (
            <p className="library-transcript-file">
              <a href={files.transcript} download={`${film.slug}-transcript.txt`}>
                Download transcript (.txt)
              </a>
            </p>
          )}
        </section>
      )}
      <section className="library-links" aria-labelledby="library-practice">
        <h2 id="library-practice">
          {page.skills.length === 1 ? "Practice this skill" : "Practice these skills"}
        </h2>
        <ul>
          {page.skills.map((skill) => (
            <li key={skill.id}>
              <a href={skill.path}>{skill.title}</a>
              {skill.note && (
                <span className="library-note"> · {skill.note}</span>
              )}
            </li>
          ))}
        </ul>
        {/* Its own line: a whole 44 px target (library.css). */}
        <p className="library-film-watch">
          <a href={`${FILMS_PATH}#${filmsGradeId(page.band)}`}>
            More {page.gradeLabel} films
          </a>
        </p>
      </section>
      <Pitch kind="film" skillId={page.skillId} />
    </>
  );
}

/** The whole document of a watch page. */
export function renderWatchPage(
  page: FilmPage,
  assets: LibraryAssets,
  files: WatchFiles,
  /** The share image without a still: the skill's card. */
  card?: ShareImage,
): string {
  const html = renderToStaticMarkup(
    <LibraryDocument
      page={page}
      assets={assets}
      image={
        page.film.poster
          ? {
              url: page.film.poster.url,
              alt: `A still from the film: ${page.film.title}.`,
              width: page.film.poster.width,
              height: page.film.poster.height,
            }
          : card
      }
      data={filmPageData(page)}
      math={false}
      poster={page.film.poster?.url}
      film
    >
      <WatchPageView page={page} files={files} />
    </LibraryDocument>,
  );
  return `<!doctype html>${html}`;
}
