/**
 * The open library's search (library/search/), scored against the app's
 * search relevance set (search/relevance-set.ts) and the library's own
 * cases (library/search/relevance.ts: codes, typos, plurals, grades), next
 * to the server's blend (server/search.ts) on the same questions.
 *
 * Scored by page, as a visitor lands: a hit on a skill, type or lesson
 * document is its skill's page (a lesson, every page that teaches it), a
 * film is its watch page. Prints top-1 and top-5 for each; the library's
 * cases also count a hit within each case's own limit.
 *
 * The browser index is built as the image builds it: with the model and
 * vectors when they are here (`npm run build:search`), words alone if not.
 * The server's blend needs them.
 *
 *     npx tsx scripts/library-search-relevance.ts [--verbose] [--strict]
 *
 * `--strict` fails unless every library case is found within its limit.
 */
import { libraryPages } from "../src/library/catalog";
import { createLibrarySearch } from "../src/library/search/engine";
import { libraryCases } from "../src/library/search/relevance";
import { relevanceSet } from "../src/search/relevance-set";
import { sourceCorpus } from "../src/search/source-corpus";
import { loadSemanticSearch } from "../src/server/search";
import { librarySearchIndexes } from "./lib/library-search-index";

const verbose = process.argv.includes("--verbose");
const strict = process.argv.includes("--strict");
const docs = sourceCorpus();
const byId = new Map(docs.map((doc) => [doc.id, doc]));
const pages = libraryPages();
const filmPage = new Map(
  pages.flatMap((page) => (page.kind === "film" ? [[page.film.id, page.path] as const] : [])),
);
const lessonPages = new Map<string, Set<string>>();
for (const page of pages)
  if (page.kind === "skill")
    for (const lesson of page.lessons) {
      const at = lessonPages.get(lesson.id) ?? new Set<string>();
      at.add(page.path);
      lessonPages.set(lesson.id, at);
    }

/** The page a search document lands on; a glossary term has none. */
const pageOf = (id: string) => {
  const doc = byId.get(id);
  if (!doc || doc.kind === "term") return undefined;
  return doc.kind === "film" ? filmPage.get(doc.target) : `/pathways/${doc.skill}`;
};
const expected = (ids: readonly string[]) => {
  const out = new Set<string>();
  for (const id of ids) {
    const doc = byId.get(id);
    if (doc?.kind === "lesson") for (const path of lessonPages.get(doc.target) ?? []) out.add(path);
    const path = pageOf(id);
    if (path) out.add(path);
  }
  return out;
};

const { index, stats } = (await librarySearchIndexes()).library;
const browser = createLibrarySearch(index);
let server: Awaited<ReturnType<typeof loadSemanticSearch>> | undefined;
try {
  server = await loadSemanticSearch(docs);
} catch (error) {
  console.warn(`The server's blend needs the model (npm run build:search): ${String(error)}`);
}
const engines: [string, (query: string) => Promise<string[]>][] = [
  [`browser (${index.semantic ? "words and meaning" : "words alone"})`, async (query) => browser.search(query).pages.map((page) => page.path)],
];
if (server) {
  const blend = server;
  engines.unshift([
    "server blend",
    async (query) => [...new Set((await blend.search(query)).map((hit) => pageOf(hit.id)).filter((path): path is string => !!path))],
  ]);
}

console.log(`Index: ${index.pages.length} pages, ${stats.terms} words.`);
let missed = 0;
for (const [name, run] of engines) {
  let first = 0;
  let five = 0;
  let scored = 0;
  const misses: string[] = [];
  for (const { query, expect } of relevanceSet) {
    const want = expected(expect);
    if (!want.size) continue;
    scored++;
    const found = await run(query);
    if (want.has(found[0]!)) first++;
    if (found.slice(0, 5).some((path) => want.has(path))) five++;
    else misses.push(`  ✗ ${query} → ${found.slice(0, 3).join(", ")}`);
  }
  console.log(`${name}: relevance set top-1 ${first}/${scored}, top-5 ${five}/${scored}`);
  if (verbose && misses.length) console.log(misses.join("\n"));

  let caseFirst = 0;
  let caseFive = 0;
  let within = 0;
  const caseMisses: string[] = [];
  for (const { query, expect, top } of libraryCases) {
    const found = await run(query);
    const at = found.findIndex((path) => expect.includes(path));
    if (at === 0) caseFirst++;
    if (at >= 0 && at < 5) caseFive++;
    if (at >= 0 && at < top) within++;
    else caseMisses.push(`  ✗ ${query} (within ${top}, found at ${at < 0 ? "none" : at + 1}) → ${found.slice(0, 3).join(", ")}`);
  }
  const n = libraryCases.length;
  console.log(`${name}: library cases top-1 ${caseFirst}/${n}, top-5 ${caseFive}/${n}, within limit ${within}/${n}`);
  if (verbose && caseMisses.length) console.log(caseMisses.join("\n"));
  if (name.startsWith("browser")) missed = n - within;
}
await server?.close();
if (strict && missed) {
  console.error(`${missed} library cases not found within their limits.`);
  process.exit(1);
}
