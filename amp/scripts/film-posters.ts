/*
 * Lesson film posters, by hand (film/posters.ts): a poster for every film in
 * the manifest that has none at its version. `npm run film:publish` does this
 * for the films it publishes.
 *
 *   npx tsx scripts/film-posters.ts --out <dir>   # draw to a folder; nothing is published or recorded
 *   npx tsx scripts/film-posters.ts --out <dir> --all
 *   npx tsx scripts/film-posters.ts --publish     # draw, upload, verify, record in posters.json
 */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { publishConfig } from "../film/cdn";
import {
  drawPosters,
  filmsWithoutPoster,
  publishPosters,
  readPosters,
} from "../film/posters";
import { transcriptFilms } from "../film/transcripts";
import { lessonFilms } from "../src/content/lesson-films";

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    all: { type: "boolean", default: false },
    publish: { type: "boolean", default: false },
  },
});
const films = transcriptFilms(lessonFilms);
let failed: { id: string; error: string }[];
if (values.publish) {
  const temp = await mkdtemp(join(tmpdir(), "amp-film-posters-"));
  try {
    const result = await publishPosters(films, await publishConfig(), temp);
    failed = result.failed;
    console.log(`film-posters: ${result.drawn} published, ${failed.length} failed.`);
  } finally {
    execFileSync("trash", [temp], { stdio: "ignore" });
  }
} else if (values.out) {
  const out = values.out;
  let drawn = 0;
  failed = await drawPosters(
    values.all ? films : filmsWithoutPoster(films, await readPosters()),
    async (film, name, bytes) => {
      const folder = join(out, film.id, "posters");
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, `${name}.webp`), bytes);
      drawn++;
    },
  );
  console.log(`film-posters: ${drawn} drawn, ${failed.length} failed.`);
} else throw new Error("Usage: film-posters.ts --out <dir> [--all] | --publish");
for (const { id, error } of failed) console.error(`film-posters: ${id}: ${error}`);
if (failed.length) process.exitCode = 1;
