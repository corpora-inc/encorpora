import { clockTime, type LibraryFilm } from "./catalog";
import { DATA } from "./contract";

/*
 * A film's box on a page (design §2.1): at rest, a finished placeholder at
 * the player's own size (the film's still where it has one, else a card
 * with its title and length) with a play button. Pressing play loads the
 * app's live player into the same box (library/film-host.ts), which draws
 * the film from its published data and plays its narration. The box holds
 * everything the player needs, baked from the manifest at build time, so
 * nothing is asked of the server and nothing loads before the press.
 */
export function FilmPlayer({
  film,
  lead = false,
}: {
  film: LibraryFilm;
  /** The page's main image (a watch page): fetched first, never lazily. */
  lead?: boolean;
}) {
  const time = clockTime(film.durationSeconds);
  return (
    <div
      className={`library-player${film.poster ? "" : " library-player--card"}`}
      {...{
        [DATA.film]: film.id,
        [DATA.filmData]: film.dataUrl,
        [DATA.filmAudio]: film.audioUrl,
        [DATA.filmTitle]: film.title,
        [DATA.filmDuration]: String(film.durationSeconds),
      }}
    >
      <div className="library-player-stage" {...{ [DATA.filmStage]: "" }} />
      <button
        type="button"
        className="library-player-start"
        aria-label={`Play ${film.title} (${time})`}
        {...{ [DATA.filmStart]: "" }}
      >
        {film.poster && (
          <img
            className="library-player-poster"
            src={film.poster.url}
            width={film.poster.width}
            height={film.poster.height}
            alt=""
            decoding="async"
            {...(lead ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
          />
        )}
        <span className="library-player-disc" aria-hidden="true" />
        <span className="library-player-card" aria-hidden="true">
          <span className="library-player-title">{film.title}</span>
          <span className="library-player-time">{time}</span>
        </span>
      </button>
    </div>
  );
}
