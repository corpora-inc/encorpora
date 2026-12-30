import React from "../react.js";
import type { SiteConfig } from "../config.js";
import type { Resource } from "./catalog.js";
import { HubPage } from "./hub-page.js";
import { WorkbookPage } from "./workbook-page.js";

export function ResourcePage({
  page,
  config,
}: {
  page: Resource;
  config: SiteConfig;
}) {
  return page.kind === "hub" ? (
    <HubPage page={page} config={config} />
  ) : (
    <WorkbookPage page={page} config={config} />
  );
}

export function resourceStructuredData(page: Resource, config: SiteConfig) {
  if (!config.siteUrl) return undefined;
  const url = new URL(page.path, config.siteUrl).href;
  const base = {
    "@id": `${url}#resource`,
    url,
    name: page.label,
    headline: page.title,
    description: page.description,
    inLanguage: "en",
    publisher: { "@id": new URL("/#organization", config.siteUrl).href },
    mainEntityOfPage: url,
  };
  const detail =
    page.kind === "workbook"
      ? {
          "@type": "LearningResource",
          learningResourceType: "Worksheet",
          educationalLevel: page.level.label,
          datePublished: page.workbook.date,
          encoding: page.workbook.files.map((file) => ({
            "@type": "MediaObject",
            contentUrl: new URL(file.url, config.siteUrl).href,
            encodingFormat: "application/pdf",
            name: `${page.level.label} workbook · ${file.paper === "a4" ? "A4" : "US Letter"}`,
          })),
        }
      : { "@type": "CollectionPage" };
  return {
    "@context": "https://schema.org",
    "@graph": [
      { ...base, ...detail },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Corpora",
            item: config.siteUrl,
          },
          { "@type": "ListItem", position: 2, name: page.label, item: url },
        ],
      },
    ],
  };
}
