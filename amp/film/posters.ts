/*
 * A film's poster: one small picture of it, for the cards that offer it
 * (src/web/features/films/FilmCards.tsx). A film is drawn live from its data
 * and has no video file, so its picture is drawn once, here: the frame the
 * player opens on (player.ts `posterTime`), at the nearest moment nothing in
 * it is moving (settled-time.ts).
 *
 * `src/content/films/posters.json` names each film's poster:
 * `<the film version it was drawn from, 8 digits>-<its own bytes, 12 digits>`.
 * The file's address is made from that (src/content/film-posters.ts), so a
 * poster is immutable on the CDN and a redrawn one has a new address.
 */
import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium as rawChromium, type Browser } from "playwright";
import { createServer } from "vite";
import { secureChromium } from "../browser-security.mjs";
import { filmPosterAddress, filmPosterName } from "../src/content/film-posters";
import { uploadToCdn, verifyOnCdn, type PublishConfig } from "./cdn";
import { fetchFilmData, type TranscriptFilm } from "./transcripts";
import { sha256 } from "./publication";

export const POSTER_WIDTH = 640;
const STAGE = { width: 1920, height: 1080 };
const QUALITY = 82;

export type Posters = Record<string, string>;
export const postersPath = fileURLToPath(
  new URL("../src/content/films/posters.json", import.meta.url),
);
export const readPosters = async (path = postersPath): Promise<Posters> =>
  JSON.parse(await readFile(path, "utf8"));
export async function writePosters(posters: Posters, path = postersPath) {
  const sorted = Object.fromEntries(
    Object.entries(posters).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  await writeFile(`${path}.tmp`, `${JSON.stringify(sorted, null, 1)}\n`);
  await rename(`${path}.tmp`, path);
}

/** The films with no poster of the version they play now. */
export const filmsWithoutPoster = (
  films: readonly TranscriptFilm[],
  posters: Posters,
) =>
  films.filter(
    (film) => !posters[film.id]?.startsWith(`${film.version.slice(0, 8)}-`),
  );

/** Draws each film's poster and hands over its WebP bytes and its name. */
export async function drawPosters(
  films: readonly TranscriptFilm[],
  done: (film: TranscriptFilm, name: string, bytes: Buffer) => Promise<void>,
  { workers = 2 }: { workers?: number } = {},
): Promise<{ id: string; error: string }[]> {
  const failed: { id: string; error: string }[] = [];
  if (!films.length) return failed;
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    cacheDir: "artifacts/vite-film-posters",
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
    plugins: [
      {
        name: "film-poster",
        configureServer(vite) {
          vite.middlewares.use(async (request, response, next) => {
            if (!request.url?.startsWith("/__poster")) return next();
            response.setHeader("Content-Type", "text/html");
            response.end(
              await vite.transformIndexHtml(
                request.url,
                '<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}</style></head><body><div id="film"></div><script type="module" src="/film/poster-page.tsx"></script></body></html>',
              ),
            );
          });
        },
      },
    ],
  });
  let browser: Browser | undefined;
  try {
    await server.listen();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string")
      throw new Error("No server address");
    const origin = `http://127.0.0.1:${address.port}`;
    browser = await secureChromium(rawChromium).launch();
    const queue = [...films];
    const worker = async () => {
      const page = await browser!.newPage({
        viewport: STAGE,
        deviceScaleFactor: 1,
        colorScheme: "light",
      });
      await page.goto(`${origin}/__poster`);
      await page.waitForFunction(() => !!window.__poster, undefined, {
        timeout: 120_000,
      });
      const cdp = await page.context().newCDPSession(page);
      for (let film = queue.shift(); film; film = queue.shift())
        try {
          const lesson = await fetchFilmData(film);
          await page.evaluate((data) => window.__poster.draw(data as never), lesson);
          const { data } = await cdp.send("Page.captureScreenshot", {
            format: "webp",
            quality: QUALITY,
            clip: { x: 0, y: 0, ...STAGE, scale: POSTER_WIDTH / STAGE.width },
          });
          const bytes = Buffer.from(data, "base64");
          await done(film, filmPosterName(film.version, sha256(bytes)), bytes);
        } catch (error) {
          failed.push({ id: film.id, error: String(error) });
        }
      await page.close();
    };
    await Promise.all(
      Array.from({ length: Math.min(workers, films.length) }, worker),
    );
  } finally {
    await browser?.close();
    await server.close();
  }
  return failed;
}

/**
 * Draws, uploads and verifies a poster for every film without one at its
 * version, then writes `posters.json`: a poster is named there only once the
 * CDN serves it. A film no longer published loses its entry.
 */
export async function publishPosters(
  films: readonly TranscriptFilm[],
  config: PublishConfig,
  temp: string,
) {
  const kept = await readPosters();
  const posters: Posters = Object.fromEntries(
    films.flatMap(({ id }) => (kept[id] ? [[id, kept[id]]] : [])),
  );
  let drawn = 0;
  const failed = await drawPosters(
    filmsWithoutPoster(films, posters),
    async (film, name, bytes) => {
      const url = filmPosterAddress(film.id, name);
      await uploadToCdn(config, temp, url, bytes, "image/webp");
      await verifyOnCdn(url, bytes);
      posters[film.id] = name;
      drawn++;
    },
  );
  await writePosters(posters);
  return { drawn, failed };
}
