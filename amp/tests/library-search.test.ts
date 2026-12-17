import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hasPage, libraryDocumentPaths, libraryPages } from "../src/library/catalog";
import { renderFindPage } from "../src/library/find-page";
import { STARTERS } from "../src/library/find";
import { buildSearchIndex } from "../src/library/search/build-index";
import { codeKeys, createLibrarySearch, marks } from "../src/library/search/engine";
import {
  FIND_PATH,
  QUERY_MAX,
  findPath,
  queryFromPath,
} from "../src/library/search/format";
import { libraryCases } from "../src/library/search/relevance";
import { LibraryDocument, type LibraryAssets } from "../src/library/shell";
import { publicPagePaths } from "../src/library/sitemap";

/*
 * The open library's search (src/library/search/): its address, its index
 * and its ranking. The index here is built without the embedding model
 * (as on a machine that hasn't fetched it), so these are the words-only
 * results: each case must still find its page within its limit or the
 * first three. With the model (the image build), every case within its own
 * limit: scripts/library-search-relevance.ts.
 */

const assets: LibraryAssets = {
  css: "/assets/library-00000000.css",
  mathCss: "/assets/library-katex-00000000.css",
  mathFonts: [],
  gate: "/assets/library-gate-00000000.js",
  script: "/assets/library-00000000.js",
  filmPlayer: "/assets/library-film-00000000.js",
  filmCss: "/assets/library-film-00000000.css",
  find: "/assets/library-search-00000000.js",
  findIndex: "/assets/library-search-index-00000000.json",
};

const built = buildSearchIndex();
const engine = built.then(({ index }) => createLibrarySearch(index));
const paths = async (query: string) =>
  (await engine).search(query).pages.map((page) => page.path);

test("a search's address is its words, in the path", () => {
  assert.equal(findPath(""), FIND_PATH);
  assert.equal(findPath("  "), FIND_PATH);
  assert.equal(findPath("keep change flip"), "/find/keep-change-flip");
  assert.equal(findPath("6.NS.A.1"), "/find/6.NS.A.1");
  assert.equal(findPath("CCSS 6.NS.1"), "/find/CCSS-6.NS.1");
  assert.equal(findPath("what's 50%?"), "/find/what%27s-50%25%3F");
  assert.ok(!findPath("a?b#c&d").includes("?"));
  assert.ok(!findPath("a?b#c&d").includes("#"));
  for (const words of ["keep change flip", "6.NS.A.1", "CCSS 6.NS.1", "what's 50%?", "fractions/decimals", "é á ñ"])
    assert.equal(queryFromPath(findPath(words)), words);
  // A typed hyphen reads back as a space, which search reads the same.
  assert.equal(queryFromPath(findPath("y-intercept")), "y intercept");
  // A shared address that is malformed or long recovers, never throws.
  assert.equal(queryFromPath("/find/100%-sure"), "100% sure");
  assert.equal(queryFromPath("/find/%E0%A4%A"), "%E0%A4%A");
  assert.equal(queryFromPath(`/find/${"a".repeat(500)}`).length, QUERY_MAX);
  assert.equal(queryFromPath("/find"), "");
  assert.equal(queryFromPath("/find/"), "");
  assert.equal(queryFromPath("/pathways/slope"), "");
});

test("the index holds every library page, at its own address", async () => {
  const { index, stats } = await built;
  assert.equal(index.semantic, false);
  assert.equal(index.pages.length, libraryPages().length);
  assert.equal(stats.terms, index.terms.split(" ").length);
  assert.equal(index.post.length, stats.terms);
  const search = await engine;
  const all = search.search("a").pages; // any word: the shape of a result
  for (const page of all) assert.ok(hasPage(page.path), page.path);
  const every = new Set(libraryDocumentPaths());
  for (const [kind, slug] of index.pages)
    assert.ok(every.has(kind ? `/films/${slug}` : `/pathways/${slug}`), slug);
});

test("the library's cases find their pages from words alone", async () => {
  const misses: string[] = [];
  for (const { query, expect, top, semantic } of libraryCases) {
    if (semantic) continue;
    const found = await paths(query);
    const at = found.findIndex((path) => expect.includes(path));
    if (at < 0 || at >= Math.max(top, 3))
      misses.push(`${query} (at ${at}) → ${found.slice(0, 5).join(", ")}`);
  }
  assert.deepEqual(misses, []);
});

