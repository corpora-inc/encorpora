// @vitest-environment jsdom
/*
 * A page's film box in the browser (library/film-host.ts): nothing of the
 * player before a visitor reaches for it; reaching warms its code only;
 * the press mounts the app's live player inline, under the placeholder,
 * with the narration element made in the press; the placeholder steps aside
 * once the film plays (or can't); play and end are reported once each.
 * Layout (the same box, phone and desktop, keys) is checked in a real
 * browser: scripts/verify-library-ui.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DATA } from "../contract";
import type { ImportPlayer } from "../film-host";
import type { FilmReport } from "../watched";
import type { PlayerOptions } from "../../../film/player";

const FILM = {
  id: "count-objects",
  data: "https://d38iwc9748jekz.cloudfront.net/amp/films/count-objects/v/data.json",
  audio: "https://d38iwc9748jekz.cloudfront.net/amp/films/count-objects/v/audio.m4a",
};
const PLAYER = "/assets/library-film-00000000.js";
const SHEETS = ["/assets/library-film-00000000.css", "/assets/library-katex-00000000.css"];

function page() {
  document.head.innerHTML = `
    <meta name="${DATA.filmPlayerMeta}" content="${PLAYER}">
    ${SHEETS.map((href) => `<meta name="${DATA.filmCssMeta}" content="${href}">`).join("")}`;
  document.body.innerHTML = `
    <div class="library-player" ${DATA.film}="${FILM.id}" ${DATA.filmData}="${FILM.data}"
      ${DATA.filmAudio}="${FILM.audio}" ${DATA.filmTitle}="Count objects" ${DATA.filmDuration}="90.01">
      <div class="library-player-stage" ${DATA.filmStage}=""></div>
      <button type="button" ${DATA.filmStart}="">Play</button>
    </div>`;
  return {
    box: document.querySelector<HTMLElement>(`[${DATA.film}]`)!,
    start: document.querySelector<HTMLButtonElement>(`[${DATA.filmStart}]`)!,
    stage: document.querySelector<HTMLElement>(`[${DATA.filmStage}]`)!,
  };
}

/** The stylesheets the host linked, each loaded as the browser would. */
function sheetsLoad() {
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
  for (const link of links) link.dispatchEvent(new Event("load"));
  return links.map((link) => link.getAttribute("href"));
}

