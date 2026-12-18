import { clockTime, type LibraryFilm } from "./catalog";
import { DATA } from "./contract";

/*
 * A film's box on a page (design §2.1): at rest, a finished placeholder at
 * the player's own size (a card with the film's title and length, and its
 * still where it has one, in the light theme) with a play button. Pressing
 * play loads the app's live player into the same box (library/film-host.ts), which draws
 * the film from its published data and plays its narration. The box holds
 * everything the player needs, baked from the manifest at build time, so
 * nothing is asked of the server and nothing loads before the press.
 */
export function FilmPlayer({ film }: { film: LibraryFilm }) {
  const time = clockTime(film.durationSeconds);
  return (
    <div
      className={`library-player${film.poster ? " library-player--still" : ""}`}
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
        // Its name holds the card's own words, in their order (WCAG 2.5.3).
        aria-label={`Play ${film.title} ${time}`}
        {...{ [DATA.filmStart]: "" }}
      >
        {film.poster && (
          // A background (library.css), so the dark theme, which shows the
          // card in its place, never fetches it.
          <span
            className="library-player-still"
            aria-hidden="true"
            style={{ ["--library-still" as string]: `url("${film.poster.url}")` }}
          />
        )}
        <span className="library-player-disc" aria-hidden="true" />
        <span className="library-player-card" aria-hidden="true">
          <span className="library-player-title">{film.title}</span>{" "}
          <span className="library-player-time">{time}</span>
        </span>
      </button>
    </div>
  );
}
