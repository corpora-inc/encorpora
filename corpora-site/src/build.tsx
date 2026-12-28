import { writeDiscovery } from "./discovery.js";
import { createHash } from "node:crypto";
import { workbookManifest } from "./resources/catalog.js";
import { printFigureCss, publicationCss } from "../../amp/src/content/print-exercise.js";
import { mkdir, readFile, writeFile, cp, rm } from "node:fs/promises";
import React, { renderToStaticMarkup } from "./react.js";
import type { SiteConfig } from "./config.js";
import { Page, RedirectPage, routesFor, title } from "./pages.js";
import { externalLinks } from "./navigation.js";
import { movedAddresses } from "./retired.js";
import { articleByPath } from "./library/catalog.js";
import { markLoneLinks } from "./lone-links.js";
import { build as bundle } from "esbuild";
import { product } from "./product.js";
import { apps } from "./apps.js";
import { writeIcons } from "./icons.js";
import { parseTokens, renderCard } from "./social-card.js";
import { commandPath } from "./command.js";
import { commandTheme, commandThemeCss } from "./command-theme.js";
import { companyThemeCss } from "./company-theme.js";
import arcade from "../../amp/src/public-arcade/games.json";
const standing = (page: Parameters<typeof renderToStaticMarkup>[0]) => markLoneLinks(renderToStaticMarkup(page));
/** The company's typeface, from its package: the files this site's languages
 * need, and the rules that name them. No request leaves the site for a font. */
