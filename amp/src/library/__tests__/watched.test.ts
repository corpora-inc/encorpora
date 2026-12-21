// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectorBatchSchema } from "../../analytics/library-events";
import { followFilm, type FilmReport } from "../watched";

let audio: HTMLAudioElement;
let rows: FilmReport[];
let film: ReturnType<typeof followFilm>;
const see = (state: DocumentVisibilityState) => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
};
/** The narration plays this many seconds, a quarter second at a time. */
const plays = (seconds: number) => {
  for (let step = 0; step < seconds * 4; step++) {
    audio.currentTime += 0.25;
    audio.dispatchEvent(new Event("timeupdate"));
  }
};
const jumpTo = (seconds: number) => {
  audio.currentTime = seconds;
  audio.dispatchEvent(new Event("seeking"));
  audio.dispatchEvent(new Event("timeupdate"));
};
const watched = () => rows.filter((row) => row.step === "watched");

beforeEach(() => {
  audio = document.createElement("audio");
  rows = [];
  film = followFilm(audio, (what) => rows.push(what));
});
afterEach(() => {
  film.closed();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("following a film", () => {
  it("is one row as the page is left, however often it was paused", () => {
    film.playing();
    plays(20);
    // Paused, waiting for the network or asleep: the playhead stays.
    audio.dispatchEvent(new Event("timeupdate"));
    film.playing();
    plays(15.5);
    expect(rows).toEqual([{ step: "play" }]);
    see("hidden");
    // Safari's pagehide after it adds nothing.
    window.dispatchEvent(new Event("pagehide"));
    expect(watched()).toEqual([{ step: "watched", seconds: 35, at: 35 }]);
  });

  it("counts what played, not what was jumped over", () => {
    film.playing();
    plays(5);
    jumpTo(200);
    plays(4);
    jumpTo(10);
    plays(3);
    see("hidden");
    expect(watched()).toEqual([{ step: "watched", seconds: 12, at: 13 }]);
  });

  it("counts nothing while the page is hidden, and goes on when it shows", () => {
    film.playing();
    plays(10.5);
    see("hidden");
    plays(60);
    see("visible");
    plays(5.5);
    see("hidden");
    // The half second left over from the first row is in the second.
    expect(watched()).toEqual([
      { step: "watched", seconds: 10, at: 10 },
      { step: "watched", seconds: 6, at: 76 },
    ]);
  });

  it("is reported at the end, and again for a second viewing; the end counts once", () => {
    for (let viewing = 0; viewing < 2; viewing++) {
      film.playing();
      plays(90);
      film.ended();
      jumpTo(0);
    }
    expect(rows).toEqual([
      { step: "play" },
      { step: "watched", seconds: 90, at: 90 },
      { step: "complete" },
      { step: "watched", seconds: 90, at: 90 },
    ]);
  });

  it("is reported as the film is closed, and then no more", () => {
    film.playing();
    plays(8);
    film.closed();
    plays(8);
    window.dispatchEvent(new Event("pagehide"));
    expect(watched()).toEqual([{ step: "watched", seconds: 8, at: 8 }]);
  });

  it("is nothing for a film never played", () => {
    see("hidden");
    film.ended();
    expect(watched()).toEqual([]);
  });
});

describe("its delivery", () => {
  it("leaves with the page, in a request the collector takes", async () => {
    vi.resetModules();
    const sent = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", sent);
    const { record, recordFilm } = await import("../collect");
    // The queue listens for the page being hidden before the film does, so
    // its own last send has already gone when the film reports.
    record("library_view", { kind: "film", skill: "fraction-division" });
    const other = followFilm(audio, (what) =>
      recordFilm("divide-fractions--sd", "film", what),
    );
    other.playing();
    plays(30);
    see("hidden");
    other.closed();
    const batches = sent.mock.calls.map(([, init]) => {
      expect(init.keepalive).toBe(true);
      return collectorBatchSchema.parse(JSON.parse(String(init.body)));
    });
    expect(
      batches.flatMap((batch) => batch.events).map((row) => row.props),
    ).toEqual([
      { kind: "film", skill: "fraction-division" },
      { film: "divide-fractions--sd", place: "film", step: "play" },
      { film: "divide-fractions--sd", place: "film", step: "watched", seconds: 30, at: 30 },
    ]);
  });
});
