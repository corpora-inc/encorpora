import { mkdir, readFile, writeFile } from "node:fs/promises";
import { skills } from "../src/curriculum/catalog";
import { versusPath } from "../src/versus/catalog";
import { readVersus } from "../src/versus/files";
import { templates } from "../src/math/engine";
import {
  bandLabel,
  areaSlot,
  layout,
} from "../src/web/features/pathways/model";
import {
  neighborLabel,
  skillNeighbors,
  type Neighbor,
} from "../src/web/features/pathways/neighbors";
import {
  cardColors,
  cardFileName,
  cardSvg as frameSvg,
  escapeXml as escapeHtml,
  renderCard,
  titleLines,
} from "./lib/share-card";

const origin = "https://amp.corpora.inc";
const destination = new URL("../dist/", import.meta.url);
const built = await readFile(new URL("index.html", destination), "utf8");
// Skill pages carry their own social tags, never the homepage's.
const shell = built.replace(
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

function metaDescription(description: string) {
  return `${description.trim().replace(/[.!?]+$/, "")}. Explore this skill and its connections in AMP's free math map.`;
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

const staticStyles = `<style>
  .pathways-static{max-width:780px;margin:0 auto;padding:clamp(20px,5vw,56px);font:16px/1.6 system-ui,sans-serif;color:#183e3a}
  .pathways-static h1{font-size:clamp(28px,5vw,42px);line-height:1.15}
  .pathways-static h2{font-size:20px;margin-top:32px}
  .pathways-static a{color:#086d78}
  .pathways-static li{margin:8px 0}
  .pathways-static small,.pathways-static .grade{color:#45615b}
  @media(prefers-color-scheme:dark){.pathways-static{color:#e9f0e8}.pathways-static a{color:#7ddbe2}.pathways-static small,.pathways-static .grade{color:#abc8bf}}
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

function skillPage(skill: (typeof skills)[number]) {
  const families = templates.filter(
    (template) => template.skillId === skill.id,
  );
  const typeList = families.length
    ? `<ul>${families
        .map(
          (family) =>
            `<li>${escapeHtml(family.title ?? family.id.replaceAll("-", " "))}</li>`,
        )
        .join("")}</ul>`
    : "<p>Practice for this skill is being developed.</p>";
  const neighbors = skillNeighbors(skills, skill.id, { shared: true });
  const neighborList = (items: Neighbor<(typeof skills)[number]>[]) =>
    items.length
      ? `<ul>${items
          .map(({ skill: other, connection, source }) => {
            const label = neighborLabel({ skill: other, connection, source });
            return `<li><a href="${skillUrl(other.id)}">${escapeHtml(other.title)}</a>${label ? ` · ${escapeHtml(label)}` : ""}${connection ? `<p>${escapeHtml(connection.explanation)}</p>` : ""}</li>`;
          })
          .join("")}</ul>`
      : "<p>None listed.</p>";
  const content = `<main class="pathways-static">
    <nav><a href="/pathways">Explore the whole skill map</a></nav>
    <details><summary>Curriculum placement</summary><p class="grade">${escapeHtml(bandLabel(skill.gradeBand))}. This describes the skill, not a learner estimate.</p></details>
    <h1>${escapeHtml(skill.title)}</h1>
    <p>${escapeHtml(skill.description)}</p>
    <section><h2>Problem types</h2>${typeList}</section>
    <section><h2>Builds on</h2>${neighborList(neighbors.buildsOn)}</section>
    <section><h2>Leads to</h2>${neighborList(neighbors.leadsTo)}</section>
    <section><h2>Related skills</h2>${neighborList(neighbors.related)}</section>
    <p><a href="/pathways">Open the interactive map</a> to explore lessons and skill connections.</p>
  </main>`;
  return page(
    `${skill.title} | AMP Pathways`,
    metaDescription(skill.description),
    skillUrl(skill.id),
    content,
    cardUrls.get(skill.id)!,
  );
}

const catalog = skills.map((skill) => skill.id);
if (new Set(catalog).size !== catalog.length)
  throw new Error("Skill IDs must be unique for public URLs");
for (const skill of skills) {
  if (!/^[a-z0-9-]+$/.test(skill.id))
    throw new Error(`Skill ID cannot be a public path segment: ${skill.id}`);
  const directory = new URL(`pathways/${skill.id}/`, destination);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("index.html", directory), skillPage(skill));
}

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
const urls = [
  "/",
  "/pathways",
  "/schools",
  "/schools/scope-and-sequence",
  "/schools/trust",
  "/schools/study",
  "/research",
  "/research/pilot",
  // The comparisons: the hub, then one page each, in the catalog's order.
  "/versus",
  ...readVersus().catalog.map((entry) => versusPath(entry.slug)),
  ...skills.map((skill) => skillUrl(skill.id)),
];
await writeFile(
  new URL("sitemap.xml", destination),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((path) => `  <url><loc>${escapeHtml(origin + path)}</loc></url>`).join("\n")}\n</urlset>\n`,
);
await writeFile(
  new URL("robots.txt", destination),
  `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
);
const privateBuild = new URL("../artifacts/", import.meta.url);
await mkdir(privateBuild, { recursive: true });
await writeFile(
  new URL("pathways-nginx-map.conf", privateBuild),
  `# Generated catalog whitelist for legacy /pathways?skill= links.\nmap $arg_skill $pathways_document {\n  default /unknown-pathway.html;\n  "" /pathways/index.html;\n${skills.map((skill) => `  ${skill.id} /pathways/${skill.id}/index.html;`).join("\n")}\n}\n`,
);
console.log(`Built ${skills.length} public skill pages and a sitemap.`);
