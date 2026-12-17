/*
 * The open library's film transcripts (src/library/transcripts.json): each
 * film's narration as text, one paragraph per shot, read from the published
 * `data.json` the film plays from. A film's public page prints a transcript
 * only for the version it was read from (src/library/films.ts), so the file
 * has to follow the manifest: the publisher (film/publish.ts) refreshes it
 * with every publish, and scripts/library-transcripts.ts does the same by
 * hand. A test (src/library/__tests__/film-transcripts.test.ts) fails when a
 * film in the manifest has no transcript at its version.
 */
import { readFile, rename, writeFile } from "node:fs/promises";
import { transcriptParagraphs } from "./captions";
import type { Timing } from "./schema";

export type TranscriptEntry = { version: string; transcript: string };
export type TranscriptFilm = { id: string; version: string; dataUrl: string };
/** A film's published data, as its `dataUrl` serves it. */
export type ReadFilmData = (film: TranscriptFilm) => Promise<unknown>;

export type TranscriptRefresh = {
  /** The file's next contents: one entry per film that has one, by id. */
  entries: Record<string, TranscriptEntry>;
  /** The films read this time. */
  read: string[];
  /** The films that could not be read, each with why. They have no entry. */
  failed: { id: string; error: string }[];
};

/** A film's transcript, from its published data. */
export function transcriptOf(data: unknown): string {
  const timing = (data as { timing?: Timing } | null)?.timing;
  if (!timing?.shots?.length) throw new Error("no word timing");
  const paragraphs = transcriptParagraphs(timing);
  if (!paragraphs.length) throw new Error("no words");
  return paragraphs.join("\n\n");
}

/** Every film once, from the manifest's problem-type links. */
export function transcriptFilms(
  manifest: Record<string, TranscriptFilm>,
): TranscriptFilm[] {
  const films = new Map<string, TranscriptFilm>();
  for (const { id, version, dataUrl } of Object.values(manifest))
    films.set(id, { id, version, dataUrl });
  return [...films.values()];
}

/** The film's data from the CDN: a GET of an immutable, versioned file. */
export const fetchFilmData: ReadFilmData = async (film) => {
  const response = await fetch(film.dataUrl, {
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

/**
 * The transcripts these films should have. An entry already at its film's
 * version is kept as it is (unless `all`); every other film is read. A film
 * that is no longer published loses its entry.
 */
export async function refreshTranscripts(
  kept: Record<string, TranscriptEntry>,
  films: readonly TranscriptFilm[],
  read: ReadFilmData,
  { all = false, workers = 6 }: { all?: boolean; workers?: number } = {},
): Promise<TranscriptRefresh> {
  const found: Record<string, TranscriptEntry> = {};
  const done: string[] = [];
  const failed: TranscriptRefresh["failed"] = [];
  const queue: TranscriptFilm[] = [];
  for (const film of films) {
    const entry = kept[film.id];
    if (!all && entry?.version === film.version) found[film.id] = entry;
    else queue.push(film);
  }
  async function worker() {
    for (let film = queue.shift(); film; film = queue.shift()) {
      try {
        found[film.id] = {
          version: film.version,
          transcript: transcriptOf(await read(film)),
        };
        done.push(film.id);
      } catch (error) {
        failed.push({ id: film.id, error: String(error) });
      }
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return {
    entries: Object.fromEntries(
      Object.entries(found).sort(([a], [b]) => byId(a, b)),
    ),
    read: done.sort(byId),
    failed: failed.sort((a, b) => byId(a.id, b.id)),
  };
}

/** Refreshes the transcripts file at `path` for these films. */
export async function refreshTranscriptFile(
  path: string,
  films: readonly TranscriptFilm[],
  read: ReadFilmData = fetchFilmData,
  options: { all?: boolean } = {},
): Promise<TranscriptRefresh> {
  const kept: Record<string, TranscriptEntry> = JSON.parse(
    await readFile(path, "utf8").catch((error: unknown) => {
      console.warn("film transcripts: starting a new file", error);
      return "{}";
    }),
  );
  const refresh = await refreshTranscripts(kept, films, read, options);
  await writeFile(
    `${path}.tmp`,
    `${JSON.stringify(refresh.entries, null, 2)}\n`,
  );
  await rename(`${path}.tmp`, path);
  return refresh;
}
