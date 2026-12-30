import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { showcaseSlides } from "../src/web/features/pitch/showcase-slides";
import { publicOrigin } from "../src/web/app/route-head";
import { withoutMathFontPreloads } from "./lib/math-font-preloads";
import { appSheets, prerenderedWords, sheetsFor, withStaticWords } from "./lib/static-words";
import { homeJsonLd } from "./lib/structured-data";

/**
 * `/` gets its own document: the app's shell, with the light home entry
 * (`src/web/home-entry.tsx`) in place of the app's. A signed-out visitor from
 * an ad gets the pitch from that entry's small bundle; the app loads after
 * the pitch is up. The browser starts the film's poster, the pitch's code,
 * the prices (a visitor's only) and the two boot answers with the document. It also carries the
 * canonical link and structured data that only `/` needs, and the pitch's
 * own markup, prerendered (scripts/build-prerender.ts), for readers that
 * never run it (docs/seo.md).
 */
// AMP_DIST_DIR: a build elsewhere (scripts/verify-hostile-entry-ui.ts).
const dist = process.env.AMP_DIST_DIR
  ? pathToFileURL(`${resolve(process.env.AMP_DIST_DIR)}/`)
  : new URL("../dist/", import.meta.url);
const shell = await readFile(new URL("index.html", dist), "utf8");
const assets = await readdir(new URL("assets/", dist));
type Chunk = { file: string; imports?: string[]; css?: string[] };
// Vite's build manifest (vite.config.ts), read here; build-public-documents
// reads it next and removes it: the documents name every file a page loads,
// and nothing else is served.
const manifestUrl = new URL(".vite/manifest.json", dist);
const manifest = JSON.parse(
  await readFile(manifestUrl, "utf8").catch(() => {
    throw new Error("build-home-document: run `vite build` first");
  }),
) as Record<string, Chunk>;
const homeKey = "src/web/home-entry.tsx";
if (!manifest[homeKey]) throw new Error("build-home-document: no home entry");
/** The home entry and every chunk it imports statically, in load order. */
const closure: Chunk[] = [];
const visit = (key: string) => {
  const chunk = manifest[key]!;
  if (closure.includes(chunk)) return;
  closure.push(chunk);
  for (const next of chunk.imports ?? []) visit(next);
};
visit(homeKey);
const asset = (pattern: RegExp) => {
  const name = assets.find((file) => pattern.test(file));
  if (!name) throw new Error(`build-home-document: no asset ${pattern}`);
  return `/assets/${name}`;
};
const first = showcaseSlides[0]!;
if (first.kind !== "app")
  throw new Error("build-home-document: the first slide is a practice screen");
const narrow = "(max-width: 480px)";
const wide = "(min-width: 481px)";
const dark = "(prefers-color-scheme: dark)";
const light = "(prefers-color-scheme: light)";
const firstSlide = [
  [`${first.id}-narrow-light`, `${narrow} and ${light}`],
  [`${first.id}-narrow-dark`, `${narrow} and ${dark}`],
  [`${first.id}-wide-light`, `${wide} and ${light}`],
  [`${first.id}-wide-dark`, `${wide} and ${dark}`],
] as const;
const tags = [
  `<link rel="canonical" href="${publicOrigin}/" />`,
  // The showcase's first slide, in the shape and theme its <picture> picks
  // (features/pitch/Showcase.tsx): one of the four, never all.
  ...firstSlide.map(
    ([file, media]) =>
      `<link rel="preload" as="image" type="image/webp" href="${asset(new RegExp(`^${file}-[\\w-]+\\.webp$`))}" media="${media}" fetchpriority="high" />`,
  ),
  // Only the pitch shows prices: public/entry-guard.js makes this a preload
  // for a visitor, and leaves it for a browser that knows an account, whose
  // `/` is the app.
  `<link data-pitch-preload as="fetch" crossorigin="anonymous" href="/api/v1/billing/prices" />`,
  // The two answers `/` waits on to choose the pitch or the app, asked with
  // the document instead of after the main bundle runs. Each matches its
  // fetch exactly (src/web/auth.ts): the configuration with same-origin
  // credentials, the session with the account client's "include".
  `<link rel="preload" as="fetch" crossorigin="anonymous" href="/api/v1/auth-config" />`,
  `<link rel="preload" as="fetch" crossorigin="use-credentials" href="/api/auth/get-session" />`,
];
if (!shell.includes("</head>"))
  throw new Error("build-home-document: the shell has no </head>");
// The app's own script and the chunks it preloads are what the pitch doesn't
// wait for: the home entry imports the app once the pitch is up.
const appScript =
  /<script type="module" crossorigin src="(\/assets\/index-[^"]+\.js)"><\/script>/;
const appEntry = appScript.exec(shell)?.[1];
if (!appEntry)
  throw new Error("build-home-document: the shell has no app script");
const [home$, ...homeImports] = closure;
const stylesheets = new Set(
  [...shell.matchAll(/<link rel="stylesheet"[^>]*href="\/([^"]+)"/g)].map(
    (match) => match[1],
  ),
);
// The pitch's own styles, after the app's as when the pitch was the app's
// lazy screen; a sheet the app's document already links is linked once.
const pitchStyles = [
  ...new Set(closure.flatMap((chunk) => chunk.css ?? [])),
].filter((css) => !stylesheets.has(css));
// The pitch shows no math: its math-font preloads (index.html, for problem
// screens) would take a phone's first seconds of bandwidth from the pitch.
// The app (app/boot.tsx) preloads them once `/` resolves to it instead.
const home = withoutMathFontPreloads(shell, "build-home-document")
  .replace(/<link rel="modulepreload"[^>]*>\s*/g, "")
  .replace(
    appScript,
    // The release this document runs is named by the app's entry, as every
    // other document's script names it (src/web/lib/app-recovery.ts).
    `<meta name="amp-app-entry" content="${appEntry}" />
    <script type="module" crossorigin src="/${home$!.file}"></script>`,
  )
  .replace(
    "</head>",
    `${[
      ...homeImports.map(
        (chunk) =>
          `<link rel="modulepreload" crossorigin href="/${chunk.file}" />`,
      ),
      ...pitchStyles.map(
        (css) => `<link rel="stylesheet" crossorigin href="/${css}" />`,
      ),
      ...tags,
    ].join("\n    ")}\n  </head>`,
  );
// Every script AMP serves has a URL, so an error report can always say whose
// code failed: one with no URL ("inline") is a browser's or app's own. The
// content policy blocks inline scripts too; this keeps the document honest.
for (const [tag] of home.matchAll(/<script\b[^>]*>/gi))
  if (!/\bsrc=/.test(tag) && !/\btype="application\/ld\+json"/.test(tag))
    throw new Error(`build-home-document: inline script ${tag}`);
// The pitch's words, as its first paint shows them, after `#root`
// (lib/static-words.ts). Its stylesheets are the document's own.
const pitch = (
  JSON.parse(
    await readFile(new URL("../artifacts/prerendered-pages.json", import.meta.url), "utf8"),
  ) as Record<string, string>
)["/"];
if (!pitch) throw new Error("build-home-document: run build-prerender first");
const sheets = new Map(
  await Promise.all(
    appSheets(manifest).map(
      async (file) => [`/${file}`, await readFile(new URL(file, dist), "utf8")] as const,
    ),
  ),
);
const linked = new Set([...home.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"/g)].map((match) => match[1]!));
await writeFile(
  new URL("home.html", dist),
  withStaticWords(home, prerenderedWords(pitch, [homeJsonLd()], sheetsFor(pitch, sheets, linked))),
);
console.log("Built the home document.");
