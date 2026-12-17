import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import {
  FILM_CAPABILITY,
  lessonFilmSchema,
} from "../../../content/lesson-film-schema";
import { request } from "../../lib/api";
import { logAhead } from "../../lib/ahead";
import { qk } from "../../lib/keys";
import { queryClient } from "../../lib/query";

/** A problem type's film, as the server publishes it now. Asked again at each
 * opening; a few seconds keep the screen from asking what its route just did. */
export const lessonFilmOptions = (templateId: string) =>
  queryOptions({
    queryKey: qk.lessonFilm(templateId),
    queryFn: ({ signal }) =>
      request(
        `/problem-lessons/${encodeURIComponent(templateId)}?film=${FILM_CAPABILITY}`,
        z.object({ lesson: z.object({ film: lessonFilmSchema.optional() }) }),
        { signal },
      ),
    staleTime: 5_000,
  });
export const filmDocumentTitle = (title: string) => `${title} · AMP`;

/** The film's document title, its details read ahead of its screen. The
 * screen asks again, and says so, if this fails. */
export const filmTitleAhead = (templateId: string) =>
  queryClient.fetchQuery(lessonFilmOptions(templateId)).then(
    ({ lesson }) => lesson.film && filmDocumentTitle(lesson.film.title),
    (error: unknown) => {
      logAhead("The lesson film didn’t load ahead", error);
      return undefined;
    },
  );
