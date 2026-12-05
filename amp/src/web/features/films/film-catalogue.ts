import { queryOptions } from "@tanstack/react-query";
import type { LessonFilm } from "../../../content/lesson-film-schema";
import { qk } from "../../lib/keys";

/** Every published film, by the problem type it plays for. */
export type FilmCatalogue = Readonly<Record<string, LessonFilm>>;

/**
 * The film catalogue (content/films/manifest.json) is its own chunk, loaded
 * where films are listed: a skill's sheet and search. It grows with every
 * film, so practice and the app's first screens never carry it. A screen
 * that lists films waits for it with the rest of what it shows, so a film
 * never appears after the screen has painted.
 */
export const filmCatalogueOptions = queryOptions({
  queryKey: qk.filmCatalogue(),
  queryFn: (): Promise<FilmCatalogue> =>
    import("../../../content/lesson-films").then(
      (module) => module.lessonFilms,
    ),
  staleTime: Infinity,
  gcTime: Infinity,
  retry: 2,
});
