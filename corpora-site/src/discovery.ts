import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import type { SiteConfig } from "./config.js";
import { title } from "./pages.js";
import { resources, workbookManifest } from "./resources/catalog.js";
import { ampSite } from "./retired.js";
import { articles } from "./library/catalog.js";
export async function writeDiscovery(output: string, config: SiteConfig, routes: string[]) {
  if (config.mode !== "production" || !config.siteUrl) return;
  const absolute = (path: string) => new URL(path, config.siteUrl).href;
  await writeFile(`${output}/resource-catalog.json`, JSON.stringify({
    version: 1, name: "AMP Mathematics public resource catalog", publisher: "Corpora Inc", website: config.siteUrl,
    resources: resources.map(resource => ({
      url: absolute(resource.path), type: resource.kind, title: resource.label, description: resource.description,
      ...("level" in resource ? { level: resource.level.label } : {}),
      ...(resource.kind === "workbook" ? { edition: resource.workbook.date, files: resource.workbook.files.map(file => ({ ...file, url: absolute(file.url) })) } : {}),
    })),
  }, null, 2) + "\n");
  await writeFile(`${output}/workbook-editions.json`, JSON.stringify({ ...workbookManifest, editions: workbookManifest.editions.map(edition => ({ ...edition, cover: absolute(edition.cover), preview: absolute(edition.preview), files: edition.files.map(file => ({ ...file, url: absolute(file.url) })) })) }, null, 2) + "\n");
  const link = (path: string, label: string, description = "") => `- [${label}](${absolute(path)})${description ? `: ${description}` : ""}`;
  await writeFile(`${output}/llms.txt`, [
    "# Corpora Inc", "", "> Corpora makes learning software: AMP for mathematics, Corpán for languages, and Corpora Command for manuals.", "",
    "## Products", ...["/amp/", "/corpan/", ...(config.command ? ["/command/"] : []), "/apps/", "/research/"].map(path => link(path, title(path, config))), "",
    `AMP (Adaptive Math Pathways) is a complete adaptive mathematics curriculum from counting to precalculus. The application is at ${ampSite}.`, "",
    "## AMP: access and approach", ...["/plans/", "/parents/", "/schools/", "/esa/"].map(path => link(path, title(path, config))),
    ...articles.map(article => link(article.path, article.label, article.description)), "",
    "## Free workbooks", ...resources.map(resource => link(resource.path, resource.label, resource.description)), "",
    "## On AMP's own site", ...([["/pathways", "Pathways", "Every skill, with its lesson and examples."], ["/films", "Lesson films", "Short math videos by grade."], ["/worksheets", "Worksheets by grade", "What each grade covers, with a sample workbook and its answer key."], ["/versus", "AMP vs other math programs", "Comparisons with other math programs."]] as const).map(([path, label, description]) => `- [${label}](${ampSite}${path}): ${description}`), "",
    "## Education funding", ...config.funding.flatMap(funding => funding.page ? [link(`/esa/${funding.page.slug}/`, funding.program, funding.page.summary)] : []), "",
    "## Machine-readable catalogs", link("/resource-catalog.json", "Resource catalog", "Canonical pages and workbook downloads."), link("/workbook-editions.json", "Current workbook editions", "Edition dates, page counts, permanent download URLs and SHA-256 checksums."), link("/sitemap.xml", "Page sitemap"), "",
  ].join("\n"));
  const documents = await Promise.all(routes.map(async path => ({
    url: absolute(path), sha256: createHash("sha256").update(await readFile(`${output}${path}index.html`)).digest("hex"),
  })));
  const indexNowKey = config.discovery?.indexNowKey;
  if (indexNowKey) await writeFile(`${output}/${indexNowKey}.txt`, indexNowKey);
  await writeFile(`${output}/search-index.json`, JSON.stringify({ origin: config.siteUrl, documents, ...(indexNowKey ? { keyLocation: absolute(`/${indexNowKey}.txt`) } : {}) }, null, 2) + "\n");
}
