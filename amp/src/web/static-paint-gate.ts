/*
 * The public pages' pre-paint gate (docs/seo.md, "First paint"): a classic
 * script in the head of the school, research and comparison documents, run
 * before the body is parsed, so what it decides is in place before the first
 * paint. External, since the content policy allows no inline script. It
 * decides whether the page's static copy is this visitor's first paint
 * (web/static-paint-rule.ts). Without it, nothing paints early.
 *
 * While the copy is the page, a tap on one of its links or buttons is held
 * for the app, which makes it on its own screen once that is up
 * (app/static-paint.ts): the same navigation, the same events, the visit's
 * campaign kept. A link to another site, an in-page anchor and a click that
 * opens a new tab go at once.
 */
import {
  STATIC_CLICK_ATTRIBUTE,
  STATIC_PAINT_ATTRIBUTE,
  staticPaintHere,
} from "./static-paint-rule";

const html = document.documentElement;
html.setAttribute(STATIC_PAINT_ATTRIBUTE, staticPaintHere());
addEventListener(
  "click",
  (event) => {
    if (
      html.getAttribute(STATIC_PAINT_ATTRIBUTE) !== "on" ||
      event.button ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const control = (event.target as Element).closest?.("a[href],button");
    if (
      !control?.closest("[data-static-words]") ||
      (control instanceof HTMLAnchorElement &&
        (control.origin !== location.origin ||
          control.getAttribute("href")!.startsWith("#")))
    )
      return;
    event.preventDefault();
    document
      .querySelector(`[${STATIC_CLICK_ATTRIBUTE}]`)
      ?.removeAttribute(STATIC_CLICK_ATTRIBUTE);
    control.setAttribute(STATIC_CLICK_ATTRIBUTE, "");
  },
  true,
);
