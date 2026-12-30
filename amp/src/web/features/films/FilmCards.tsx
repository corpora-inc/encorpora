import type { CSSProperties } from "react";
import { FilmCard } from "./FilmCard";
import type { SkillFilm } from "./skill-films";
import "./film-card.css";
import styles from "./FilmCards.module.css";

/**
 * A skill's films as compact cards (FilmCard.tsx): a picture of the film,
 * the problem type's title, then the play mark and its length. Each plays
 * in the lesson player, at its own address, and comes back here. One film
 * is a row, its title beside its picture; several are two to a row at every
 * width, each whole; with no films, nothing.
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
  const single = films.length === 1;
  return (
    <ul
      className={styles.cards}
      style={{ "--area": `var(--atlas-area-${area})` } as CSSProperties}
      data-film-cards={films.length}
      data-single={single || undefined}
    >
      {films.map((film) => (
        <li key={film.templateId}>
          <FilmCard
            templateId={film.templateId}
            film={{ duration: film.duration, poster: film.poster ?? null }}
            title={film.title}
            row={single}
          />
        </li>
      ))}
    </ul>
  );
}
