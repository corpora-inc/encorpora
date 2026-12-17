import {
  STATIC_CLICK_ATTRIBUTE,
  STATIC_PAINT_ATTRIBUTE,
} from "../static-paint-rule";

/*
 * A public page's static copy as its first paint (docs/seo.md, "First
 * paint"). The school, research and comparison documents carry their
 * screens, prerendered, and the pre-paint gate (web/static-paint-gate.ts)
 * paints that copy for a visitor whose first screen it is. It lies over
 * `#root` while the app loads; the app renders its own screen beneath it,
 * the same screen, and the copy leaves in one frame once that screen is up.
 * Nothing moves and nothing flashes: what was in view stays in view, where
 * the reader has scrolled it.
 */

const html = document.documentElement;
/** The page the copy is: the address the document loaded at. */
const paintedPath = trim(location.pathname);
let copy: Element | null | undefined;

function trim(path: string) {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/** The static copy while it is the page; null when there is none, the gate
 * said off, or it has left. */
export function staticPaint(): Element | null {
  copy ??=
    html.getAttribute(STATIC_PAINT_ATTRIBUTE) === "on"
      ? document.querySelector("[data-static-words]")
      : null;
  return copy?.isConnected ? copy : null;
}

/** Whether the app's screen at `pathname` is still under the copy of its
 * own page: the router leaves the scroll where the reader has it
 * (app/router.tsx `scrollRestoration`). */
export function underStaticPaint(pathname: string) {
  return !!staticPaint() && trim(pathname) === paintedPath;
}

const CONTROLS = "a[href],button";
const same = (a: Element, b: Element) =>
  a.tagName === b.tagName &&
  a.getAttribute("href") === b.getAttribute("href") &&
  a.textContent === b.textContent;

/** The screen's own control for one of the copy's: the same markup, so the
 * one at the same place among the controls, or else the first that matches. */
export function counterpart(
  copy: Element,
  control: Element,
  root: Element,
): HTMLElement | null {
  const index = [...copy.querySelectorAll(CONTROLS)].indexOf(control);
  const controls = [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter(
    (candidate) => !copy.contains(candidate),
  );
  const placed = controls[index];
  return placed && same(placed, control)
    ? placed
    : (controls.find((candidate) => same(candidate, control)) ?? null);
}

/** The app's screen is up beneath it: the copy leaves. Nothing arrives, so
 * nothing fades in (ui/LoadingScreen.tsx `markArrival`). Keyboard focus moves
 * to the screen's own control, and a tap held while the copy was the page
 * (web/static-paint-gate.ts) is made there. */
function release(root: HTMLElement) {
  const element = staticPaint();
  if (!element) return;
  const focused = element.contains(document.activeElement)
    ? document.activeElement
    : null;
  const tapped = element.querySelector(`[${STATIC_CLICK_ATTRIBUTE}]`);
  const focus = focused && counterpart(element, focused, root);
  const tap = tapped && counterpart(element, tapped, root);
  element.remove();
  html.removeAttribute("data-arriving");
  html.removeAttribute(STATIC_PAINT_ATTRIBUTE);
  focus?.focus({ preventScroll: true });
  if (tapped && !tap)
    console.warn("AMP: a tap on the page's copy has no control on its screen", tapped);
  // After the render that called this has finished.
  if (tap) setTimeout(() => tap.click());
}

/** A full screen's loading wave in `#root` (the router's pending screen):
 * the app's screen isn't up yet. */
const waiting = (root: HTMLElement) =>
  !!root.querySelector(
    '.app-loading[aria-busy="true"]:not(.app-loading-overlay)',
  );

/**
 * Removes the copy once the router has rendered its first screen and no
 * loading wave remains in `#root`. Called once, as the app starts. The
 * check runs in the same task as the render (the router's `onRendered`,
 * or a mutation observer's microtask), so the browser never paints a frame
 * in between.
 */
export function releaseOnFirstScreen(router: {
  subscribe: (event: "onRendered", listener: () => void) => () => void;
}) {
  if (!staticPaint()) return;
  const stop = router.subscribe("onRendered", () => {
    stop();
    const root = document.getElementById("root");
    if (!root || !waiting(root)) return release(root ?? document.body);
    const observer = new MutationObserver(() => {
      if (waiting(root)) return;
      observer.disconnect();
      release(root);
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-busy", "class"],
    });
  });
}
