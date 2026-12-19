import { Link } from "@tanstack/react-router";
import type { LessonFilm } from "../../../content/lesson-film-schema";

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

/** The way into a problem type's film, which plays at its own address
 * (`…/watch/<problem>` when it is help for one problem) and closes back
 * here (the browser's history). A card at a lesson's top, or a secondary button in an
 * action row ("Watch lesson · 1:30", beside Try). */
export function FilmLink({
  templateId,
  film,
  onOpen,
  play,
  problemId,
  button,
}: {
  templateId: string;
  film: Pick<LessonFilm, "duration" | "teacher">;
  onOpen?: () => void;
  /** Plays it here instead (a problem over a paused game, which going to
   * the film's address would end). A modified click still opens the
   * address in a new tab. */
  play?: () => void;
  /** The problem the lesson was opened for: the film is help for it. */
  problemId?: string;
  /** A secondary button in an action row: its class, from the caller that
   * draws the row (ui/Button's buttonClass). Passed in, so this module, which
   * lessons render under Node too, imports no stylesheet. */
  button?: string;
}) {
  return (
    <Link
      className={button ?? "lesson-film-link"}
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
      data-film-link={templateId}
    >
      {button ? (
        <>
          <span aria-hidden="true" className="lesson-film-glyph">
            ▶
          </span>
          <span>
            Watch lesson
            <span className="lesson-film-meta">
              {" "}
              · {filmDuration(film.duration)}
            </span>
          </span>
        </>
      ) : (
        <>
          <span aria-hidden="true">▶</span>
          <span>
            Watch lesson{" "}
            <span className="lesson-film-meta">
              {filmDuration(film.duration)} · {film.teacher}
            </span>
          </span>
        </>
      )}
    </Link>
  );
}
