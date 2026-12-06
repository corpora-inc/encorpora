/*
 * The open library's film transcripts: each film's narration as text, read
 * from the published `data.json` it plays from (its word timing), one
 * paragraph per shot (film/captions.ts `transcriptParagraphs`). Writes
 * src/library/transcripts.json, which the library build reads; a film whose
 * published version has no transcript there is built without one.
 *
 *   npx tsx scripts/library-transcripts.ts          # fetch what is missing or stale
 *   npx tsx scripts/library-transcripts.ts --all    # fetch every film again
 *
 * Read-only on the CDN: it only GETs the immutable, versioned files.
 */
import { readFile, writeFile } from "node:fs/promises";
import { transcriptParagraphs } from "../film/captions";
import type { Timing } from "../film/schema";
import { lessonFilms } from "../src/content/lesson-films";

type Entry = { version: string; transcript: string };
const file = new URL("../src/library/transcripts.json", import.meta.url);
const all = process.argv.includes("--all");

const kept: Record<string, Entry> = JSON.parse(
  await readFile(file, "utf8").catch((error: unknown) => {
    console.warn("library-transcripts: starting a new file", error);
    return "{}";
  }),
);

const films = new Map<string, { version: string; dataUrl: string }>();
for (const film of Object.values(lessonFilms))
  films.set(film.id, { version: film.version, dataUrl: film.dataUrl });

const wanted = [...films].filter(
  ([id, film]) => all || kept[id]?.version !== film.version,
);
const next: Record<string, Entry> = {};
for (const [id, film] of films)
  if (kept[id]?.version === film.version && !all) next[id] = kept[id]!;

let failed = 0;
const queue = [...wanted];
async function worker() {
  for (let item = queue.shift(); item; item = queue.shift()) {
    const [id, film] = item;
    try {
      const response = await fetch(film.dataUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as { timing?: Timing };
      if (!data.timing?.shots?.length) throw new Error("no word timing");
      const paragraphs = transcriptParagraphs(data.timing);
      if (!paragraphs.length) throw new Error("no words");
      next[id] = { version: film.version, transcript: paragraphs.join("\n\n") };
    } catch (error) {
      failed++;
      console.error(`library-transcripts: ${id}: ${String(error)}`);
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

const sorted = Object.fromEntries(
  Object.entries(next).sort(([a], [b]) => a.localeCompare(b)),
);
await writeFile(file, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(
  `library-transcripts: ${Object.keys(sorted).length} of ${films.size} films, ${wanted.length - failed} fetched, ${failed} failed.`,
);
if (failed) process.exit(1);
