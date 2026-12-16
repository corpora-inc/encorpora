/** `/research`'s structured data: the report as a schema.org
 * `ScholarlyArticle` (scripts/build-public-documents.ts). */
import { publicOrigin } from "../web/app/route-head";
import { report } from "./report";

/** schema.org `ScholarlyArticle` for the report. */
export function researchJsonLd() {
  const url = new URL("/research", publicOrigin).href;
  return {
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    headline: report.title,
    name: report.title,
    abstract: report.abstract,
    datePublished: report.published,
    inLanguage: "en",
    keywords: report.keywords.join(", "),
    license: report.license,
    url,
    mainEntityOfPage: url,
    ...(report.doi ? { sameAs: `https://doi.org/${report.doi}` } : {}),
    author: {
      "@type": "Person",
      name: report.author,
      sameAs: report.orcid,
      affiliation: { "@id": "https://corpora.inc/#organization" },
    },
    publisher: {
      "@type": "Organization",
      "@id": "https://corpora.inc/#organization",
      name: "Corpora Inc.",
      url: "https://corpora.inc",
    },
    encoding: {
      "@type": "MediaObject",
      contentUrl: new URL(report.pdf, publicOrigin).href,
      encodingFormat: "application/pdf",
    },
    about: { "@type": "SoftwareApplication", name: "AMP (Adaptive Math Pathways)", applicationCategory: "EducationalApplication" },
  };
}
