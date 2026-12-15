import posters from "./films/posters.json";
import { FILM_CDN } from "./lesson-film-schema";

/** A poster's name: the film version it was drawn from, and its own bytes. */
export const filmPosterName = (version: string, bytesHash: string) =>
  `${version.slice(0, 8)}-${bytesHash.slice(0, 12)}`;

export const filmPosterAddress = (filmId: string, name: string) =>
  `${FILM_CDN}/amp/films/${filmId}/posters/${name}.webp`;

/** A film's picture for its card (drawn by film/posters.ts, 640 by 360): a
 * frame of its opening. Undefined until it has one. */
export function filmPosterUrl(filmId: string): string | undefined {
  const name = (posters as Record<string, string>)[filmId];
  return name ? filmPosterAddress(filmId, name) : undefined;
}
