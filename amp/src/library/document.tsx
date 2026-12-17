import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { shareMathPaths } from "./math-paths";
import { markPaper } from "./paper";
import { LibraryDocument, type LibraryAssets, type ShareImage } from "./shell";
import type { LibraryPageBase } from "./catalog";

/** A whole library document around a page's `<main>` content: the content
 * renders first, its illustrations marked for paper and its repeated KaTeX
 * paths kept once, because whether it shows math decides the head (KaTeX's
 * stylesheet, and its font preloads when `firstScreen` shows math). */
export function renderLibraryDocument({
  page,
  assets,
  image,
  data,
  film,
  view,
  firstScreen,
}: {
  page: LibraryPageBase;
  assets: LibraryAssets;
  image?: ShareImage;
  data: object;
  film?: boolean;
  view: ReactElement;
  /** What a phone shows before scrolling; the KaTeX fonts preload only when
   * it holds math. Omitted: no preloads. */
  firstScreen?: ReactElement;
}): string {
  const shared = shareMathPaths(markPaper(renderToStaticMarkup(view)));
  // At the end: an absolute <svg> adds nothing to the flow, and a <use> finds
  // its path anywhere in the document.
  const main = shared.html + shared.defs;
  const math = main.includes('class="katex');
  const mathFirst =
    math &&
    firstScreen !== undefined &&
    renderToStaticMarkup(firstScreen).includes('class="katex');
  const slot = '<div data-library-slot=""></div>';
  const html = renderToStaticMarkup(
    <LibraryDocument
      page={page}
      assets={assets}
      image={image}
      data={data}
      math={math}
      mathFirst={mathFirst}
      film={film}
    >
      <div data-library-slot="" />
    </LibraryDocument>,
  );
  if (html.split(slot).length !== 2)
    throw new Error(`${page.path}: the page shell has no single content slot`);
  return `<!doctype html>${html.replace(slot, () => main)}`;
}
