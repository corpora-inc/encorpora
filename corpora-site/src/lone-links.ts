/** Marks each link that stands alone, not in a sentence (`data-lone`), so a finger can be given 44 px there (site.css) and a line of text keeps its
 *  height. Done to the finished page, so no page has to remember it. One with a class has a look, and a size, of its own. */
export function markLoneLinks(html: string): string {
  const block = "(?:p|li|ul|ol|div|nav|section|article|aside|header|h[1-6]|td|th|dd|dt)";
  return html.replace(
    new RegExp(`(?<=<${block}(?:\\s[^<>]*)?>|</${block}>|</a>)<a (?![^<>]*\\bclass=)(?=[^<>]*>(?:(?!</a>).)*</a>(?:</?${block}\\b|<a |<(?:span|small|strong)\\b))`, "gs"),
    "<a data-lone ",
  );
}
