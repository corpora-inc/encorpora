/**
 * Every public page reads without JavaScript (docs/seo.md): what a search
 * engine or an AI crawler that never runs the app gets. For each page the
 * sitemap lists, the document must have its words (a minimum of text and one
 * h1), a unique title and description, its own canonical address, share
 * tags, valid structured data, a sitemap date, no robots line that keeps it
 * out, and a way to it from the home page by links. Runs at the end of the
 * build (npm run build:public-pathways), over dist/ as docker/nginx.conf
 * serves it:
 *
 *   tsx scripts/check-public-documents.ts
 *
 * or over a served site, fetching each page as a crawler does, with the
 * server's answers for a missing page, an app screen and a trailing slash:
 *
 *   tsx scripts/check-public-documents.ts --origin https://amp.corpora.inc
 */
import { readFile } from "node:fs/promises";
import { robotsAllows } from "../src/library/sitemap";
import { bodyText, documentFile } from "./sitemap-dates.mjs";

/** Fewer characters than this is a shell, not a page. The shortest real page
 * (a film's watch page) says about 2,000. */
const MIN_TEXT = 600;
const PUBLIC_ORIGIN = "https://amp.corpora.inc";

const at = process.argv.indexOf("--origin");
const served = at < 0 ? undefined : process.argv[at + 1]?.replace(/\/$/, "");
const dist = new URL("../dist/", import.meta.url);

async function read(path: string): Promise<{ status: number; html: string; robots: string }> {
  if (served) {
    const response = await fetch(served + path, {
      redirect: "manual",
      headers: { "user-agent": "AMP public document check" },
    });
    return {
      status: response.status,
      html: await response.text(),
      robots: response.headers.get("x-robots-tag") ?? "",
    };
  }
  const file = path.endsWith(".xml") || path.endsWith(".txt") ? path.slice(1) : documentFile(path);
  try {
    return { status: 200, html: await readFile(new URL(file, dist), "utf8"), robots: "" };
  } catch {
    return { status: 404, html: "", robots: "" };
  }
}

const failures: string[] = [];
const fail = (path: string, problem: string) => failures.push(`${path}: ${problem}`);
const all = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1] ?? "");
const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "";

const sitemap = await read("/sitemap.xml");
if (sitemap.status !== 200) throw new Error("check-public-documents: no sitemap.xml");
const entries = [...sitemap.html.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)];
if (entries.length < 10) throw new Error("check-public-documents: the sitemap lists almost nothing");
const robots = await read("/robots.txt");
if (!robots.html.includes(`Sitemap: ${PUBLIC_ORIGIN}/sitemap.xml`)) fail("/robots.txt", "doesn't name the sitemap");

