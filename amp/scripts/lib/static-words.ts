import { createRequire } from "node:module";

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: { document: Document } };
};

/** Marks a page's static words in its document (docs/seo.md). The app's
 * document runtime removes them once it starts (app/document-runtime.ts),
 * or, when they are the page's first paint, once its own screen is up
 * (app/static-paint.ts). */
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
  /** The words are the page's first paint (`paintedWords`). */
  paint?: {
    /** The screen's stylesheets, in the order the app's router loads them. */
    sheets: readonly string[];
    /** The pre-paint gate's script (web/static-paint-gate.ts). */
    gate: string;
  };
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
  if (words.paint) return withPaintedWords(html, words, element, body);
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

/** Set on `<html>` by the pre-paint gate (web/static-paint-gate.ts): `on`
 * when the page's static copy is this visitor's first paint, `off` when the
 * app paints the page, as on every other address. */
export const STATIC_PAINT_ATTRIBUTE = "data-static-paint";

/**
 * The page's screen as its first paint, before the app has loaded: the
 * screen's own markup and stylesheets, over `#root` until the app's screen
 * is up beneath it, then removed in one frame (app/static-paint.ts). A
 * visitor whose first screen could differ from a signed-out reader's (signed
 * in, a student's device, a draft or a visit kept in this browser, an
 * address the app acts on) gets `off` from the gate, and the page as every
 * other address paints it.
 *
 * The gate runs before the body is parsed; without it (blocked, failed),
 * nothing paints early. Without JavaScript, the copy is the page, in the
 * flow, and the loading wave is hidden.
 */
function withPaintedWords(
  html: string,
  words: StaticWords,
  element: Element,
  body: RegExp,
): string {
  const { sheets, gate } = words.paint!;
  const on = `html[${STATIC_PAINT_ATTRIBUTE}="on"] .${words.className}`;
  const head = [
    ...sheets.map((href) => `<link rel="stylesheet" crossorigin href="${href}">`),
    // Over `#root`, at the page's own width, opaque: the app's screen and
    // anything it shows while it loads stay beneath until the copy leaves.
    // Below the entry guard's notice (public/entry-guard.js).
    `<style>.${words.className}{display:none}\n${on}{display:block;position:absolute;top:0;left:0;right:0;z-index:2147483646;min-height:100dvh;background:var(--color-surface)}\n.${CRAWL_CLASS}{display:none}${words.styles ? `\n${words.styles}` : ""}</style>`,
    ...words.data.map((entry) => jsonLd(entry, words.dataAttribute)),
    `<noscript><style>html .${words.className}{display:block}#root{display:none}</style></noscript>`,
  ].join("\n");
  // Run before the body is parsed, so its answer is in place for the first
  // paint. First in the head: it waits for nothing, and the browser still
  // fetches the stylesheets and scripts after it meanwhile.
  const gateTag = `<script src="${gate}"></script>`;
  const viewport = /(<meta name="viewport"[^>]*>)/;
  if (!viewport.test(html)) throw new Error("The document has no viewport meta for the gate to follow");
  return html
    .replace(viewport, (tag: string) => `${tag}\n    ${gateTag}`)
    .replace("</head>", () => `${head}\n</head>`)
    .replace(body, (_, root: string, end: string) => `${root}\n${element.outerHTML}${end}`);
}

/** The prerendered screens' wrapper (scripts/build-prerender.ts). */
export const PRERENDER_CLASS = "amp-static";
/** Words for readers only, inside a painted copy: never shown. */
export const CRAWL_CLASS = "amp-static-crawl";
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

/**
 * A prerendered screen, as its first paint: its pictures load as the
 * screen's do, so the app's screen finds them in the browser's memory. Its
 * forms still send nothing, and take no typing until the app's screen
 * replaces them (`inert`), so nothing typed is lost to that. The preloads
 * React writes for its pictures go: the screen's own pictures are in the
 * copy.
 */
export function paintedScreen(markup: string): string {
  return markup
    .replace(/<link\b[^>]*>/gi, "")
    // The form's own attributes stay (its class lays out its fields); only
    // what sends it goes.
    .replace(/<form\b([^>]*)>/gi, (_, attributes: string) =>
      `<div role="presentation" inert=""${attributes.replace(/\s(?:action|method|enctype|target|novalidate)(?:="[^"]*")?/gi, "")}>`,
    )
    .replace(/<\/form>/gi, "</div>")
    .replace(/(<button\b[^>]*?)\stype="submit"/gi, '$1 type="button"');
}

/** A prerendered screen as its page's first paint, with any words for
 * readers the screen doesn't show (`crawl`). */
export function paintedWords(
  markup: string,
  data: readonly object[],
  paint: NonNullable<StaticWords["paint"]>,
  { crawl = "", dataAttribute }: { crawl?: string; dataAttribute?: string } = {},
): StaticWords {
  return {
    html: `<div class="${PRERENDER_CLASS}">${paintedScreen(markup)}${crawl ? `<div class="${CRAWL_CLASS}">${crawl}</div>` : ""}</div>`,
    className: PRERENDER_CLASS,
    styles: "",
    data,
    paint,
    ...(dataAttribute ? { dataAttribute } : {}),
  };
}

/** Vite's build manifest: each module's chunk, its static imports (by
 * manifest key) and its stylesheets. */
export type ViteManifest = Record<string, { file: string; imports?: string[]; css?: string[] }>;

/** The app's own stylesheets, by file. `dist/assets` also holds the ones
 * that belong to pages with no app (the library's, the public arcade's
 * player, which shares the app's modules and so their class names). */
export const appSheets = (manifest: ViteManifest): string[] => [
  ...new Set(Object.values(manifest).flatMap((chunk) => chunk.css ?? [])),
];

/**
 * The stylesheets the app's router adds when it loads a screen from
 * `module` (a lazy route's `import()`), in the order Vite's preload adds
 * them: depth first through the chunk's static imports, each chunk's own
 * sheets after its imports'. Sheets the document already links are left
 * out, as the preload skips them.
 */
export function routeSheets(
  manifest: ViteManifest,
  module: string,
  linked: ReadonlySet<string>,
): string[] {
  if (!manifest[module]) throw new Error(`No chunk for ${module} in the build manifest`);
  const seen = new Set<string>();
  const sheets: string[] = [];
  const visit = (key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    if (!chunk) return;
    for (const next of chunk.imports ?? []) visit(next);
    for (const css of chunk.css ?? []) {
      const href = `/${css}`;
      if (!linked.has(href) && !sheets.includes(href)) sheets.push(href);
    }
  };
  visit(module);
  return sheets;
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
