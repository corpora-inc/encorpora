import main from "katex/dist/fonts/KaTeX_Main-Regular.woff2?url";
import mathItalic from "katex/dist/fonts/KaTeX_Math-Italic.woff2?url";
import mainBold from "katex/dist/fonts/KaTeX_Main-Bold.woff2?url";

// Start the math fonts with the app, not when the first problem renders them:
// a late font reflows the prompt and moves it after the first paint.
export function preloadMathFonts() {
  for (const href of [main, mathItalic, mainBold]) {
    if (
      Array.from(
        document.querySelectorAll<HTMLLinkElement>(
          'link[rel="preload"][as="font"]',
        ),
      ).some((link) => link.href === new URL(href, document.baseURI).href)
    )
      continue;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "font";
    link.type = "font/woff2";
    link.crossOrigin = "anonymous";
    link.href = href;
    document.head.append(link);
  }
}

/** A typeset formula's font faces, as KaTeX's stylesheet declares them. */
const mathFaces = () =>
  typeof document === "undefined" || !document.fonts
    ? []
    : [...document.fonts].filter((face) => /KaTeX_/.test(face.family));

let ready: Promise<void> | undefined;
/**
 * Every math font face, loaded: resolved once each has its file (or failed,
 * which is logged). Fetching the files early (`preloadMathFonts`) is not
 * enough. A face starts loading only when text first uses it, and finishes a
 * frame or more after that text has painted in the fallback's widths; the
 * formula then takes its real width, and whatever is sized by it (a picker
 * as wide as its widest equation, a labelled answer row) moves under the
 * learner. Loading the faces themselves, ahead of the first formula, makes
 * every formula's box final in the frame it first paints, for the faces a
 * problem happens to use as much as for the common three.
 */
export function mathFontsReady(): Promise<void> {
  if (ready) return ready;
  const faces = mathFaces();
  // Before the stylesheet is in (or where there are no fonts to load): not
  // settled, so the next caller looks again.
  if (!faces.length) return Promise.resolve();
  ready = Promise.all(
    faces.map((face) =>
      face.load().catch((error: unknown) => {
        console.warn(`A math font didn’t load: ${face.family}`, error);
      }),
    ),
  ).then(() => undefined);
  return ready;
}

/** How long a screen with math waits for its fonts before it paints. */
export const MATH_FONT_WAIT_MS = 3_000;
/** For a route's loader: the math fonts, or the wait's end on a network too
 * slow to bring them (the formulas then settle when their fonts arrive, as
 * they did before, rather than holding the problem back). */
export function mathFontsBeforePaint(wait = MATH_FONT_WAIT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    mathFontsReady(),
    new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        console.warn("Math fonts were not ready before the screen painted");
        resolve();
      }, wait);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Start the fonts once: the faces fetch their own files, and a preload link
 * added beside them fetches the common three a second time. The links are for
 * a page whose stylesheet is not in yet, so has no faces to load. */
export function startMathFonts() {
  if (!mathFaces().length) preloadMathFonts();
  void mathFontsReady();
}

/** Screens that draw no math: the way in and the public pages. */
const QUIET = /^\/(?:sign-in|sign-up|schools|research|versus)(?:\/|$)/;
export const showsNoMath = (pathname: string) => QUIET.test(pathname);

/** How long after the page's load a screen with no math starts the fonts. */
export const QUIET_FONT_DELAY_MS = 1_000;
let waiting = false;
/**
 * Start the math fonts for the screen at `pathname`. A screen that may show
 * math starts them now. One that shows none (`showsNoMath`) starts them a
 * moment after the page has loaded: the faces nothing on it draws (250 KB
 * on a public page; 190 KB on sign-in, whose document preloads three) no
 * longer share a phone's connection with the screen's own code, styles and
 * pictures, and they are still in before a visitor moves on. A move to a
 * screen with math before then starts them at once (boot.tsx, on each
 * resolved address), and that screen's loader waits for them
 * (`mathFontsBeforePaint`), as on any cold load.
 *
 * `/` may be the pitch, which shows no math (its document leaves the
 * preloads out, scripts/build-home-document.ts): boot.tsx starts them once
 * `/` resolves to the app.
 */
export function startMathFontsFor(pathname: string) {
  if (!showsNoMath(pathname)) return startMathFonts();
  if (waiting) return;
  waiting = true;
  // The faces only: each fetches its own file, and a preload link added
  // beside it would fetch the common three a second time.
  const later = () =>
    setTimeout(() => void mathFontsReady(), QUIET_FONT_DELAY_MS);
  if (document.readyState === "complete") later();
  else addEventListener("load", later, { once: true });
}
if (typeof location !== "undefined" && location.pathname !== "/")
  startMathFontsFor(location.pathname);
