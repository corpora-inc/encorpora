/*
 * The open library's build (docs: the design's §2): every library page as a
 * whole document that reads without JavaScript, the two small scripts and
 * the stylesheet they share, and the sitemaps. Runs after `vite build` and
 * build-public-pathways (its share cards), before build-home-document (which
 * rewrites dist/index.html). The pages load no app, ever: "See it on the map"
 * is a link to the map's own address, `/pathways`. A page with a film
 * names the film player's module (web/library-film.ts), built here on its
 * own and loaded only when a visitor reaches for the film. Search is the
 * same: its script (web/library-search.ts) and its index (with the
 * embedding model's nearest pages, scripts/lib/library-search-index.ts)
 * load only when a visitor reaches for search; the search screen, `/find`,
 * is one more document.
 *
 * The search pages (library/search-pages.ts: the worksheet pages, their hub
 * and the guides) are library documents too, built here after the library's.
 *
 *   tsx scripts/build-library.tsx [--only <skill-id>|films/<slug>|/<search-page-path>,…]
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { transform } from "esbuild";
import {
  LIBRARY_TARGET,
  filmPlayerScript,
  libraryScript,
} from "./lib/library-script";
import { printFigureCss, publicationCss } from "../src/content/print-exercise";
import { printMathStyles } from "../src/content/PrintMathText";
import {
  libraryPages,
  type LibraryPage,
} from "../src/library/catalog";
import type { LibraryAssets, ShareImage } from "../src/library/shell";
import { renderSkillPage } from "../src/library/skill-page";
import { renderWatchPage } from "../src/library/watch-page";
import { renderFindPage } from "../src/library/find-page";
import { filmsPage, renderFilmsPage } from "../src/library/films-page";
import { serializeIndex } from "../src/library/search/wire";
import { filmNarration } from "../src/library/search/build-index";
import { librarySearchIndexes } from "./lib/library-search-index";
import { renderSearchPage } from "../src/library/search-page";
import { searchPages, type SearchPage } from "../src/library/search-pages";
import {
  PAGES_SITEMAP,
  publicPagePaths,
  robotsTxt,
  sitemapIndex,
  urlset,
} from "../src/library/sitemap";
import { versusPath } from "../src/versus/catalog";
import { coinFaceUrl } from "../src/web/scene/coin-art";
import { readVersus } from "../src/versus/files";

const started = performance.now();
const amp = new URL("../", import.meta.url);
const dist = new URL("dist/", amp);
const assetsDir = new URL("assets/", dist);
/** A page over this, gzip, fails the build (design §2.6). */
const PAGE_LIMIT = 120 * 1024;

const only = (() => {
  const at = process.argv.indexOf("--only");
  return at < 0 ? undefined : new Set(process.argv[at + 1]?.split(","));
})();

const hash = (content: string | Uint8Array) =>
  createHash("sha256").update(content).digest("base64url").slice(0, 8);

async function emitFile(
  name: string,
  extension: string,
  content: string | Uint8Array,
) {
  const file = `${name}-${hash(content)}.${extension}`;
  await writeFile(new URL(file, assetsDir), content);
  return `/assets/${file}`;
}
const emit = emitFile;

/** Top-level rules and at-rules of a stylesheet, comments removed. */
function topLevelBlocks(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) {
      blocks.push(text.slice(start, i + 1).trim());
      start = i + 1;
    } else if (text[i] === ";" && depth === 0) start = i + 1;
  }
  if (depth !== 0) throw new Error("Unbalanced stylesheet");
  return blocks;
}

/** AMP's tokens, as a reading page needs them: the light roles, the dark
 * ones by system preference, and the scales. Not the app's Colorful look,
 * its explicit theme choice (the library follows the system), or the
 * atlas scene's colors. */
function libraryTokens(tokens: string): string {
  const kept = topLevelBlocks(tokens).filter((block) => {
    const prelude = block.slice(0, block.indexOf("{"));
    return !(
      /data-look|data-theme|@property|@supports/.test(prelude) ||
      /--atlas|--look-/.test(block)
    );
  });
  if (!kept.some((block) => block.includes("prefers-color-scheme: dark")))
    throw new Error("tokens.css: no dark block kept");
  return kept.join("\n");
}

