/*
 * Lesson illustrations come two ways. Most draw in the theme's colors
 * (`var(--color-…)`, `currentColor`) and suit a dark page as they suit a
 * light one. Some were drawn for paper, their ink written into them (a
 * `#18332f`, an `rgb(…)`, a `black`): on a dark page that ink is lost. Those
 * keep their paper there: the build marks them `data-library-paper`, and
 * the library's stylesheet gives them the light theme's colors and its
 * figure paper in the dark theme (scripts/build-library.tsx `paperTokens`).
 */

/** A color written into a drawing: a fill, stroke or color that is not the
 * theme's (`var(…)`, `currentColor`) and draws something (`none`). */
const INK =
  /(?:\b(?:fill|stroke|color|stop-color)\s*[=:]\s*"?\s*)(?:#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\b(?:black|white|gray|grey)\b)/i;

/** `html` with each lesson illustration drawn in written ink marked
 * `data-library-paper`. */
export function markPaper(html: string): string {
  const opening = /<svg\b[^>]*\bdata-lesson-illustration="[^"]*"[^>]*>/g;
  let out = "";
  let from = 0;
  for (const match of html.matchAll(opening)) {
    const start = match.index!;
    if (start < from) continue;
    // The illustration's whole drawing, nested `<svg>`s and all.
    const tags = /<svg\b|<\/svg>/g;
    tags.lastIndex = start;
    let depth = 0;
    let end = -1;
    for (let tag = tags.exec(html); tag; tag = tags.exec(html)) {
      depth += tag[0] === "</svg>" ? -1 : 1;
      if (depth === 0) {
        end = tag.index + tag[0].length;
        break;
      }
    }
    if (end < 0) throw new Error("A lesson illustration's <svg> never closes");
    const drawing = html.slice(start, end);
    out += html.slice(from, start);
    out += INK.test(drawing)
      ? drawing.replace(/^<svg\b/, '<svg data-library-paper=""')
      : drawing;
    from = end;
  }
  return out + html.slice(from);
}
