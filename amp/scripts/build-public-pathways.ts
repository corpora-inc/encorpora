import { mkdir, readFile, writeFile } from "node:fs/promises";
import { skills } from "../src/curriculum/catalog";
import { filmsPage } from "../src/library/films-page";
import { searchPages, type SearchPage } from "../src/library/search-pages";
import { areaSlot, layout } from "../src/web/features/pathways/model";
import {
  cardColors,
  cardFileName,
  cardSvg as frameSvg,
  escapeXml as escapeHtml,
  renderCard,
  titleLines,
} from "./lib/share-card";
import { withoutMathFontPreloads } from "./lib/math-font-preloads";

const origin = "https://amp.corpora.inc";
const destination = new URL("../dist/", import.meta.url);
const built = await readFile(new URL("index.html", destination), "utf8");
// The map page carries its own social tags, never the homepage's.
// The map shows no math as it paints, so its document leaves out the
// shell's math-font preloads (lib/math-font-preloads.ts); the app starts
// them as it runs, before a skill's sheet can open.
const shell = withoutMathFontPreloads(built, "build-public-pathways").replace(
  /\n[ \t]*<!--amp-(?:assessment|product)-social-start-->[\s\S]*?<!--amp-(?:assessment|product)-social-end-->[ \t]*(?=\n)/g,
  "",
);
const byId = new Map(skills.map((skill) => [skill.id, skill]));
const dependents = new Map(
  skills.map((skill) => [
    skill.id,
    skills.filter((candidate) => candidate.prerequisites.includes(skill.id)),
  ]),
);
const points = layout(skills);
const positions = new Map(points.map((point) => [point.skill.id, point]));
function skillUrl(id: string) {
  return `/pathways/${encodeURIComponent(id)}`;
}

const minX = Math.min(...points.map((point) => point.position[0]));
const maxX = Math.max(...points.map((point) => point.position[0]));
const minY = Math.min(...points.map((point) => point.position[1]));
const maxY = Math.max(...points.map((point) => point.position[1]));
function project(id: string) {
  const position = positions.get(id)?.position;
  if (!position) throw new Error(`Missing map position for ${id}`);
  return {
    x: 675 + ((position[0] - minX) / (maxX - minX)) * 465,
    y: 545 - ((position[1] - minY) / (maxY - minY)) * 465,
  };
}
const mapEdges = skills
  .flatMap((skill) =>
    skill.prerequisites
      .filter((prior) => byId.has(prior))
      .map((prior) => {
        const from = project(prior);
        const to = project(skill.id);
        return `<path d="M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}" stroke="${cardColors.line}" stroke-opacity=".22" stroke-width="1"/>`;
      }),
  )
  .join("");