/** A lesson illustration drawn for paper, its ink written into it
 * (library/paper.ts marks it), keeps its paper in the dark theme: the light
 * theme's colors, taken from the light `:root` block so they have one
 * owner. */
function paperTokens(tokens: string): string {
  const light = topLevelBlocks(tokens).find(
    (block) =>
      block.slice(0, block.indexOf("{")).trim() === ":root" &&
      block.includes("--color-surface:"),
  );
  const colors = light?.match(/--color-[\w-]+\s*:[^;]+;/g);
  if (!colors?.length) throw new Error("tokens.css: no light :root colors");
  return `@media screen and (prefers-color-scheme: dark){.library [data-library-paper]{${colors.join("")}color-scheme:light;color:var(--color-on-surface);background:var(--color-figure-paper);border-radius:var(--radius-panel)}}`;
}

/** The printed problems' layout rules (`.print-*`), as the problems render
 * with them; library.css sets their colors from roles. */
function printRules(): string {
  const rules = topLevelBlocks(publicationCss).filter((rule) =>
    rule
      .slice(0, rule.indexOf("{"))
      .split(",")
      .every((selector) => selector.trim().startsWith(".print-")),
  );
  if (!rules.length) throw new Error("publicationCss has no .print- rules");
  return rules.join("\n");
}

async function minifyCss(css: string) {
  return (await transform(css, { loader: "css", minify: true, target: LIBRARY_TARGET }))
    .code;
}

/** KaTeX's stylesheet with its fonts pointed at Vite's hashed copies, woff2
 * only (every supported browser reads it). */
