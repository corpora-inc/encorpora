import { brand } from "../../src/brand";
import { FIND_PATH } from "../../src/library/search/format";
import { publicOrigin } from "../../src/web/app/route-head";

/** schema.org data the public documents carry (docs/seo.md): only what the
 * pages themselves say. No ratings, reviews or prices: prices come from the
 * live API, and the documents are built without it. */

const organization = "https://corpora.inc/#organization";
const website = `${publicOrigin}/#website`;
const application = `${publicOrigin}/#app`;

/** `/`: who makes AMP, the site, and what AMP is. */
export function homeJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organization,
        name: brand.company,
        url: "https://corpora.inc/",
        logo: `${publicOrigin}/icon-512.png`,
        email: "support@corpora.inc",
        sameAs: [
          "https://www.youtube.com/@corporainc",
          "https://www.instagram.com/adaptivemathpathways",
          "https://x.com/corporainc",
          "https://www.tiktok.com/@adaptivemathpathways",
        ],
      },
      {
        "@type": "WebSite",
        "@id": website,
        name: `${brand.name}: ${brand.expansion}`,
        alternateName: brand.name,
        url: `${publicOrigin}/`,
        inLanguage: "en",
        publisher: { "@id": organization },
        // A search's address is its words, `/find/<words>`
        // (src/library/search/format.ts).
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${publicOrigin}${FIND_PATH}/{search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "WebApplication",
        "@id": application,
        name: brand.name,
        alternateName: brand.expansion,
        url: `${publicOrigin}/`,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        description: brand.description,
        publisher: { "@id": organization },
      },
    ],
  };
}

/** Where each public page sits under `/`, by path: its own name last. */
const trails: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  "/schools": [["AMP for Schools", "/schools"]],
  "/schools/scope-and-sequence": [
    ["AMP for Schools", "/schools"],
    ["Scope and sequence", "/schools/scope-and-sequence"],
  ],
  "/schools/trust": [
    ["AMP for Schools", "/schools"],
    ["Student data", "/schools/trust"],
  ],
  "/schools/study": [
    ["AMP for Schools", "/schools"],
    ["Join the AMP study", "/schools/study"],
  ],
  "/research": [["Research", "/research"]],
  "/research/pilot": [
    ["Research", "/research"],
    ["Join the pilot study", "/research/pilot"],
  ],
};

/** A page's BreadcrumbList, from `/`. */
export function breadcrumbList(path: string) {
  const trail = trails[path];
  if (!trail) throw new Error(`No breadcrumb trail for ${path}`);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [["AMP", "/"] as const, ...trail].map(([name, at], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: new URL(at, publicOrigin).href,
    })),
  };
}
