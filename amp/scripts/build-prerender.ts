/**
 * The public pages' words, rendered from their screens at build time
 * (src/web/prerender.tsx, docs/seo.md). Runs after `vite build`, before the
 * documents that carry the words (build-home-document, build-public-documents):
 *
 * 1. `vite build --ssr` bundles the prerender entry on its own, into
 *    artifacts/prerender/, with the browser build's CSS module names and
 *    hashed asset names;
 * 2. each page renders as a signed-out visitor's first paint, in a window at
 *    its own address, with the data its route loads computed by the same
 *    functions the API answers with;
 * 3. the markup goes to artifacts/prerendered-pages.json, by path.
 *
 * Every asset the markup names must be in the browser build, or the build
 * fails: a crawler would follow a picture that isn't there.
 */
import "./lib/production-env";
import { readdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";
import { curriculumSummary, scopeAndSequence } from "../src/schools/scope-and-sequence";
import { publicOrigin } from "../src/web/app/route-head";
import { prerenderWindow } from "./lib/prerender-window";

const amp = new URL("../", import.meta.url);
const outDir = new URL("artifacts/prerender/", amp);
const entry = fileURLToPath(new URL("src/web/prerender.tsx", amp));

await rm(outDir, { recursive: true, force: true });
await build({
  root: fileURLToPath(amp),
  logLevel: "error",
  build: {
    ssr: entry,
    outDir: fileURLToPath(outDir),
    emptyOutDir: true,
    copyPublicDir: false,
    manifest: false,
    rollupOptions: { input: entry },
  },
});

// The bundle reads `window` as it loads (the consent fragment, analytics):
// the window exists first, at a page's address.
const window = prerenderWindow(`${publicOrigin}/`);
const bundle = (await import(
  pathToFileURL(fileURLToPath(new URL("prerender.js", outDir))).href
)) as typeof import("../src/web/prerender");
const data = { curriculum: curriculumSummary(), scope: scopeAndSequence() };

// AMP_DIST_DIR: a build elsewhere (scripts/verify-hostile-entry-ui.ts).
const dist = process.env.AMP_DIST_DIR
  ? pathToFileURL(`${resolve(process.env.AMP_DIST_DIR)}/`)
  : new URL("dist/", amp);
const built = new Set(await readdir(new URL("assets/", dist)));
const pages: Record<string, string> = {};
for (const path of bundle.prerenderedPaths) {
  window.go(`${publicOrigin}${path}`);
  const html = await bundle.prerender(path, data);
  if (/<script\b/i.test(html))
    throw new Error(`build-prerender: ${path} rendered a script`);
  const h1 = html.match(/<h1\b/g)?.length ?? 0;
  if (h1 !== 1) throw new Error(`build-prerender: ${path} has ${h1} h1s`);
  // This site's own files: a source's address elsewhere may have an
  // /assets/ of its own.
  for (const [, file] of html.matchAll(/(?:^|["'(\s,])\/assets\/([^"'\s),]+)/g))
    if (!built.has(file!))
      throw new Error(`build-prerender: ${path} names /assets/${file}, which the build lacks`);
  pages[path] = html;
}
await writeFile(
  new URL("artifacts/prerendered-pages.json", amp),
  JSON.stringify(pages),
);
console.log(`Prerendered ${Object.keys(pages).length} public pages.`);
// Modules the screens import keep timers; the work is done.
process.exit(0);
