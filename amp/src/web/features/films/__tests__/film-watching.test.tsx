// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { PlayerOptions } from "../../../../../film/player";
import type { LessonFilm } from "../../../../content/lesson-film-schema";

/** A film watched in the app with nobody signed in is measured as on a
 * library page (library/watched.ts); a signed-in viewer's never is: it is in
 * the learner's record. */
const held = vi.hoisted(() => ({
  session: null as null | { accountId: string; token: string },
  options: [] as PlayerOptions[],
  recordFilm: vi.fn(),
}));
vi.mock("../../../../../film/player", () => ({
  filmClock: String,
  mountFilmPlayer: (_host: HTMLElement, options: PlayerOptions) => {
    held.options.push(options);
    return () => {};
  },
}));
vi.mock("../../../../library/collect", () => ({
  recordFilm: held.recordFilm,
}));
vi.mock("../../../lib/session", () => ({
  useSessionOrNull: () => held.session,
}));
vi.mock("../../../lib/family-cache", () => ({ useFamilyCache: () => null }));

import { LessonFilmPlayer } from "../LessonFilmPlayer";

const film = {
  id: "divide-fractions--sd",
  title: "Dividing fractions",
  version: "a".repeat(64),
  dataUrl: "https://example.com/data.json",
  audioUrl: "https://example.com/audio.mp3",
  duration: 120,
} as unknown as LessonFilm;

afterEach(() => {
  cleanup();
  held.recordFilm.mockReset();
  held.options.length = 0;
  held.session = null;
});

function watchThenClose() {
  const { unmount } = render(
    <LessonFilmPlayer
      templateId="divide-fractions"
      film={film}
      source="lessons"
      close={{ href: "/", onClose: () => {} }}
    />,
  );
  const options = held.options.at(-1)!;
  options.onPlayingChange!(true);
  for (let at = 1; at <= 42; at++) {
    options.audio!.currentTime = at;
    options.audio!.dispatchEvent(new Event("timeupdate"));
  }
  unmount();
  // Leaving the page after the film is closed adds nothing.
  window.dispatchEvent(new Event("pagehide"));
}

test("signed out: the play, then the time watched as the film is closed", () => {
  watchThenClose();
  expect(held.recordFilm.mock.calls).toEqual([
    [film.id, "app", { step: "play" }],
    [film.id, "app", { step: "watched", seconds: 42, at: 42 }],
  ]);
});

test("signed in: nothing", () => {
  held.session = { accountId: "account", token: "token" };
  watchThenClose();
  expect(held.recordFilm).not.toHaveBeenCalled();
});
