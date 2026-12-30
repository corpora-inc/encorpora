import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PlayGlyph } from "../../ui/PlayGlyph";

/** A film's length as a player shows it: 1:30. */
export function filmDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`;
}

/** A film's length, spoken: "1 minute 30 seconds". */
export function filmSpokenDuration(seconds: number) {
  const m = Math.floor(seconds / 60),
    s = Math.floor(seconds) % 60;
  return [
    m ? `${m} minute${m === 1 ? "" : "s"}` : "",
    s ? `${s} second${s === 1 ? "" : "s"}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * The one way a film is offered, wherever it can be played: a picture of
 * the film, then its words and, under them, the play mark and its length.
 * It plays at its own address (`…/watch/<problem>` when it is help for one
 * problem) and closes back here (the browser's history).
 *
 * In a list of films (a skill's sheet) its words are its title. In the
 * lesson it belongs to (`own`) they are "Watch lesson", beside a small
 * picture: the lesson's title is right above.
 *
 * Its look is film-card.css, a plain stylesheet the app loads at its start
 * (app/styles.ts): this module imports none, since lessons render under
 * Node too.
 */
export function FilmCard({
  templateId,
  film,
  title,
  own = false,
  row = own,
  className,
  onOpen,
  play,
  problemId,
}: {
  templateId: string;
  film: {
    duration: number;
    /** Its picture, or null when it is known to have none. Left out, the
     * card finds it by the film's `id` (content/film-posters.ts). */
    poster?: string | null;
    id?: string;
  };
  /** A listed film's words. */
  title?: string;
  /** The film of the lesson this card is in. */
  own?: boolean;
  /** Its words beside its picture, not under. */
  row?: boolean;
  className?: string;
  onOpen?: () => void;
  /** Plays it here instead (a problem over a paused game, which going to
   * the film's address would end). A modified click still opens the
   * address in a new tab. */
  play?: () => void;
  /** The problem the lesson was opened for: the film is help for it. */
  problemId?: string;
}) {
  const length = filmDuration(film.duration);
  return (
    <Link
      className={`film-card${className ? ` ${className}` : ""}`}
      {...(problemId
        ? {
            to: "/lessons/$templateId/watch/$problem",
            params: { templateId, problem: problemId },
          }
        : { to: "/lessons/$templateId/watch", params: { templateId } })}
      onClick={(event) => {
        onOpen?.();
        if (
          !play ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        play();
      }}
      data-row={row || undefined}
      {...(own
        ? {
            "data-film-link": templateId,
            "aria-label": `Watch lesson · ${length}`,
          }
        : { "data-film-card": templateId })}
    >
      <Poster film={film} />
      <span className="film-card-words">
        <span className="film-card-title">
          {own ? "Watch lesson" : title}
          {!own && (
            <span className="sr-only">
              {`, lesson film, ${filmSpokenDuration(film.duration)}`}
            </span>
          )}
        </span>
        <span className="film-card-length" aria-hidden="true">
          <PlayGlyph />
          {length}
        </span>
      </span>
    </Link>
  );
}

/** The list of pictures: a small chunk of its own, asked for once, where a
 * card was given a film and not its picture (a lesson's own film). */
let pictures: Promise<(filmId: string) => string | undefined> | undefined;
const found = new Map<string, string | null>();

/** A film's picture: its address, null when it has none, undefined while
 * the list of pictures is on its way. */
function usePicture(film: { poster?: string | null; id?: string }) {
  const given = film.poster;
  const id = film.id;
  const [picture, setPicture] = useState<string | null | undefined>(() =>
    given !== undefined ? given : id ? found.get(id) : null,
  );
  useEffect(() => {
    if (given !== undefined) return setPicture(given);
    if (!id) return setPicture(null);
    if (found.has(id)) return setPicture(found.get(id));
    let live = true;
    (pictures ??= import("../../../content/film-posters").then(
      (module) => module.filmPosterUrl,
    )).then(
      (find) => {
        found.set(id, find(id) ?? null);
        if (live) setPicture(found.get(id));
      },
      (failure) => {
        // The next card asks again; this one shows the board.
        pictures = undefined;
        console.error("The films' pictures did not load", failure);
        if (live) setPicture(null);
      },
    );
    return () => {
      live = false;
    };
  }, [given, id]);
  return picture;
}

/** The film's picture: a frame of its opening, with nothing over it. Until
 * its address is known, the paper it is drawn on. A film with no picture,
 * or one that doesn't load (offline), shows the board with the play mark
 * at its centre. */
function Poster({ film }: { film: { poster?: string | null; id?: string } }) {
  const known = usePicture(film);
  const [failed, setFailed] = useState("");
  const picture = known && known !== failed ? known : undefined;
  return (
    <span
      className="film-card-poster"
      data-film-poster={
        picture ? "picture" : known === undefined ? "wait" : "board"
      }
      aria-hidden="true"
    >
      {picture ? (
        <img
          src={picture}
          alt=""
          width={640}
          height={360}
          decoding="async"
          draggable={false}
          onError={() => {
            console.error("A film's picture did not load", picture);
            setFailed(picture);
          }}
        />
      ) : (
        known !== undefined && (
          <span className="film-card-play">
            <PlayGlyph />
          </span>
        )
      )}
    </span>
  );
}
