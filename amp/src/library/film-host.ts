import { DATA } from "./contract";

/*
 * A page's films (library/film-player.tsx), in the browser. At rest a box
 * is its placeholder and nothing of the player is fetched. Reaching for it
 * (a pointer over it, a touch, focus) warms the player's code; the press
 * loads the app's live player (web/library-film.ts, film/player.ts) into
 * the same box, under the placeholder, which steps aside once the film
 * plays. The film's data and narration load only after the press.
 *
 * The player runs as it does in the app, inline instead of over the screen:
 * its box is the box on the page (library.css), it takes focus so keys
 * reach it (Space plays and pauses), and it has no close or report.
 */

/** What a box reports: its film started, and played to its end. */
export type FilmStep = "play" | "complete";
type Player = typeof import("../web/library-film");

/** Shown the player's own state (loading, or a way to retry) after this
 * long without the film starting, in place of the placeholder. */
const PATIENCE_MS = 10_000;

let player: Promise<Player> | undefined;

/** How the player's module is fetched: the browser's `import()` (a test
 * stands in its own). */
export type ImportPlayer = (url: string) => Promise<Player>;
const importPlayer: ImportPlayer = (url) => import(/* @vite-ignore */ url);

function sheet(href: string): Promise<void> {
  const linked = [
    ...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
  ].some((link) => link.getAttribute("href") === href);
  if (linked) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`${href} didn't load`));
    document.head.append(link);
  });
}

/** The player's module and stylesheets, once for the page: its code only,
 * never a film's data or narration. */
function loadPlayer(load: ImportPlayer): Promise<Player> {
  return (player ??= (async () => {
    const entry = document.querySelector<HTMLMetaElement>(
      `meta[name="${DATA.filmPlayerMeta}"]`,
    )?.content;
    if (!entry) throw new Error("This page names no film player");
    const sheets = [
      ...document.querySelectorAll<HTMLMetaElement>(
        `meta[name="${DATA.filmCssMeta}"]`,
      ),
    ].map((meta) => meta.content);
    const [module] = await Promise.all([load(entry), ...sheets.map(sheet)]);
    return module;
  })().catch((error: unknown) => {
    player = undefined;
    throw error;
  }));
}

/** One box: its placeholder, then the player. */
function setUp(
  box: HTMLElement,
  report: (film: string, step: FilmStep) => void,
  load: ImportPlayer,
) {
  const start = box.querySelector<HTMLButtonElement>(`[${DATA.filmStart}]`);
  const stage = box.querySelector<HTMLElement>(`[${DATA.filmStage}]`);
  if (!start || !stage) return;
  const film = box.getAttribute(DATA.film)!;
  const warm = () => {
    loadPlayer(load).catch((error: unknown) =>
      console.warn("AMP library: the film player didn't load ahead", error),
    );
  };
  for (const event of ["pointerenter", "focus", "touchstart"] as const)
    start.addEventListener(event, warm, { once: true, passive: true });

  start.addEventListener("click", () => {
    if (box.hasAttribute(DATA.filmState)) return;
    box.setAttribute(DATA.filmState, "starting");
    // Made in the press, so the browser lets it play once the film is
    // ready, after the code and the data have loaded (Safari allows only
    // an element first played in a press).
    const audio = document.createElement("audio");
    audio.play().catch((error: unknown) => {
      // Expected: it has no source yet, and is paused at once. The press
      // is what counts.
      console.debug("AMP library: narration readied", error);
    });
    audio.pause();
    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      clearTimeout(patience);
      box.setAttribute(DATA.filmState, "playing");
      start.tabIndex = -1;
      start.setAttribute("aria-hidden", "true");
    };
    const patience = setTimeout(show, PATIENCE_MS);
    let played = false;
    let completed = false;
    loadPlayer(load)
      .then(({ mountFilmPlayer }) => {
        mountFilmPlayer(stage, {
          dataUrl: box.getAttribute(DATA.filmData)!,
          audioUrl: box.getAttribute(DATA.filmAudio)!,
          title: box.getAttribute(DATA.filmTitle) ?? undefined,
          duration: Number(box.getAttribute(DATA.filmDuration)) || undefined,
          audio,
          autoplay: true,
          onPlayingChange: (playing) => {
            if (!playing) return;
            show();
            if (played) return;
            played = true;
            report(film, "play");
          },
          onEnded: () => {
            if (completed) return;
            completed = true;
            report(film, "complete");
          },
          onError: show,
        });
      })
      .catch((error: unknown) => {
        console.error("AMP library: the film player didn't load", error);
        clearTimeout(patience);
        box.removeAttribute(DATA.filmState);
      });
  });
}

/** Every film box on the page. */
export function filmBoxes(
  report: (film: string, step: FilmStep) => void,
  load: ImportPlayer = importPlayer,
) {
  for (const box of document.querySelectorAll<HTMLElement>(`[${DATA.film}]`))
    setUp(box, report, load);
}