async function companyFaces(output: string) {
  const from = "node_modules/@fontsource-variable/encode-sans";
  const faces = (await readFile(`${from}/wdth.css`, "utf8"))
    .split("@font-face")
    .filter((face) => /encode-sans-latin(-ext)?-wdth-normal\.woff2/.test(face))
    .map((face) => "@font-face" + face.replaceAll("url(./files/", "url(/assets/fonts/"));
  if (faces.length !== 2) throw new Error("The company typeface's rules were not found");
  await mkdir(`${output}/assets/fonts`, { recursive: true });
  for (const set of ["latin", "latin-ext"])
    await cp(`${from}/files/encode-sans-${set}-wdth-normal.woff2`, `${output}/assets/fonts/encode-sans-${set}-wdth-normal.woff2`);
  return faces.join("");
}
export async function buildSite(config: SiteConfig, output: string = "dist") {
  const routes = routesFor(config);
  // A checkout without LFS must fail before publishing pointer text as a PDF.
  // CDN editions are validated by their publishing job before this manifest is used.
  for(const edition of workbookManifest.editions) for(const file of edition.files) {
    if(!file.url.startsWith("/")) continue;
    const bytes=await readFile(`public${file.url}`);
    if(bytes.subarray(0,5).toString()!=="%PDF-" || createHash("sha256").update(bytes).digest("hex")!==file.sha256) throw new Error(`Invalid public workbook asset: ${file.url}. Fetch public Git LFS assets before building.`);
  }
  await rm(output, { recursive: true, force: true });
  await mkdir(`${output}/assets`, { recursive: true });
  // The house's steps for type and spacing first (ui/parts), then AMP's colours.
  // Extract the existing token block; loading the entire app stylesheet would
  // import app layout selectors into an unrelated document.
  const theme = await readFile("../amp/src/web/ui/tokens.css", "utf8");
  const tokens = theme.match(/:root\s*\{[^}]+\}/)?.[0];
  if (!tokens) throw new Error("AMP theme token block not found");
  await writeFile(
    `${output}/assets/site.css`,
    [await readFile("../ui/parts/src/styles/tokens.css", "utf8"), tokens, commandThemeCss, companyThemeCss, await companyFaces(output), await readFile("src/site.css", "utf8")].join("\n"),
  );
  await cp("src/home.css", `${output}/assets/home.css`);
  await cp("src/library.css", `${output}/assets/library.css`);
  await writeFile(`${output}/assets/resources.css`, printFigureCss()+"\n"+publicationCss.split("}").filter(rule=>rule.trim().startsWith(".print-")).map(rule=>rule+"}").join("\n")+"\n"+await readFile("src/resources.css","utf8"));
  await cp("public", output, { recursive: true });
  // The home page shows the products' own pictures: one source for each.
  await mkdir(`${output}/home/amp`, { recursive: true });
  await mkdir(`${output}/home/games`, { recursive: true });
  await cp("../amp/src/web/features/pitch/showcase/area-model-wide-dark.webp", `${output}/home/amp/practice.webp`);
  await cp("../amp/src/web/features/pitch/showcase/workbook-page-1.webp", `${output}/home/amp/workbook.webp`);
  for (const { image } of arcade.games) await cp(`../amp/src/public-arcade/cards/${image.file}`, `${output}/home/games/${image.file}`);
  for (const { logo } of apps) await cp(`../web/io/public${logo}`, `${output}${logo}`);
  await cp(
    "../amp/node_modules/katex/dist/katex.min.css",
    `${output}/assets/katex.min.css`,
  );
  await cp("../amp/node_modules/katex/dist/fonts", `${output}/assets/fonts`, {
    recursive: true,
  });
  await writeFile(
    `${output}/assets/print.js`,
    'document.querySelector("[data-print]")?.addEventListener("click",()=>window.print());\n',
  );
  await writeIcons(output, config);
  await cp("src/invoice-client.js", `${output}/assets/invoice.js`);
  await bundle({entryPoints:["src/engagement-client.ts"],bundle:true,format:"iife",platform:"browser",target:"es2022",minify:true,define:{__AMP_SITE_PAGES__:JSON.stringify(Object.fromEntries(routes.map(route=>[route.replace(/\/$/,"")||"/",title(route,config)])))},outfile:`${output}/assets/engagement.js`});
  await cp("src/campaign-client.js", `${output}/assets/campaign.js`);
  await cp("src/acquisition-client.js", `${output}/assets/acquisition.js`);
  // Every page gets its own share card, named by content hash so a changed
  // card is never served from a social network's stale image cache.
  await mkdir(`${output}/assets/social`, { recursive: true });
  const themeTokens = parseTokens(theme);
  const commandTokens = new Map([...themeTokens, ...Object.entries(commandTheme)]);
  for (const route of routes) {
    const card = renderCard(route, config, route === commandPath ? commandTokens : themeTokens);
    await writeFile(`${output}/assets/social/${card.name}`, card.png);
    const dir = `${output}${route}`;
    await mkdir(dir, { recursive: true });
    await writeFile(
      `${dir}index.html`,
      "<!doctype html>" +
        externalLinks(standing(
          <Page
            route={route}
            config={config}
            socialImage={{ path: `/assets/social/${card.name}`, alt: card.alt }}
          />,
        ), config.siteUrl),
    );
  }
  await writeFile(`${output}/404.html`, "<!doctype html>" + externalLinks(standing(<Page route="/404/" config={config} />), config.siteUrl));
  for (const [previous, { to, label }] of movedAddresses(routes, (route) => articleByPath.get(route)?.label ?? title(route, config))) {
    await mkdir(`${output}${previous}`, { recursive: true });
    await writeFile(`${output}${previous}index.html`, "<!doctype html>" + renderToStaticMarkup(<RedirectPage destination={to} label={label} config={config} />));
  }
  await writeDiscovery(output, config, routes);
  await writeFile(
    `${output}/coverage.json`,
    // Publishes the curriculum's breadth. The audit's workflow counters track
    // engineering work inside AMP and stay internal (#1996).
    JSON.stringify(
      {
        product: "AMP Mathematics",
        scope: "A complete math curriculum, from counting to precalculus.",
        counts: {
          problemTypes: product.summary.templatesPresent,
          skills: product.skillsWithProblems,
        },
        gradeBands: product.bands.map(({ band, templates }) => ({
          band,
          problemTypes: templates.map(({ id, title, description }) => ({
            id,
            title,
            description,
          })),
        })),
        source: "AMP curriculum and content audit",
      },
      null,
      2,
    ),
  );
  await writeFile(
    `${output}/robots.txt`,
    config.mode === "preview"
      ? "User-agent: *\nDisallow: /\n"
      : `User-agent: *\nAllow: /\nSitemap: ${new URL("/sitemap.xml", config.siteUrl).href}\nSitemap: ${new URL("/video-sitemap.xml", config.siteUrl).href}\n`,
  );
  if (config.siteUrl)
    await writeFile(
      `${output}/sitemap.xml`,
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map((r) => `<url><loc>${new URL(r, config.siteUrl).href.replaceAll("&", "&amp;")}</loc></url>`).join("")}</urlset>`,
    );
  console.log(
    `Built ${routes.length} static pages (${config.mode}); coverage audit valid.`,
  );
}
