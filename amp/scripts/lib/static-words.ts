import { createRequire } from "node:module";

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: { document: Document } };
};

/** Marks a page's static words in its document (docs/seo.md). The app's
 * document runtime removes them once it starts (app/document-runtime.ts). */
export const STATIC_WORDS_ATTRIBUTE = "data-static-words";

/** A page's words and structured data, in the document itself, for crawlers
 * that don't run the app. */
export type StaticWords = {
  /** One element, carrying `className`. */
  html: string;
  className: string;
  /** Its reading styles, for a browser without JavaScript. */
  styles: string;
  data: readonly object[];
  /** Marks the structured data, for a screen that replaces its own. */
  dataAttribute?: string;
  /** Stylesheets only a browser without JavaScript loads: the screen's own,
   * so the words look as the screen does. */
  noscriptSheets?: readonly string[];
};

const jsonLd = (entry: object, attribute?: string) =>
  `<script type="application/ld+json"${attribute ? ` ${attribute}=""` : ""}>${JSON.stringify(entry).replace(/</g, "\\u003c")}</script>`;

/**
 * The document with the page's words after `#root`. A browser running the
 * app never paints them: a stylesheet in the head hides them before the first
 * paint, and the app removes them when it starts, so the browser paints the
 * loading wave and then the page, never a third layout, and `#root` keeps the
 * wave as its only child for the entry guard. Without JavaScript, the
 * noscript style shows them.
 *
 * Hidden by a stylesheet, never the `hidden` attribute: text extractors that
 * crawlers use (Readability among them) drop elements marked hidden, and
 * don't read stylesheets.
 */
export function withStaticWords(html: string, words: StaticWords): string {
  const holder = new JSDOM("").window.document.createElement("div");
  holder.innerHTML = words.html;
  const element = holder.firstElementChild;
  if (!element || holder.childElementCount !== 1 || !element.classList.contains(words.className))
    throw new Error(`Static words are not one .${words.className} element`);
  if (element.hasAttribute("hidden"))
    throw new Error(`Static words .${words.className} are marked hidden`);
  element.setAttribute(STATIC_WORDS_ATTRIBUTE, "");
  if (html.includes(STATIC_WORDS_ATTRIBUTE)) throw new Error("The document already has static words");
  const body = /(<div id="root">[\s\S]*<\/div>)(\s*<\/body>)/;
  if (!body.test(html)) throw new Error("The document's body is not #root alone");
  const head = [
    `<style>.${words.className}{display:none}\n${words.styles}</style>`,
    ...words.data.map((entry) => jsonLd(entry, words.dataAttribute)),
    // A parser with scripting on reads <noscript> as text, so it goes in last.
    `<noscript>${(words.noscriptSheets ?? [])
      .map((href) => `<link rel="stylesheet" href="${href}">`)
      .join("")}<style>.${words.className}{display:block}</style></noscript>`,
  ].join("\n");
  return html
    .replace("</head>", () => `${head}\n</head>`)
    .replace(body, (_, root: string, end: string) => `${root}\n${element.outerHTML}${end}`);
}

/** The prerendered screens' wrapper (scripts/build-prerender.ts). */
export const PRERENDER_CLASS = "amp-static";
/** Without JavaScript: the screen's styles do the rest. */
export const prerenderStyles = `.${PRERENDER_CLASS} img{max-width:100%;height:auto}`;

/**
 * A prerendered screen, made inert. For a browser running the app its media
 * never load: its pictures are lazy (a lazy image that is never displayed is
 * never fetched, and the preload scanner skips it), its video names no poster
 * or source, and the preloads React writes for its pictures are gone. Its
 * forms send nothing: a browser without JavaScript would otherwise put what
 * someone typed in the address. A crawler still reads every picture's
 * address and alt text, and every label; a browser without JavaScript loads
 * lazy images at once.
 */
export function inertScreen(markup: string): string {
  return markup
    .replace(/<link\b[^>]*>/gi, "")
    .replace(/<img\b([^>]*?)\s*\/?>/gi, (_, attributes: string) =>
      `<img${attributes.replace(/\s(?:loading|fetchpriority)="[^"]*"/gi, "")} loading="lazy">`,
    )
    .replace(/<video\b[^>]*>/gi, (tag) => tag.replace(/\s(?:poster|src)="[^"]*"/gi, ""))
    .replace(/<source\b[^>]*\ssrc="[^"]*"[^>]*>/gi, (tag) =>
      /<source\b[^>]*\ssrcset=/i.test(tag) ? tag : "",
    )
    .replace(/<form\b[^>]*>/gi, '<div role="presentation">')
    .replace(/<\/form>/gi, "</div>")
    .replace(/(<button\b[^>]*?)\stype="submit"/gi, '$1 type="button"');
}

/** A prerendered screen's static words. */
export function prerenderedWords(
  markup: string,
  data: readonly object[],
  noscriptSheets: readonly string[],
): StaticWords {
  return {
    html: `<div class="${PRERENDER_CLASS}">${inertScreen(markup)}</div>`,
    className: PRERENDER_CLASS,
    styles: prerenderStyles,
    data,
    noscriptSheets,
  };
}

/** The stylesheets in `sheets` (path → CSS) that define a CSS module class
 * (`_name_hash_line`, Vite's) used in `markup`, minus those the document
 * already links. */
export function sheetsFor(
  markup: string,
  sheets: ReadonlyMap<string, string>,
  linked: ReadonlySet<string>,
): string[] {
  const classes = new Set(
    [...markup.matchAll(/class="([^"]+)"/g)]
      .flatMap((match) => match[1]!.split(/\s+/))
      .filter((name) => /^_[\w-]+_[a-z0-9]{5}_\d+$/.test(name)),
  );
  return [...sheets]
    .filter(
      ([href, css]) =>
        !linked.has(href) &&
        [...classes].some((name) => new RegExp(`\\.${name}(?![\\w-])`).test(css)),
    )
    .map(([href]) => href);
}
