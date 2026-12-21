/** What was watched since the last report: how many seconds of the film
 * played with its page showing, and where in the film that stopped, in whole
 * seconds. */
export type Watched = { seconds: number; at: number };

/** What following one film reports: it started, it played to its end (each
 * once), and how much of it was watched up to where. */
export type FilmReport =
  | { step: "play" }
  | { step: "complete" }
  | ({ step: "watched" } & Watched);

/** The most one report holds: the collector's own bound. */
export const MAX_WATCHED_SECONDS = 3600;

/** A playing film's `timeupdate` comes several times a second, once a second
 * at worst. A longer step is a jump along the film, not watching. */
const LONGEST_STEP = 2;

/**
 * Follows the watching of one film, on a library page (film-host.ts) or in
 * the app (web/features/films/LessonFilmPlayer.tsx), by its narration's
 * playhead: a pause, a wait for the network, a jump along the film and a
 * laptop asleep add nothing, and a film played faster counts the film's own
 * seconds. What was watched is reported when the page is hidden or left, and
 * when the film ends or is closed, so a viewing is a row or two however often
 * it is paused. The reports of a viewing add up to its time, and the last one
 * says where it stopped.
 *
 * Time with the page hidden isn't watching, as for active time in the app
 * (web/lib/student-activity.ts).
 */
export function followFilm(
  audio: HTMLAudioElement,
  report: (what: FilmReport) => void,
) {
  let started = false;
  let completed = false;
  let showing = document.visibilityState !== "hidden";
  /** Where the playhead was last seen. */
  let from = audio.currentTime;
  let watched = 0;
  const jumped = () => {
    from = audio.currentTime;
  };
  const moved = () => {
    const step = audio.currentTime - from;
    if (showing && step > 0 && step <= LONGEST_STEP) watched += step;
    jumped();
  };
  const send = () => {
    moved();
    const seconds = Math.min(Math.floor(watched), MAX_WATCHED_SECONDS);
    if (seconds < 1) return;
    // The part of a second left over counts in the next report.
    watched -= seconds;
    report({
      step: "watched",
      seconds,
      at: Math.min(Math.floor(audio.currentTime), MAX_WATCHED_SECONDS),
    });
  };
  const shown = () => {
    if (document.visibilityState === "hidden") {
      send();
      showing = false;
    } else {
      jumped();
      showing = true;
    }
  };
  audio.addEventListener("timeupdate", moved);
  audio.addEventListener("seeking", jumped);
  document.addEventListener("visibilitychange", shown);
  // Safari can leave a page without hiding it first.
  addEventListener("pagehide", send);
  return {
    /** Playback started. */
    playing() {
      if (started) return;
      started = true;
      report({ step: "play" });
    },
    /** The film played to its end. */
    ended() {
      send();
      if (completed) return;
      completed = true;
      report({ step: "complete" });
    },
    /** The film is closed while its page stays: its last report. Call it
     * before the player lets go of the narration. */
    closed() {
      send();
      audio.removeEventListener("timeupdate", moved);
      audio.removeEventListener("seeking", jumped);
      document.removeEventListener("visibilitychange", shown);
      removeEventListener("pagehide", send);
    },
  };
}
