/*
 * KaTeX draws each root sign, long arrow and brace as an inline SVG with its
 * whole path, the same few hundred bytes every time: a page of square roots
 * repeats one path hundreds of times. A page keeps each path once, in a
 * hidden `<defs>`, and each drawing points at it with `<use>`. The drawings
 * sit in KaTeX's `aria-hidden` HTML; the MathML a screen reader reads is
 * untouched. A clone under `<use>` inherits the drawing's fill, as the path
 * did, but not KaTeX's `.katex svg path { stroke: none }`, so the kept path
 * says it.
 */

const DRAWING =
  /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" ((?:width|height|viewBox|preserveAspectRatio)="[^"]*"(?: (?:width|height|viewBox|preserveAspectRatio)="[^"]*")*)><path d="([^"]*)"\s*\/?>(?:<\/path>)?<\/svg>/g;

/** `html` with every path KaTeX draws more than once kept once, and the
 * `<svg>` that keeps them, to put before it. */
export function shareMathPaths(html: string): { html: string; defs: string } {
  const counts = new Map<string, number>();
  for (const [, , path] of html.matchAll(DRAWING))
    counts.set(path!, (counts.get(path!) ?? 0) + 1);
  const ids = new Map<string, string>();
  for (const [path, count] of counts)
    if (count > 1) ids.set(path, `katex-path-${ids.size + 1}`);
  if (!ids.size) return { html, defs: "" };
  return {
    html: html.replace(DRAWING, (drawing, attributes: string, path: string) => {
      const id = ids.get(path);
      return id
        ? `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}><use href="#${id}"></use></svg>`
        : drawing;
    }),
    defs: `<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute"><defs>${[
      ...ids,
    ]
      .map(([path, id]) => `<path id="${id}" stroke="none" d="${path}"></path>`)
      .join("")}</defs></svg>`,
  };
}