const titles = new Map<string, string>();
const descriptions = new Map<string, string>();
const lengths: [string, number][] = [];
/** The pages each page links to, by path. */
const links = new Map<string, string[]>();
const paths = entries.map(([, loc]) => new URL(loc!).pathname);
let next = 0;
async function check() {
  for (let index; (index = next++) < entries.length; ) {
    const path = paths[index]!;
    const lastmod = entries[index]![2];
    if (!lastmod || !Number.isFinite(Date.parse(lastmod))) fail(path, "no sitemap lastmod");
    if (!robotsAllows(robots.html, path)) fail(path, "robots.txt disallows it");
    const { status, html, robots: header } = await read(path);
    if (status !== 200) {
      fail(path, `status ${status}`);
      continue;
    }
    if (/noindex/.test(header)) fail(path, `X-Robots-Tag ${header}`);
    const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? "";
    const metas = all(head, /(<meta\b[^>]*>)/gi);
    const meta = (key: string) => metas.filter((tag) => new RegExp(`(?:name|property)="${key}"`).test(tag));
    const one = (key: string) => {
      const tags = meta(key);
      if (tags.length !== 1) fail(path, `${tags.length} ${key} tags`);
      return attribute(tags[0] ?? "", "content");
    };
    const title = all(head, /<title>([\s\S]*?)<\/title>/gi);
    if (title.length !== 1 || !title[0]!.trim()) fail(path, `${title.length} titles`);
    const description = one("description");
    if (description.length < 70) fail(path, `description too short (${description.length})`);
    for (const [seen, value, what] of [
      [titles, title[0] ?? "", "title"],
      [descriptions, description, "description"],
    ] as const) {
      const earlier = seen.get(value);
      if (earlier) fail(path, `repeats ${earlier}'s ${what}`);
      else seen.set(value, path);
    }
    const canonical = all(head, /(<link\b[^>]*rel="canonical"[^>]*>)/gi);
    if (canonical.length !== 1 || attribute(canonical[0]!, "href") !== PUBLIC_ORIGIN + path)
      fail(path, `canonical ${canonical.map((tag) => attribute(tag, "href")).join(", ") || "missing"}`);
    if (meta("robots").some((tag) => /noindex/.test(attribute(tag, "content")))) fail(path, "meta robots noindex");
    for (const key of ["og:title", "og:description", "og:url", "og:image", "twitter:card"]) one(key);
    for (const data of all(html, /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi))
      try {
        JSON.parse(data);
      } catch {
        fail(path, "structured data that isn't JSON");
      }
    const body = html
      .replace(/<head\b[\s\S]*?<\/head>/i, "")
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, "");
    links.set(
      path,
      all(body, /<a\b[^>]*?\shref="([^"]+)"/gi)
        .map((href) => new URL(href.replace(/&amp;/g, "&"), PUBLIC_ORIGIN + path))
        .filter((url) => url.origin === PUBLIC_ORIGIN)
        .map((url) => url.pathname.replace(/(.)\/$/, "$1")),
    );
    const h1 = body.match(/<h1\b/gi)?.length ?? 0;
    if (h1 !== 1) fail(path, `${h1} h1s`);
    if (/<[^>]+\sdata-static-words(?:="")?[^>]*\shidden(?:=""|\s|>)|<[^>]+\shidden(?:="")?[^>]*\sdata-static-words/.test(body))
      fail(path, "static words marked hidden (text extractors drop them)");
    const text = bodyText(html).length;
    if (text < MIN_TEXT) fail(path, `${text} characters of text (minimum ${MIN_TEXT})`);
    lengths.push([path, text]);
  }
}
await Promise.all(Array.from({ length: served ? 8 : 16 }, check));

// A page only the sitemap names, or a group whose pages link only to each
// other, is one a search engine rarely fetches.
const reached = new Set(["/"]);
for (const path of reached) for (const link of links.get(path) ?? []) reached.add(link);
for (const path of links.keys()) if (!reached.has(path)) fail(path, "no links lead to it from /");

if (served) {
  // What a crawler gets elsewhere: a missing page is a 404, an app screen says
  // noindex, and a trailing slash names the canonical address.
  const missing = await read("/no-such-page");
  if (missing.status !== 404) fail("/no-such-page", `status ${missing.status}`);
  const app = await read("/sign-in");
  if (!/noindex/.test(app.robots)) fail("/sign-in", "no X-Robots-Tag noindex");
  const slash = await read("/schools/");
  if (!slash.html.includes(`<link rel="canonical" href="${PUBLIC_ORIGIN}/schools">`))
    fail("/schools/", "canonical isn't /schools");
}

const groups = new Map<string, number[]>();
for (const [path, length] of lengths) {
  const group = path === "/" ? "/" : path.replace(/^(\/[^/]+\/)[^/]+$/, "$1*");
  groups.set(group, [...(groups.get(group) ?? []), length]);
}
for (const [group, values] of [...groups].sort()) {
  values.sort((a, b) => a - b);
  console.log(
    `${group.padEnd(32)} ${String(values.length).padStart(4)} page(s), text ${values[0]}–${values.at(-1)} characters`,
  );
}
if (failures.length) {
  console.error(failures.slice(0, 50).join("\n"));
  console.error(`check-public-documents: ${failures.length} problem(s)`);
  process.exit(1);
}
console.log(`check-public-documents: ${entries.length} public pages read without JavaScript${served ? ` at ${served}` : ""}.`);
