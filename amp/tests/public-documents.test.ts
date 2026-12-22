import assert from "node:assert/strict";
import test from "node:test";
import {
  bodyText,
  datePages,
  digest,
  documentFile,
  sitemapPaths,
  withLastmod,
} from "../scripts/sitemap-dates.mjs";
import {
  STATIC_WORDS_ATTRIBUTE,
  paintedScreen,
  paintedWords,
  prerenderedWords,
  inertScreen,
  appSheets,
  routeSheets,
  sheetsFor,
  withStaticWords,
} from "../scripts/lib/static-words";
import { breadcrumbList, homeJsonLd } from "../scripts/lib/structured-data";
import {
  SHELL_MATH_FONTS,
  withoutMathFontPreloads,
} from "../scripts/lib/math-font-preloads";
import { readFileSync } from "node:fs";

const shell = `<!doctype html><html><head><title>AMP</title></head><body>
    <div id="root"><div class="app-loading"><div class="app-loading-content"></div></div></div>
  </body></html>`;

test("static words follow #root, unpainted with JavaScript, shown without it", () => {
  const html = withStaticWords(
    shell,
    prerenderedWords('<main><h1 id="t">Hello</h1><p>Words</p></main>', [{ "@type": "Thing", name: "</script>" }], ["/assets/a.css"]),
  );
  // After #root, which keeps the loading wave alone (public/entry-guard.js).
  assert.match(html, /<div id="root"><div class="app-loading">[\s\S]*?<\/div><\/div><\/div>\n<div class="amp-static" data-static-words="">/);
  // Hidden by a stylesheet before the first paint, never by `hidden`, which
  // text extractors such as Readability drop.
  assert.doesNotMatch(html, /\shidden[\s=>]/);
  assert.match(html, /<style>\.amp-static\{display:none\}/);
  assert.match(html, /<noscript><link rel="stylesheet" href="\/assets\/a.css"><style>\.amp-static\{display:block\}<\/style><\/noscript>\n<\/head>/);
  // Structured data can't close its own script.
  assert.match(html, /"name":"\\u003c\/script>"/);
  assert.ok(html.indexOf(STATIC_WORDS_ATTRIBUTE) > html.indexOf("</head>"));
});