test("a standards code finds its page however it is typed", async () => {
  for (const query of ["6.NS.A.1", "6.ns.a.1", "6ns1", "6.NS.1", "6 ns 1", "CCSS 6.NS.1", "ccss.math.content.6.ns.a.1", "CCSS.MATH.CONTENT.6.NS.A.1"]) {
    const [first] = (await engine).search(query).pages;
    assert.equal(first?.path, "/pathways/fraction-division", query);
    assert.deepEqual(first?.matchedCodes, ["6.NS.A.1"], query);
  }
  // While typed: the domain's pages, each naming the code it matched.
  for (const query of ["6.n", "6.ns", "6.NS.A"]) {
    const pages = (await engine).search(query).pages;
    assert.ok(pages.length > 3, query);
    for (const page of pages)
      assert.ok(page.matchedCodes.every((code) => code.startsWith("6.NS")), `${query}: ${page.path}`);
  }
  assert.deepEqual(codeKeys("HSA.REI.B.4").sort(), ["arei4", "areib4", "hsarei4", "hsareib4"]);
  assert.deepEqual(codeKeys("6.NS.A.1").sort(), ["6ns1", "6nsa1"]);
});

test("grade words favour that grade; a grade alone lists it", async () => {
  const seventh = (await engine).search("7th grade ratios").pages.slice(0, 3);
  for (const page of seventh) assert.equal(page.band, "7", page.path);
  for (const query of ["kindergarten", "grade 3", "3rd grade", "algebra 1"]) {
    const result = (await engine).search(query);
    assert.ok(result.pages.length > 5, query);
    assert.equal(result.bands.length, 1, query);
    for (const page of result.pages) assert.equal(page.band, result.bands[0], `${query}: ${page.path}`);
  }
  // "video" asks for films.
  const films = (await engine).search("slope video").pages.slice(0, 3);
  for (const page of films) assert.equal(page.kind, "film", page.path);
});

test("plurals and typos read as their words", async () => {
  assert.deepEqual((await paths("ratio")).slice(0, 3), (await paths("ratios")).slice(0, 3));
  for (const [typo, word] of [
    ["fractons", "fraction"],
    ["pythagorus", "pythagorean"],
    ["probablity", "probability"],
    ["dividng fractions", "dividing"],
    ["quadradic", "quadratic"],
  ] as const) {
    const [first] = (await engine).search(typo).pages.filter((page) => page.kind === "lesson");
    assert.ok(first?.title.toLowerCase().includes(word), `${typo} → ${first?.title}`);
  }
});

test("nothing is found for nothing", async () => {
  for (const query of ["", "   ", "zzzq", "the and of", "?!"])
    assert.deepEqual((await engine).search(query).pages, [], JSON.stringify(query));
  // Every word being typed finds something, never a flash of nothing.
  const typed = "pythagorean theorem";
  for (let end = 2; end <= typed.length; end++)
    if (typed[end - 1] !== " ")
      assert.ok((await engine).search(typed.slice(0, end)).pages.length > 0, typed.slice(0, end));
});

test("a lesson page leads its own film", async () => {
  const [first, ...rest] = (await engine).search("quadratic formula").pages;
  assert.equal(first?.path, "/pathways/quadratic-formula");
  assert.ok(rest.slice(0, 3).some((page) => page.path === "/films/quadratic-formula-positive"));
});

test("matched words are marked where they appear", () => {
  const text = "Dividing fractions: what counts as one?";
  assert.deepEqual(
    marks(text, ["fraction", "count"]).map(([a, b]) => text.slice(a, b)),
    ["fractions", "counts"],
  );
  assert.deepEqual(marks(text, []), []);
});

test("every starter search finds pages", async () => {
  for (const words of STARTERS)
    assert.ok((await engine).search(words).pages.length > 0, words);
});

test("the search screen is one document kept out of search engines", () => {
  const html = renderFindPage(assets);
  assert.match(html, /<meta name="robots" content="noindex, follow"\/>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/amp\.corpora\.inc\/find"/);
  assert.match(html, /data-finder="page"/);
  assert.match(html, /role="combobox"/);
  // Its script and index are named, never loaded by the document.
  assert.match(html, /<meta name="amp-find" content="\/assets\/library-search-00000000\.js"\/>/);
  assert.doesNotMatch(html, /<(?:script|link)[^>]+library-search-/);
  // Not a page to list.
  assert.ok(!publicPagePaths([]).some((path) => path.startsWith(FIND_PATH)));
});

test("every library page has the way to search, and the search over it", () => {
  const page = libraryPages()[0]!;
  const html = renderToStaticMarkup(
    createElement(LibraryDocument, {
      page,
      assets,
      data: {},
      math: false,
      children: createElement("p", null, "Body"),
    }),
  );
  assert.match(html, /<a href="\/find" class="library-find-link" data-find-link="">/);
  assert.match(html, /<dialog class="library-find-dialog" aria-label="Search">/);
  assert.match(html, /data-finder="dialog"/);
  assert.doesNotMatch(html, /name="robots"/);
  // The search screen has its own field, not a second one over it.
  const find = renderFindPage(assets);
  assert.doesNotMatch(find, /library-find-dialog/);
});
