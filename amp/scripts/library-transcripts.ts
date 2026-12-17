/*
 * The open library's film transcripts, by hand: writes
 * src/library/transcripts.json for the films in the manifest
 * (film/transcripts.ts). `npm run film:publish` does this with every
 * publish; run this after changing the manifest any other way, or to read
 * every film again.
 *
 *   npx tsx scripts/library-transcripts.ts          # read what is missing or stale
 *   npx tsx scripts/library-transcripts.ts --all    # read every film again
 *
 * Read-only on the CDN: it only GETs the immutable, versioned files.
 */
import { fileURLToPath } from "node:url";
import {
  fetchFilmData,
  refreshTranscriptFile,
  transcriptFilms,
} from "../film/transcripts";
import { lessonFilms } from "../src/content/lesson-films";

const films = transcriptFilms(lessonFilms);
const { entries, read, failed } = await refreshTranscriptFile(
  fileURLToPath(new URL("../src/library/transcripts.json", import.meta.url)),
  films,
  fetchFilmData,
  { all: process.argv.includes("--all") },
);
for (const { id, error } of failed)
  console.error(`library-transcripts: ${id}: ${error}`);
console.log(
  `library-transcripts: ${Object.keys(entries).length} of ${films.length} films, ${read.length} read, ${failed.length} failed.`,
);
if (failed.length) process.exit(1);
