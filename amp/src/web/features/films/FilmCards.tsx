import { Link } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import { filmDuration, filmSpokenDuration } from "./FilmLink";
import type { SkillFilm } from "./skill-films";
import styles from "./FilmCards.module.css";

/**
 * A skill's films as compact cards: a picture of the film with a play glyph
 * and its length, the problem type's title with it. Each plays in the lesson
 * player, at its own address, and comes back here. One film is a row, its
 * title beside its picture; several are a grid on a desktop sheet and a
 * strip that scrolls sideways on a phone; with no films, nothing.
 */
export function FilmCards({
  films,
  area,
}: {
  films: readonly SkillFilm[];
  /** The skill's area on the map (pathways/model.ts `areaSlot`): the poster's hue. */
  area: number;
}) {
  if (!films.length) return null;
  return (
    <ul
      className={styles.cards}
      style={{ "--area": `var(--atlas-area-${area})` } as CSSProperties}
      data-film-cards={films.length}
      data-single={films.length === 1 || undefined}
    >
      {films.map((film) => (
        <li key={film.templateId}>
          <Link
            className={styles.card}
            to="/lessons/$templateId/watch"
            params={{ templateId: film.templateId }}
            data-film-card={film.templateId}
          >
            <Poster film={film} alone={films.length === 1} />
            <span className={styles.words}>
              <span className={styles.title}>
                {film.title}
                <span className="sr-only">
                  {`, lesson film, ${filmSpokenDuration(film.duration)}`}
                </span>
              </span>
              {films.length === 1 && (
                <span className={styles.length} aria-hidden="true">
                  <PlayGlyph />
                  {filmDuration(film.duration)}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The film's picture: a frame of its opening, its length and the play glyph
 * in the corner (a film alone has them beside it, and its picture whole). A
 * film with no picture, or one that doesn't load (offline), shows the board
 * with the glyph at its centre. */
function Poster({ film, alone }: { film: SkillFilm; alone: boolean }) {
  const [failed, setFailed] = useState("");
  const picture = film.poster !== failed ? film.poster : undefined;
  return (
    <span
      className={styles.poster}
      data-film-poster={picture ? "picture" : "board"}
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
        <span className={styles.play}>
          <PlayGlyph />
        </span>
      )}
      {!alone && (
        <span className={styles.duration}>
          {picture && <PlayGlyph />}
          {filmDuration(film.duration)}
        </span>
      )}
    </span>
  );
}
const PlayGlyph = () => (
  <svg viewBox="0 0 24 24">
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
);
