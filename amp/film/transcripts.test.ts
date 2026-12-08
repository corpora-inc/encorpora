import { describe, expect, it } from "vitest";
import {
  refreshTranscripts,
  transcriptFilms,
  transcriptOf,
  type TranscriptFilm,
} from "./transcripts";

const word = (text: string) => ({ text, start: 0, end: 1 });
const data = (...shots: string[][]) => ({
  timing: { shots: shots.map((words) => [{ words: words.map(word) }]) },
});
const film = (id: string, version: string): TranscriptFilm => ({
  id,
  version,
  dataUrl: `https://cdn.test/${id}/${version}/data.json`,
});

describe("a film's transcript", () => {
  it("is its narration, one paragraph per shot", () => {
    expect(transcriptOf(data(["One", "half."], ["Now", "thirds."]))).toBe(
      "One half.\n\nNow thirds.",
    );
  });

  it("is refused for data with no words", () => {
    expect(() => transcriptOf({})).toThrow("no word timing");
    expect(() => transcriptOf(data([]))).toThrow("no words");
  });
});

describe("the films of a manifest", () => {
  it("are each listed once, however many problem types play them", () => {
    const one = film("halves--sa", "v1");
    expect(
      transcriptFilms({ halves: one, "halves-model": one, thirds: film("thirds--sa", "v1") }),
    ).toEqual([one, film("thirds--sa", "v1")]);
  });
});

describe("refreshing the transcripts", () => {
  const kept = {
    "halves--sa": { version: "v1", transcript: "kept" },
    "thirds--sa": { version: "v1", transcript: "old words" },
    "withdrawn--sa": { version: "v1", transcript: "gone" },
  };
  const films = [film("thirds--sa", "v2"), film("new--sa", "v1"), film("halves--sa", "v1")];

  it("reads only the new and the republished films, and drops a withdrawn one", async () => {
    const asked: string[] = [];
    const refresh = await refreshTranscripts(kept, films, async (f) => {
      asked.push(f.dataUrl);
      return data([f.id, f.version]);
    });
    expect(asked.sort()).toEqual([
      "https://cdn.test/new--sa/v1/data.json",
      "https://cdn.test/thirds--sa/v2/data.json",
    ]);
    expect(refresh.read).toEqual(["new--sa", "thirds--sa"]);
    expect(refresh.failed).toEqual([]);
    expect(refresh.entries).toEqual({
      "halves--sa": { version: "v1", transcript: "kept" },
      "new--sa": { version: "v1", transcript: "new--sa v1" },
      "thirds--sa": { version: "v2", transcript: "thirds--sa v2" },
    });
    expect(Object.keys(refresh.entries)).toEqual(["halves--sa", "new--sa", "thirds--sa"]);
  });

  it("reads every film again when asked to", async () => {
    const refresh = await refreshTranscripts(kept, films, async (f) => data([f.id]), { all: true });
    expect(refresh.read).toEqual(["halves--sa", "new--sa", "thirds--sa"]);
    expect(refresh.entries["halves--sa"]).toEqual({ version: "v1", transcript: "halves--sa" });
  });

  it("names a film it could not read and gives it no entry, never an older version's words", async () => {
    const refresh = await refreshTranscripts(kept, films, async (f) => {
      if (f.id === "thirds--sa") throw new Error("HTTP 503");
      return data([f.id]);
    });
    expect(refresh.failed).toEqual([{ id: "thirds--sa", error: "Error: HTTP 503" }]);
    expect(refresh.entries["thirds--sa"]).toBeUndefined();
    expect(refresh.read).toEqual(["new--sa"]);
  });
});