const mapNodes = skills
  .map((skill) => {
    const point = project(skill.id);
    return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="2.4" fill="${cardColors.areas[areaSlot(skill)]}" fill-opacity=".7"/>`;
  })
  .join("");

function cardSvg(skill?: (typeof skills)[number], product = false) {
  // The product card shares the pitch: its headline and what AMP is.
  const lines = product
    ? ["Math that adapts", "to every answer"]
    : titleLines(skill?.title ?? "Explore math skills");
  const selected = skill ? project(skill.id) : null;
  const closeConnections = skill
    ? [
        ...skill.prerequisites.map((id) => [id, skill.id] as const),
        ...(dependents.get(skill.id) ?? []).map(
          (next) => [skill.id, next.id] as const,
        ),
      ]
        .filter(([from, to]) => positions.has(from) && positions.has(to))
        .map(([from, to]) => {
          const a = project(from);
          const b = project(to);
          return `<path d="M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}" stroke="${cardColors.accent}" stroke-opacity=".8" stroke-width="2"/>`;
        })
        .join("")
    : "";
  return frameSvg(
    {
      label: product ? "AMP" : "AMP PATHWAYS",
      eyebrow: "ADAPTIVE MATH PATHWAYS",
      lines,
      subtitle: product
        ? "A complete math curriculum"
        : "Explore the skill map",
      address: `amp.corpora.inc${product ? "" : "/pathways"}`,
    },
    `<g clip-path="url(#map)">${mapEdges}${closeConnections}${mapNodes}
      ${selected ? `<circle cx="${selected.x.toFixed(1)}" cy="${selected.y.toFixed(1)}" r="21" fill="none" stroke="${cardColors.halo}" stroke-opacity=".65" stroke-width="2"/><circle cx="${selected.x.toFixed(1)}" cy="${selected.y.toFixed(1)}" r="9" fill="${cardColors.mark}"/>` : ""}
    </g>`,
    `<clipPath id="map"><rect x="625" y="35" width="555" height="560" rx="26"/></clipPath>`,
  );
}

/** A search page's card (library/search-pages.ts): its words, and the map
 * with its skills lit, each with a halo. */
function searchCardSvg(page: Pick<SearchPage, "path" | "card">) {
  const lit = new Set(page.card.skills);
  for (const id of lit) if (!positions.has(id)) throw new Error(`${page.path}: ${id} isn't on the map`);
  const halos = [...lit]
    .map((id) => {
      const point = project(id);
      return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="5.5" fill="${cardColors.mark}"/>`;
    })
    .join("");
  return frameSvg(
    {
      label: "AMP",
      eyebrow: "ADAPTIVE MATH PATHWAYS",
      lines: page.card.lines,
      subtitle: page.card.subtitle,
      address: `amp.corpora.inc${page.path}`,
    },
    `<g clip-path="url(#map)">${mapEdges}${mapNodes}${halos}</g>`,
    `<clipPath id="map"><rect x="625" y="35" width="555" height="560" rx="26"/></clipPath>`,
  );
}

const imageDirectory = new URL("assets/pathway-cards/", destination);
await mkdir(imageDirectory, { recursive: true });
const cardUrls = new Map<string, string>();
async function writeCard(
  id: string,
  skill?: (typeof skills)[number],
  product = false,
) {
  const png = renderCard(cardSvg(skill, product));
  const filename = cardFileName(id, png);
  await writeFile(new URL(filename, imageDirectory), png);
  cardUrls.set(id, `/assets/pathway-cards/${filename}`);
}
await writeCard("map");
await writeCard("product", undefined, true);
for (const skill of skills) await writeCard(skill.id, skill);
// The search pages' cards and the films', by path (scripts/build-library.tsx reads them).
for (const page of [...searchPages(), filmsPage()]) {
  const png = renderCard(searchCardSvg(page));
  const filename = cardFileName(`search${page.path.replace(/\//g, "-")}`, png);
  await writeFile(new URL(filename, imageDirectory), png);
  cardUrls.set(page.path, `/assets/pathway-cards/${filename}`);
}

function skillLinks(ids: string[]) {
  const links = ids
    .map((id) => byId.get(id))
    .filter((skill) => skill !== undefined)
    .map(
      (skill) =>
        `<li><a href="${skillUrl(skill.id)}">${escapeHtml(skill.title)}</a></li>`,
    );
  return links.length ? `<ul>${links.join("")}</ul>` : "<p>None listed.</p>";
}

/** The map's words for a reader without JavaScript (and a crawler). With
 * it, the map paints in their place, so they never paint: the boot wave
 * holds the screen until the map does, as on every screen of the app, and
 * no list flashes before it. */
const staticStyles = `<style>
  .pathways-static{max-width:780px;margin:0 auto;padding:clamp(20px,5vw,56px);font:16px/1.6 system-ui,sans-serif;color:#183e3a}
  .pathways-static h1{font-size:clamp(28px,5vw,42px);line-height:1.15}
  .pathways-static h2{font-size:20px;margin-top:32px}
  .pathways-static a{color:#086d78}
  .pathways-static li{margin:8px 0}
  .pathways-static small,.pathways-static .grade{color:#45615b}
  @media(prefers-color-scheme:dark){.pathways-static{color:#e9f0e8}.pathways-static a{color:#7ddbe2}.pathways-static small,.pathways-static .grade{color:#abc8bf}}
  @media(scripting:enabled){.pathways-static{display:none}}
</style>`;

function page(
  title: string,
  description: string,
  path: string,
  content: string,
  imagePath: string,
) {
  const canonical = `${origin}${path}`;
  const image = `${origin}${imagePath}`;
  const withHead = shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      "</head>",
      `<link rel="canonical" href="${canonical}" data-pathways-static="" />
      <meta property="og:type" content="website" data-pathways-static="" />
      <meta property="og:title" content="${escapeHtml(title)}" data-pathways-static="" />
      <meta property="og:description" content="${escapeHtml(description)}" data-pathways-static="" />
      <meta property="og:url" content="${canonical}" data-pathways-static="" />
      <meta property="og:image" content="${image}" data-pathways-static="" />
      <meta property="og:image:width" content="1200" data-pathways-static="" />
      <meta property="og:image:height" content="630" data-pathways-static="" />
      <meta name="twitter:card" content="summary_large_image" data-pathways-static="" />
      <meta name="twitter:image" content="${image}" data-pathways-static="" />
      ${staticStyles}</head>`,
    );
  if (withHead === shell || !withHead.includes('rel="canonical"'))
    throw new Error("Vite HTML shell did not expose the expected head");
  const rootStart = withHead.indexOf('<div id="root">');
  const bodyEnd = withHead.indexOf("</body>", rootStart);
  if (rootStart < 0 || bodyEnd < 0)
    throw new Error("Vite HTML shell has no app root");
  return `${withHead.slice(0, rootStart)}<div id="root">${content}</div>\n  ${withHead.slice(bodyEnd)}`;
}

const catalog = skills.map((skill) => skill.id);
if (new Set(catalog).size !== catalog.length)
  throw new Error("Skill IDs must be unique for public URLs");
for (const skill of skills)
  if (!/^[a-z0-9-]+$/.test(skill.id))
    throw new Error(`Skill ID cannot be a public path segment: ${skill.id}`);
// Each skill's page is the open library's (scripts/build-library.tsx), which
// reads the cards from here.
const privateBuild = new URL("../artifacts/", import.meta.url);
await mkdir(privateBuild, { recursive: true });
await writeFile(
  new URL("pathway-cards.json", privateBuild),
  JSON.stringify(Object.fromEntries(cardUrls), null, 2) + "\n",
);

const groups = new Map<string, typeof skills>();
for (const skill of skills) {
  const group = groups.get(skill.gradeBand) ?? [];
  group.push(skill);
  groups.set(skill.gradeBand, group);
}
const listing = [...groups]
  .map(
    ([, group]) =>
      `<section>${skillLinks(group.map((skill) => skill.id))}</section>`,
  )
  .join("");
const mapDirectory = new URL("pathways/", destination);
await mkdir(mapDirectory, { recursive: true });
await writeFile(
  new URL("index.html", mapDirectory),
  page(
    "Explore Math Skills | AMP Pathways",
    "Explore connected math skills from kindergarten through precalculus. Browse lessons and see how each skill builds on another.",
    "/pathways",
    `<main class="pathways-static"><h1>Pathways</h1><p>Explore connected math skills from kindergarten through precalculus. Each link opens a skill with its problem types and connections.</p>${listing}<p><a href="/sign-up">Try it free</a></p></main>`,
    cardUrls.get("map")!,
  ),
);
// The homepage and SPA fallback describe the pitch. `index.html` owns the
// preview text; this adds the generated card. Campaign-specific hooks belong in
// explicitly targeted content, not the default social preview.
const productImage = origin + cardUrls.get("product")!;
const productImageAlt =
  "AMP, Adaptive Math Pathways: math that adapts to every answer. A complete math curriculum, with a connected map of math skills.";
const productBlock =
  /(<!--amp-product-social-start-->)([\s\S]*?)(\n[ \t]*<!--amp-product-social-end-->)/.exec(
    built,
  );
if (!productBlock || !productBlock[2].includes('property="og:title"'))
  throw new Error("index.html has no product social block");
const imageTags = [
  `<meta property="og:image" content="${productImage}" />`,
  `<meta property="og:image:width" content="1200" />`,
  `<meta property="og:image:height" content="630" />`,
  `<meta property="og:image:alt" content="${escapeHtml(productImageAlt)}" />`,
  `<meta name="twitter:image" content="${productImage}" />`,
  `<meta name="twitter:image:alt" content="${escapeHtml(productImageAlt)}" />`,
]
  .map((tag) => `\n    ${tag}`)
  .join("");
await writeFile(
  new URL("index.html", destination),
  built.replace(
    productBlock[0],
    // A rebuild of the same output replaces, never repeats, the image tags.
    () =>
      productBlock[1] +
      productBlock[2].replace(
        /\n[ \t]*<meta (?:property="og:image|name="twitter:image)[^>]*>/g,
        "",
      ) +
      imageTags +
      productBlock[3],
  ),
);
await writeFile(
  new URL("pathways-nginx-map.conf", privateBuild),
  `# Generated catalog whitelist for legacy /pathways?skill= links.\nmap $arg_skill $pathways_document {\n  default /unknown-pathway.html;\n  "" /pathways/index.html;\n${skills.map((skill) => `  ${skill.id} /pathways/${skill.id}/index.html;`).join("\n")}\n}\n`,
);
console.log(`Built the skill map page and ${skills.length + 2} share cards.`);
