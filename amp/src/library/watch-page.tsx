import { renderToStaticMarkup } from "react-dom/server";
import { brand } from "../brand";
import {
  absoluteUrl,
  clockTime,
  skillPath,
  type FilmPage,
} from "./catalog";
import { DATA } from "./contract";
import {
  AskSlot,
  LibraryDocument,
  TryLink,
  breadcrumbData,
  visitAnswersWord,
  type LibraryAssets,
} from "./shell";
import { ORGANIZATION_ID } from "./structured-data";

/*
 * A film's watch page, `/films/<slug>` (design §2.1): the film is the
 * page's main content, near the top at every width, with its transcript as
 * text, the skills it teaches, the hand-off to `/try-it` and the ask slot.
 * The file plays from our CDN in the browser's own player: no third-party
 * player. Everything is in the HTML; the page reads without JavaScript.
 */

/** The files a watch page links that the build writes for it. */
export type WatchFiles = {
  /** The transcript as a text file (`/assets/<slug>-transcript-<hash>.txt`). */
  transcript: string;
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

/** One `@graph` (design §3.2): the VideoObject, as Google's video docs ask
 * (name, description, thumbnail, upload time with a timezone, the file,
 * its length), and the breadcrumbs. No `embedUrl`: the page is the player. */
export function filmPageData(page: FilmPage) {
  const url = absoluteUrl(page.path);
  const { film } = page;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "VideoObject",
        "@id": `${url}#video`,
        name: film.title,
        description: page.description,
        thumbnailUrl: film.posterUrl,
        uploadDate: film.uploadDate,
        contentUrl: film.videoUrl,
        duration: isoDuration(film.durationSeconds),
        width: film.width,
        height: film.height,
        encodingFormat: "video/mp4",
        inLanguage: "en",
        transcript: film.transcript,
        caption: {
          "@type": "MediaObject",
          contentUrl: film.captionsUrl,
          encodingFormat: "text/vtt",
          inLanguage: "en",
        },
        educationalLevel: page.gradeLabel,
        isAccessibleForFree: true,
        isFamilyFriendly: true,
        url,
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
          {clockTime(film.durationSeconds)} · English captions ·{" "}
          {page.gradeLabel}
        </p>
      </header>
      <section className="library-film" aria-label="Video">
        <div className="library-video">
          <video
            controls
            preload="none"
            playsInline
            crossOrigin="anonymous"
            poster={film.posterUrl}
            width={film.width}
            height={film.height}
            {...{ [DATA.video]: film.id }}
          >
            <source src={film.videoUrl} type="video/mp4" />
            <track
              kind="captions"
              src={film.captionsUrl}
              srcLang="en"
              label="English"
              default
            />
          </video>
        </div>
      </section>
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
        <p className="library-transcript-file">
          <a href={files.transcript} download={`${film.slug}-transcript.txt`}>
            Download transcript (.txt)
          </a>
        </p>
      </section>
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
      </section>
      <div className="library-handoff">
        <p>
          AMP grades each answer and picks the next one. Answer{" "}
          {visitAnswersWord()}, with no account.
        </p>
        <TryLink place="page" />
      </div>
      <AskSlot heading="Practice this with AMP." />
    </>
  );
}

/** The whole document of a watch page. */
export function renderWatchPage(
  page: FilmPage,
  assets: LibraryAssets,
  files: WatchFiles,
): string {
  const html = renderToStaticMarkup(
    <LibraryDocument
      page={page}
      assets={assets}
      image={{
        url: page.film.posterUrl,
        alt: `A still from the video: ${page.film.title}.`,
        width: page.film.width,
        height: page.film.height,
      }}
      data={filmPageData(page)}
      math={false}
      poster={page.film.posterUrl}
    >
      <WatchPageView page={page} files={files} />
    </LibraryDocument>,
  );
  return `<!doctype html>${html}`;
}
