import { createRequire } from "node:module";

type Dom = {
  window: Window & typeof globalThis;
  reconfigure(options: { url: string }): void;
};
const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string, options: { url: string; pretendToBeVisual: boolean }) => Dom;
};

/** A media query that matches nothing: the prerender is no particular
 * screen, theme or motion preference. */
const noMatch = (media: string) => ({
  matches: false,
  media,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
});

/**
 * A browser window for build-time rendering (scripts/build-prerender.ts):
 * the screens' modules read `window`, `document` and storage as they load,
 * as in a browser. Only names Node lacks are added, so Node's own `fetch`,
 * `URL` and events stay. `go` moves the window to a page's address.
 */
export function prerenderWindow(url: string) {
  const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
    url,
    pretendToBeVisual: true,
  });
  const window = dom.window;
  Object.assign(window, { matchMedia: noMatch });
  const global = globalThis as Record<string, unknown>;
  global.window = window;
  for (const key of Object.getOwnPropertyNames(window))
    if (!(key in global))
      Object.defineProperty(global, key, {
        configurable: true,
        get: () => (window as unknown as Record<string, unknown>)[key],
      });
  return { go: (next: string) => dom.reconfigure({ url: next }) };
}
