#!/usr/bin/env node
// Each public page's <lastmod> in the sitemap: when its words last changed,
// never just when the site was last built (docs/seo.md). A search engine
// trusts a lastmod only while it is accurate.
//
//   node scripts/sitemap-dates.mjs digest <dist> <digests-out>
//   node scripts/sitemap-dates.mjs date <sitemap> <digests> <seed-ledger> <sitemap-out> <ledger-out>
//
// `digest` (the build, npm run build:public-pathways) reads every page the
// sitemap lists from the build and records a digest of what it says: title,
// description and text, never the hashed file names a release changes.
// `date` gives each page the date its digest last changed. The ledger of
// digests and dates comes from the previous web image (Dockerfile, stage
// `web-assets`, as carry-web-assets.mjs does); a page that is new, changed,
// or has no earlier entry is dated BUILT_AT (now without it). Plain Node, no
// dependencies: it runs in that stage.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ORIGIN = "https://amp.corpora.inc";

/** A document's text, as a reader without JavaScript gets it: no markup,
 * scripts, styles or file names. */
export function bodyText(html) {
  return html
    .replace(/<head\b[\s\S]*?<\/head>/i, " ")
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** What a document says: its title, description and text. */
export function pageText(html) {
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? "";
  const title = /<title>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "";
  const description =
    /<meta\s+name="description"\s+content="([^"]*)"/i.exec(head)?.[1] ?? "";
  return `${title.trim()}\n${description.trim()}\n${bodyText(html)}`;
}

export const digest = (html) =>
  createHash("sha256").update(pageText(html)).digest("base64url").slice(0, 16);

/** The paths a sitemap lists, in its order. */
export function sitemapPaths(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
    const url = new URL(match[1].replace(/&amp;/g, "&"));
    if (url.origin !== ORIGIN) throw new Error(`Not AMP's page: ${url}`);
    return url.pathname;
  });
}

/** The document a path is served from (docker/nginx.conf). */
export const documentFile = (path) =>
  path === "/" ? "home.html" : `${path.slice(1)}/index.html`;

/** Each page's lastmod: the seed's date while its digest is unchanged, else
 * `builtAt`. Returns the ledger to keep for the next release. */
export function datePages({ digests, seedLedger, builtAt }) {
  const before =
    seedLedger && typeof seedLedger.pages === "object" && seedLedger.pages
      ? seedLedger.pages
      : {};
  const pages = {};
  for (const [path, value] of Object.entries(digests)) {
    const earlier = before[path];
    const kept =
      earlier &&
      earlier.digest === value &&
      typeof earlier.lastmod === "string" &&
      Number.isFinite(Date.parse(earlier.lastmod)) &&
      Date.parse(earlier.lastmod) <= Date.parse(builtAt);
    pages[path] = { digest: value, lastmod: kept ? earlier.lastmod : builtAt };
  }
  return { pages };
}

/** The sitemap with each listed page's <lastmod>. */
export function withLastmod(xml, ledger) {
  return xml.replace(
    /<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>[^<]*<\/lastmod>)?\s*<\/url>/g,
    (_, loc) => {
      const path = new URL(loc.replace(/&amp;/g, "&")).pathname;
      const lastmod = ledger.pages[path]?.lastmod;
      if (!lastmod) throw new Error(`sitemap-dates: no date for ${path}`);
      return `<url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
    },
  );
}

function readJson(path, what) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    // A damaged ledger only costs the dates, never the build.
    console.warn(`sitemap-dates: the ${what} is unreadable (${error}); dating every page now`);
    return null;
  }
}

function main([command, ...args]) {
  if (command === "digest" && args.length === 2) {
    const [dist, out] = args;
    const paths = sitemapPaths(readFileSync(join(dist, "sitemap-pages.xml"), "utf8"));
    const digests = Object.fromEntries(
      paths.map((path) => [path, digest(readFileSync(join(dist, documentFile(path)), "utf8"))]),
    );
    writeFileSync(out, JSON.stringify(digests) + "\n");
    console.log(`sitemap-dates: ${paths.length} page digests`);
    return;
  }
  if (command === "date" && args.length === 5) {
    const [sitemap, digestsPath, seedPath, sitemapOut, ledgerOut] = args;
    const builtAt = new Date(process.env.BUILT_AT || Date.now()).toISOString().replace(/\.\d{3}Z$/, "Z");
    const ledger = datePages({
      digests: JSON.parse(readFileSync(digestsPath, "utf8")),
      seedLedger: readJson(seedPath, "previous ledger"),
      builtAt,
    });
    writeFileSync(sitemapOut, withLastmod(readFileSync(sitemap, "utf8"), ledger));
    writeFileSync(ledgerOut, JSON.stringify(ledger) + "\n");
    const changed = Object.values(ledger.pages).filter((page) => page.lastmod === builtAt).length;
    console.log(`sitemap-dates: ${Object.keys(ledger.pages).length} pages dated, ${changed} new or changed`);
    return;
  }
  throw new Error(
    "usage: sitemap-dates.mjs digest <dist> <digests-out> | date <sitemap> <digests> <seed-ledger> <sitemap-out> <ledger-out>",
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
