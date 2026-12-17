import { renderToStaticMarkup } from "react-dom/server";
import { MAP_PATH, TITLE_SUFFIX, type LibraryPageBase } from "./catalog";
import { Finder } from "./find";
import { FIND_PATH } from "./search/format";
import { LibraryDocument, breadcrumbData, type LibraryAssets } from "./shell";
import { ORGANIZATION_ID } from "./structured-data";

/*
 * The search screen, `/find` and `/find/<words>`: one document for every
 * search (docker/nginx.conf serves it for each), the field and its results
 * in the page. Its address is its words, so a search survives a refresh,
 * Back and Forward, and can be shared; the page itself is kept out of
 * search engines (`noindex`, and the server's `X-Robots-Tag`).
 */

/** The search screen's page. */
export const findPage: LibraryPageBase = {
  kind: "find",
  path: FIND_PATH,
  title: `Search lessons and films${TITLE_SUFFIX}`,
  heading: "Search",
  description:
    "Search AMP's free lessons and lesson films by topic, skill or standard.",
  breadcrumbs: [{ label: "Pathways", path: MAP_PATH }, { label: "Search" }],
};

/** `/find`: one document for every search, kept out of search engines. */
export function renderFindPage(assets: LibraryAssets): string {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SearchResultsPage",
        name: findPage.heading,
        publisher: { "@id": ORGANIZATION_ID },
      },
      breadcrumbData(findPage),
    ],
  };
  const html = renderToStaticMarkup(
    <LibraryDocument page={findPage} assets={assets} data={data} math={false} noindex>
      <h1 className="library-visually-hidden">{findPage.heading}</h1>
      <Finder place="page" />
      {/* Without JavaScript (no `html[data-ask]`, the gate's) the field
          would do nothing: this shows instead (library.css). */}
      <p className="library-find-nojs">
        Search needs JavaScript. <a href={MAP_PATH}>Every skill is on the map</a>.
      </p>
    </LibraryDocument>,
  );
  return `<!doctype html>${html}`;
}