let mounted: { host: HTMLElement; options: PlayerOptions }[];
let load: ReturnType<typeof vi.fn<ImportPlayer>>;
let reported: [string, FilmReport["step"]][];
let filmBoxes: typeof import("../film-host").filmBoxes;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  vi.resetModules();
  ({ filmBoxes } = await import("../film-host"));
  mounted = [];
  reported = [];
  load = vi.fn<ImportPlayer>(async () => ({
    mountFilmPlayer: (host: HTMLElement, options: PlayerOptions) => {
      mounted.push({ host, options });
      return () => {};
    },
  }));
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() =>
    Promise.reject(new DOMException("no source", "NotSupportedError")),
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(console, "debug").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a film box", () => {
  it("fetches nothing of the player, or the film, at rest", async () => {
    page();
    filmBoxes((film, { step }) => reported.push([film, step]), load);
    await flush();
    expect(load).not.toHaveBeenCalled();
    expect(document.querySelector('link[rel="stylesheet"]')).toBeNull();
    expect(document.querySelector("audio")).toBeNull();
    expect(mounted).toEqual([]);
  });

  it("warms the player's code, and only its code, when reached for", async () => {
    const { start, box } = page();
    filmBoxes(() => {}, load);
    start.dispatchEvent(new Event("pointerenter"));
    expect(load).toHaveBeenCalledWith(PLAYER);
    expect(sheetsLoad()).toEqual(SHEETS);
    await flush();
    // No film: no player mounted, no narration, nothing of the film named.
    expect(mounted).toEqual([]);
    expect(document.querySelector("audio")).toBeNull();
    expect(box.hasAttribute(DATA.filmState)).toBe(false);
    // Reaching again fetches nothing twice.
    start.dispatchEvent(new Event("focus"));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("mounts the app's player inline on a press, with the narration made in the press", async () => {
    const { start, box, stage } = page();
    filmBoxes((film, { step }) => reported.push([film, step]), load);
    start.click();
    // The press itself readies an element to play through.
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(box.getAttribute(DATA.filmState)).toBe("starting");
    sheetsLoad();
    await flush();
    expect(mounted).toHaveLength(1);
    const { host, options } = mounted[0]!;
    expect(host).toBe(stage);
    expect(options).toMatchObject({
      dataUrl: FILM.data,
      audioUrl: FILM.audio,
      title: "Count objects",
      duration: 90.01,
      autoplay: true,
    });
    expect(options.audio).toBeInstanceOf(HTMLAudioElement);
    // Inline on a page: no way out to the app, no report sheet.
    expect(options.close).toBeUndefined();
    expect(options.report).toBeUndefined();
    expect(options.backHref).toBeUndefined();
    // A second press while it loads mounts nothing more.
    start.click();
    await flush();
    expect(mounted).toHaveLength(1);
  });

  it("steps aside once the film plays, and reports play and end once each", async () => {
    const { start, box } = page();
    filmBoxes((film, { step }) => reported.push([film, step]), load);
    start.click();
    sheetsLoad();
    await flush();
    const { options } = mounted[0]!;
    expect(box.getAttribute(DATA.filmState)).toBe("starting");
    options.onPlayingChange!(true);
    expect(box.getAttribute(DATA.filmState)).toBe("playing");
    expect(start.tabIndex).toBe(-1);
    expect(start.getAttribute("aria-hidden")).toBe("true");
    options.onPlayingChange!(false);
    options.onPlayingChange!(true);
    options.onEnded!();
    options.onEnded!();
    expect(reported).toEqual([
      [FILM.id, "play"],
      [FILM.id, "complete"],
    ]);
  });

  it("follows the narration it handed the player: what was watched, and where it stopped", async () => {
    const { start } = page();
    const rows: unknown[] = [];
    filmBoxes((film, what) => rows.push([film, what]), load);
    start.click();
    sheetsLoad();
    await flush();
    const { options } = mounted[0]!;
    options.onPlayingChange!(true);
    for (let at = 1; at <= 3; at++) {
      options.audio!.currentTime = at;
      options.audio!.dispatchEvent(new Event("timeupdate"));
    }
    window.dispatchEvent(new Event("pagehide"));
    expect(rows).toEqual([
      [FILM.id, { step: "play" }],
      [FILM.id, { step: "watched", seconds: 3, at: 3 }],
    ]);
  });

  it("shows the player's own message when the film can't load", async () => {
    const { start, box } = page();
    filmBoxes((film, { step }) => reported.push([film, step]), load);
    start.click();
    sheetsLoad();
    await flush();
    mounted[0]!.options.onError!();
    expect(box.getAttribute(DATA.filmState)).toBe("playing");
    expect(reported).toEqual([]);
  });

  it("shows the player's own state after a long wait", async () => {
    vi.useFakeTimers();
    const { start, box } = page();
    filmBoxes(() => {}, load);
    start.click();
    sheetsLoad();
    await vi.advanceTimersByTimeAsync(9_000);
    expect(box.getAttribute(DATA.filmState)).toBe("starting");
    await vi.advanceTimersByTimeAsync(1_500);
    expect(box.getAttribute(DATA.filmState)).toBe("playing");
  });

  it("comes back to rest, and says why, when the player can't load", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    load.mockRejectedValueOnce(new Error("offline"));
    const { start, box } = page();
    filmBoxes(() => {}, load);
    start.click();
    await flush();
    expect(box.hasAttribute(DATA.filmState)).toBe(false);
    expect(error).toHaveBeenCalledWith(
      "AMP library: the film player didn't load",
      expect.any(Error),
    );
    // A second press tries again.
    start.click();
    sheetsLoad();
    await flush();
    expect(mounted).toHaveLength(1);
  });
});