test("static words are refused when they aren't one element, are marked hidden, or come twice", () => {
  const words = (html: string) => ({ html, className: "x", styles: "", data: [] });
  assert.throws(() => withStaticWords(shell, words("<p class=x>a</p><p>b</p>")), /one \.x element/);
  assert.throws(() => withStaticWords(shell, words('<p class="x" hidden>a</p>')), /hidden/);
  const once = withStaticWords(shell, words('<p class="x">a</p>'));
  assert.throws(() => withStaticWords(once, words('<p class="x">a</p>')), /already/);
  assert.throws(() => withStaticWords("<html><body><main></main></body></html>", words('<p class="x">a</p>')), /#root/);
});

test("a prerendered screen is inert: its media never load with the app, its forms send nothing", () => {
  const markup =
    '<link rel="preload" as="image" imageSrcSet="/assets/b.webp 1x"/>' +
    '<picture><source media="(prefers-color-scheme: dark)" srcSet="/assets/d.webp"/><img src="/assets/l.webp" alt="A &gt; B" loading="eager" fetchpriority="high" width="2"/></picture>' +
    '<img src="/assets/c.webp" alt="Badge"/>' +
    '<video preload="none" poster="/assets/p.webp" src="/v.mp4"><source src="/v.webm" type="video/webm"/></video>' +
    '<form class="f" novalidate=""><label>Work email<input name="email"/></label><button type="submit">Send</button></form>';
  const quiet = inertScreen(markup);
  assert.doesNotMatch(quiet, /<link\b/);
  assert.equal(quiet.match(/<img\b/g)?.length, 2);
  assert.equal(quiet.match(/loading="lazy"/g)?.length, 2);
  assert.doesNotMatch(quiet, /eager|fetchpriority|poster=|\.mp4|\.webm/);
  // A crawler still reads every picture and its words.
  for (const kept of ['src="/assets/l.webp"', 'srcSet="/assets/d.webp"', 'alt="A &gt; B"', 'alt="Badge"', 'width="2"'])
    assert.ok(quiet.includes(kept), kept);
  assert.doesNotMatch(quiet, /<form|type="submit"/);
  assert.match(quiet, /<label>Work email<input name="email"\/><\/label><button type="button">Send<\/button>/);
  assert.ok(prerenderedWords(markup, [], []).html.includes(quiet));
});

test("a prerendered page links only the stylesheets that style it, and none twice", () => {
  const sheets = new Map([
    ["/assets/page.css", "._hero_ab12c_3{color:red}"],
    ["/assets/other.css", "._heroic_ab12c_9{color:blue}"],
    ["/assets/linked.css", "._title_xy9zq_1{}"],
  ]);
  const markup = '<div class="_hero_ab12c_3 active"><h1 class="_title_xy9zq_1">A</h1></div>';
  assert.deepEqual(sheetsFor(markup, sheets, new Set(["/assets/linked.css"])), ["/assets/page.css"]);
});

test("a painted copy is the page's first paint: its gate first, its screen's stylesheets in the app's order", () => {
  const document = `<!doctype html><html><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width" /><title>AMP</title></head><body>
    <div id="root"><div class="app-loading"><div class="app-loading-content"></div></div></div>
  </body></html>`;
  const html = withStaticWords(
    document,
    paintedWords('<main><h1 id="t">Hello</h1><img src="/assets/a.webp" loading="eager" alt=""/></main>', [{ "@type": "Thing" }], {
      sheets: ["/assets/shared.css", "/assets/page.css"],
      gate: "/assets/static-paint-gate-abc.js",
    }, { crawl: "<p>For readers</p>" }),
  );
  // The gate runs before anything else in the head can wait on a stylesheet.
  assert.match(html, /<meta name="viewport" content="width=device-width" \/>\s*<script src="\/assets\/static-paint-gate-abc\.js"><\/script>\s*<title>/);
  // The screen's stylesheets, in order, as real links: the first paint waits for them.
  assert.ok(html.indexOf('<link rel="stylesheet" crossorigin href="/assets/shared.css">') < html.indexOf('<link rel="stylesheet" crossorigin href="/assets/page.css">'));
  assert.doesNotMatch(html, /<noscript>[^]*<link/);
  // Hidden unless the gate says on; then over #root, opaque, under the entry guard's notice.
  assert.match(html, /\.amp-static\{display:none\}\nhtml\[data-static-paint="on"\] \.amp-static\{display:block;position:absolute;top:0;left:0;right:0;z-index:2147483646;min-height:100dvh;background:var\(--color-surface\)\}/);
  // Without JavaScript the copy is the page, in the flow, and the wave goes.
  assert.match(html, /<noscript><style>html \.amp-static\{display:block\}#root\{display:none\}<\/style><\/noscript>/);
  // After #root, which keeps the wave alone; its pictures load as the screen's do.
  assert.match(html, /<\/div><\/div><\/div>\n<div class="amp-static" data-static-words=""><main><h1 id="t">Hello<\/h1><img src="\/assets\/a.webp" loading="eager" alt=""><\/main><div class="amp-static-crawl"><p>For readers<\/p><\/div><\/div>/);
  assert.match(html, /\.amp-static-crawl\{display:none\}/);
  assert.throws(() => withStaticWords("<html><head></head><body><div id=\"root\"></div></body></html>", paintedWords("<h1>A</h1>", [], { sheets: [], gate: "/g.js" })), /viewport/);
});

test("a painted screen's forms keep their look and send nothing, and take no typing before the app's", () => {
  const painted = paintedScreen(
    '<link rel="preload" as="image" imageSrcSet="/assets/b.webp 1x"/>' +
      '<form class="_form_ab12c_1" novalidate="" action="/x" method="post"><label>Email<input name="email"/></label><button type="submit" class="b">Send</button></form>' +
      '<img src="/assets/l.webp" loading="eager" fetchpriority="high"/>',
  );
  assert.doesNotMatch(painted, /<link\b|<form\b|type="submit"|action=|method=|novalidate/);
  assert.match(painted, /<div role="presentation" inert="" class="_form_ab12c_1"><label>Email<input name="email"\/><\/label><button type="button" class="b">Send<\/button><\/div>/);
  assert.match(painted, /<img src="\/assets\/l.webp" loading="eager" fetchpriority="high"\/>/);
});

test("a screen's stylesheets come in the order Vite's preload adds them, minus the document's own", () => {
  const manifest = {
    "src/screen.ts": { file: "screen.js", imports: ["_a.js", "_b.js"], css: ["assets/screen.css"] },
    "_a.js": { file: "a.js", imports: ["_c.js"], css: ["assets/a.css"] },
    "_b.js": { file: "b.js", imports: ["_c.js"], css: ["assets/b.css", "assets/entry.css"] },
    "_c.js": { file: "c.js", css: ["assets/c.css"] },
  };
  assert.deepEqual(routeSheets(manifest, "src/screen.ts", new Set(["/assets/entry.css"])), [
    "/assets/c.css",
    "/assets/a.css",
    "/assets/b.css",
    "/assets/screen.css",
  ]);
  // A page's first paint is styled from these alone, never from a sheet in
  // the same folder that belongs to a page with no app.
  assert.deepEqual(appSheets(manifest).sort(), ["assets/a.css", "assets/b.css", "assets/c.css", "assets/entry.css", "assets/screen.css"]);
  assert.throws(() => routeSheets(manifest, "src/missing.ts", new Set()), /No chunk/);
});

test("a page's digest follows its words, not its file names", () => {
  const page = (script: string, words: string) =>
    `<html><head><title>T</title><meta name="description" content="D"><script src="/assets/${script}.js"></script></head><body><div id="root"></div><main><h1>${words}</h1></main><noscript>no</noscript></body></html>`;
  assert.equal(digest(page("index-a", "Fractions")), digest(page("index-b", "Fractions")));
  assert.notEqual(digest(page("index-a", "Fractions")), digest(page("index-a", "Decimals")));
  assert.equal(bodyText(page("x", "Fractions")), "Fractions");
});

test("a page keeps its date while it says the same, and is dated now when it changes or is new", () => {
  const seedLedger = {
    pages: {
      "/same": { digest: "a", lastmod: "2026-12-01T00:00:00Z" },
      "/changed": { digest: "b", lastmod: "2026-12-01T00:00:00Z" },
      // A date ahead of the build is no date.
      "/future": { digest: "c", lastmod: "2027-01-01T00:00:00Z" },
    },
  };
  const builtAt = "2026-12-15T09:00:00Z";
  const { pages } = datePages({
    digests: { "/same": "a", "/changed": "B", "/future": "c", "/new": "d" },
    seedLedger,
    builtAt,
  });
  assert.equal(pages["/same"]!.lastmod, "2026-12-01T00:00:00Z");
  assert.equal(pages["/changed"]!.lastmod, builtAt);
  assert.equal(pages["/future"]!.lastmod, builtAt);
  assert.equal(pages["/new"]!.lastmod, builtAt);
  // No seed (a first release, a local build): every page is new.
  assert.ok(Object.values(datePages({ digests: { "/a": "x" }, seedLedger: null, builtAt }).pages).every((page) => page.lastmod === builtAt));
});

test("the sitemap gets each page's lastmod, replacing an earlier one", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://amp.corpora.inc/</loc></url>
  <url><loc>https://amp.corpora.inc/schools</loc><lastmod>2020-01-01</lastmod></url>
</urlset>
`;
  assert.deepEqual(sitemapPaths(xml), ["/", "/schools"]);
  const ledger = {
    pages: {
      "/": { digest: "a", lastmod: "2026-12-01T00:00:00Z" },
      "/schools": { digest: "b", lastmod: "2026-12-15T00:00:00Z" },
    },
  };
  const dated = withLastmod(xml, ledger);
  assert.match(dated, /<url><loc>https:\/\/amp\.corpora\.inc\/<\/loc><lastmod>2026-12-01T00:00:00Z<\/lastmod><\/url>/);
  assert.match(dated, /<url><loc>https:\/\/amp\.corpora\.inc\/schools<\/loc><lastmod>2026-12-15T00:00:00Z<\/lastmod><\/url>/);
  assert.throws(() => withLastmod(xml, { pages: {} }), /no date/);
  assert.throws(() => sitemapPaths("<loc>https://example.com/</loc>"), /Not AMP's/);
});

test("documents are found where nginx serves them", () => {
  assert.equal(documentFile("/"), "home.html");
  assert.equal(documentFile("/schools"), "schools/index.html");
  assert.equal(documentFile("/pathways/fraction-addition"), "pathways/fraction-addition/index.html");
});

test("structured data says only what the pages say", () => {
  const home = JSON.stringify(homeJsonLd());
  for (const type of ["Organization", "WebSite", "WebApplication"]) assert.match(home, new RegExp(`"@type":"${type}"`));
  // No ratings, reviews or prices: the documents are built without the live API.
  assert.doesNotMatch(home, /aggregateRating|review|"offers"|price/i);
  const trail = breadcrumbList("/schools/trust");
  assert.deepEqual(
    trail.itemListElement.map((item) => [item.position, item.item]),
    [
      [1, "https://amp.corpora.inc/"],
      [2, "https://amp.corpora.inc/schools"],
      [3, "https://amp.corpora.inc/schools/trust"],
    ],
  );
  assert.throws(() => breadcrumbList("/nowhere"), /No breadcrumb/);
});

test("a document with no math on its first screen leaves out the shell's math fonts", () => {
  const source = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  // The shell, as Vite writes it, still preloads them for problem screens.
  assert.equal(source.match(/KaTeX_[\w-]+\.woff2/g)?.length, SHELL_MATH_FONTS);
  const html = withoutMathFontPreloads(
    source.replace(/\/node_modules\/katex\/dist\/fonts\//g, "/assets/"),
    "test",
  );
  assert.doesNotMatch(html, /KaTeX_/);
  assert.match(html, /<meta\s+name="theme-color"/);
  // A shell that changed its preloads stops the build, never a silent miss.
  assert.throws(() => withoutMathFontPreloads(html, "test"), /expected 3 math font preloads, found 0/);
});
