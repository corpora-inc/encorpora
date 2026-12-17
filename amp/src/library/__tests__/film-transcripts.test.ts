// @vitest-environment node
import { describe, expect, it } from "vitest";
import { libraryFilms } from "../catalog";
import transcripts from "../transcripts.json";

/*
 * A film's public page (/films/<name>) prints its narration only when
 * transcripts.json holds it for the film's live version. `npm run
 * film:publish` refreshes that file with the manifest (film/transcripts.ts);
 * this fails when the two are committed apart. To fix: from amp/, run
 * `npx tsx scripts/library-transcripts.ts` and commit the file.
 */
describe("the library's film transcripts", () => {
  it("has every film's narration, read from its live version", () => {
    const without = libraryFilms()
      .filter((film) => !film.transcript?.trim())
      .map((film) => film.id);
    expect(without).toEqual([]);
  });

  it("keeps no transcript for a film that is not published", () => {
    const live = new Set(libraryFilms().map((film) => film.id));
    expect(Object.keys(transcripts).filter((id) => !live.has(id))).toEqual([]);
  });
});