async function mathStylesheet(assetNames: readonly string[]) {
  const katex = await readFile(
    new URL("node_modules/katex/dist/katex.min.css", amp),
    "utf8",
  );
  const fonts = new Map<string, string>();
  const used = [
    ...katex.matchAll(/src:url\(fonts\/(KaTeX_[\w-]+)\.woff2\)/g),
  ].map((match) => match[1]!);
  for (const font of used) {
    // Vite's copy, else (a font small enough that Vite inlined it into the
    // app's stylesheet) one of the library's own.
    const file =
      assetNames.find(
        (name) =>
          name.startsWith(`${font}-`) &&
          name.endsWith(".woff2") &&
          /^[\w-]{8}$/.test(name.slice(font.length + 1, -".woff2".length)),
      ) ??
      (await emitFile(
        font,
        "woff2",
        await readFile(
          new URL(`node_modules/katex/dist/fonts/${font}.woff2`, amp),
        ),
      ));
    fonts.set(font, file.startsWith("/") ? file : `/assets/${file}`);
  }
  const css = katex.replace(
    /src:url\(fonts\/(KaTeX_[\w-]+)\.woff2\) format\("woff2"\)(?:,url\([^)]*\) format\("[^"]*"\))*/g,
    (_, font: string) => `src:url(${fonts.get(font)!}) format("woff2")`,
  );
  if (/url\(fonts\//.test(css))
    throw new Error("katex.min.css: a font this build didn't rewrite");
  const preload = ["KaTeX_Main-Regular", "KaTeX_Math-Italic", "KaTeX_Main-Bold"];
  return {
    css,
    fonts: preload.map((font) => {
      const url = fonts.get(font);
      if (!url) throw new Error(`No ${font} to preload`);
      return url;
    }),
  };
}

/** The coin faces' files, for the data URLs a figure draws them with (the
 * app serves files too: web/scene/coin-art.files.ts). Vite's copy where its
 * bytes match, else the library's own. */
async function coinFiles(names: readonly string[]) {
  const files = new Map<string, string>();
  for (const [kind, dataUrl] of Object.entries(coinFaceUrl)) {
    const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
    let served: string | undefined;
    for (const name of names.filter((name) =>
      new RegExp(`^${kind}-[\\w-]{8}\\.webp$`).test(name),
    ))
      if (bytes.equals(await readFile(new URL(name, assetsDir))))
        served = `/assets/${name}`;
    files.set(dataUrl, served ?? (await emitFile(`coin-${kind}`, "webp", bytes)));
  }
  return files;
}

/** A page's embedded images as files: a page links what the app links. */
function linkImages(html: string, files: ReadonlyMap<string, string>, path: string) {
  let linked = html;
  for (const [dataUrl, url] of files) linked = linked.split(dataUrl).join(url);
  const left = /data:image\/[\w+]+;base64,[\w+/=]{1024}/.exec(linked);
  if (left) throw new Error(`${path} embeds an image: ${left[0].slice(0, 40)}…`);
  return linked;
}

const assetNames = await readdir(assetsDir);
const coins = await coinFiles(assetNames);
const math = await mathStylesheet(assetNames);
const tokens = await readFile(new URL("src/web/ui/tokens.css", amp), "utf8");
const ownCss = await readFile(new URL("src/library/library.css", amp), "utf8");
// The app's own look for a lesson and its glossary words, the same files
// the app loads (web/app/styles.ts), after the library's rules.
const lessonCss = await Promise.all(
  ["src/web/lesson-sheet.css", "src/web/ui/glossary-term.css"].map((file) =>
    readFile(new URL(file, amp), "utf8"),
  ),
);
const css = await minifyCss(
  [
    libraryTokens(tokens),
    paperTokens(tokens),
    printFigureCss(),
    printMathStyles,
    printRules(),
    ownCss,
    ...lessonCss,
  ].join("\n"),
);

// The film player: its module, its stylesheet and the files they link (the
// money art, named as the app's build names it, so the same file).
const filmPlayer = await filmPlayerScript();
for (const file of [filmPlayer.js, filmPlayer.css, ...filmPlayer.files])
  await writeFile(new URL(file.name, assetsDir), file.contents);

// Search: its index and its script, named by every page, loaded on demand.
const { library: search, films: filmSearch } = await librarySearchIndexes();
const searchIndex = serializeIndex(search.index);
const filmSearchIndex = serializeIndex(filmSearch.index);
const searchScript = await libraryScript("src/web/library-search.ts", false);

const assets: LibraryAssets = {
  css: await emit("library", "css", css),
  mathCss: await emit("library-katex", "css", await minifyCss(math.css)),
  mathFonts: math.fonts,
  gate: await emit("library-gate", "js", await libraryScript("src/web/library-gate.ts")),
  script: await emit("library", "js", await libraryScript("src/web/library-entry.ts")),
  filmPlayer: `/assets/${filmPlayer.js.name}`,
  filmCss: `/assets/${filmPlayer.css.name}`,
  find: await emit("library-search", "js", searchScript),
  findIndex: await emit("library-search-index", "json", searchIndex),
  findFilms: await emit("library-search-films", "json", filmSearchIndex),
  findSaid: await emit("library-search-said", "json", JSON.stringify(filmNarration())),
};

const cards = JSON.parse(
  await readFile(new URL("artifacts/pathway-cards.json", amp), "utf8"),
) as Record<string, string>;

/** `--only` names a skill page by its skill's id, a watch page by
 * `films/<slug>`, a search page by its path. */
const onlyKey = (page: LibraryPage | SearchPage) =>
  page.kind === "film"
    ? `films/${page.film.slug}`
    : page.kind === "skill"
      ? page.skillId!
      : page.path;
const pages = [...libraryPages(), ...searchPages()].filter(
  (page) => !only || only.has(onlyKey(page)),
);

/** A page's whole document. */
/** A skill's share card, for its page and for a watch page with no still. */
function shareCard(skillId: string, title: string): ShareImage {
  const card = cards[skillId];
  if (!card) throw new Error(`${skillId}: no share card`);
  return {
    url: `https://amp.corpora.inc${card}`,
    alt: `${title}, on AMP's map of math skills.`,
  };
}

/** A search page's share card (scripts/build-public-pathways.ts), by its
 * path. */
function searchCard(page: Pick<SearchPage, "path" | "card">): ShareImage {
  const card = cards[page.path];
  if (!card) throw new Error(`${page.path}: no share card`);
  return { url: `https://amp.corpora.inc${card}`, alt: page.card.alt };
}

async function render(page: LibraryPage | SearchPage): Promise<string> {
  if (page.kind !== "skill" && page.kind !== "film")
    return linkImages(renderSearchPage(page, assets, searchCard(page)), coins, page.path);
  if (page.kind === "film") {
    // The transcript as a file too, immutable beside the library's assets.
    const transcript =
      page.film.transcript &&
      (await emit(
        `${page.film.slug}-transcript`,
        "txt",
        `${page.film.title}\n\n${page.film.transcript}\n`,
      ));
    const skill = page.skills[0]!;
    return renderWatchPage(
      page,
      assets,
      transcript ? { transcript } : {},
      shareCard(skill.id, skill.title),
    );
  }
  return linkImages(
    renderSkillPage(page, assets, shareCard(page.skillId!, page.skill.title)),
    coins,
    page.path,
  );
}
if (only && pages.length !== only.size)
  throw new Error(`--only: no page for some of ${[...only].join(", ")}`);
const titles = new Map<string, string>();
const descriptions = new Map<string, string>();
const sizes: number[] = [];
for (const page of pages) {
  for (const [seen, value] of [
    [titles, page.title],
    [descriptions, page.description],
  ] as const) {
    const earlier = seen.get(value);
    if (earlier)
      throw new Error(`${page.path} repeats ${earlier}'s "${value}"`);
    seen.set(value, page.path);
  }
  const html = await render(page);
  const size = gzipSync(html, { level: 6 }).length;
  if (size > PAGE_LIMIT)
    throw new Error(`${page.path} is ${size} B gzip, over ${PAGE_LIMIT}`);
  sizes.push(size);
  const directory = new URL(`.${page.path}/`, dist);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("index.html", directory), html);
}

// The search screen: one document for `/find` and every `/find/<words>`.
await mkdir(new URL("find/", dist), { recursive: true });
await writeFile(new URL("find/index.html", dist), renderFindPage(assets));

// Every film: `/films`, and one document for every `/films/find/<words>`.
const films = filmsPage();
for (const [seen, value] of [
  [titles, films.title],
  [descriptions, films.description],
] as const)
  if (seen.has(value)) throw new Error(`${films.path} repeats ${seen.get(value)}'s "${value}"`);
for (const [path, search] of [
  ["films/", false],
  ["films/find/", true],
] as const) {
  const html = renderFilmsPage(assets, searchCard(films), { search });
  const size = gzipSync(html, { level: 6 }).length;
  if (size > PAGE_LIMIT) throw new Error(`/${path} is ${size} B gzip, over ${PAGE_LIMIT}`);
  if (!search) console.log(`/films: ${size} B gzip.`);
  await mkdir(new URL(path, dist), { recursive: true });
  await writeFile(new URL(`${path}index.html`, dist), html);
}

if (!only) {
  const versus = readVersus().catalog.map((entry) => versusPath(entry.slug));
  await writeFile(new URL(PAGES_SITEMAP, dist), urlset(publicPagePaths(versus)));
  await writeFile(new URL("sitemap.xml", dist), sitemapIndex([PAGES_SITEMAP]));
  await writeFile(new URL("robots.txt", dist), robotsTxt());
}

const gz = (text: string) => gzipSync(text, { level: 6 }).length;
sizes.sort((a, b) => a - b);
console.log(
  `Built ${pages.length} library pages (${pages.filter((page) => page.kind === "film").length} of them watch pages, ${pages.filter((page) => page.kind !== "film" && page.kind !== "skill").length} search pages) in ${((performance.now() - started) / 1000).toFixed(1)} s. ` +
    `Page gzip: median ${sizes[sizes.length >> 1]} B, largest ${sizes.at(-1)} B. ` +
    `Stylesheet ${gz(css)} B gzip. Film player ${gz(String(filmPlayer.js.contents))} B gzip, its stylesheet ${gz(String(filmPlayer.css.contents))} B. ` +
    `Search: script ${gz(searchScript)} B gzip, index ${gz(searchIndex)} B gzip, films index ${gz(filmSearchIndex)} B gzip (${search.stats.pages} pages, ${search.stats.terms} words, ${search.stats.nearEntries} with nearest pages${search.index.semantic ? "" : "; words only"}).`,
);
