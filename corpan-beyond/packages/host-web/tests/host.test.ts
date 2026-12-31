import { describe, expect, it } from "vitest";
import { EventLog } from "@corpan-beyond/telemetry";
import { CELLS, CONTRASTS, CAPSULES } from "../src/app/data.js";
import { audioUrl, manifestUrl } from "../src/app/banks.js";
import { dueCards, makeModel, introduceCard, reviewCard } from "../src/app/cards.js";
import {
  loadSnapshot,
  saveSnapshot,
  clearSnapshot,
  STORAGE_KEY,
  type KeyValueStore,
} from "../src/app/persist.js";

describe("data", () => {
  it("imports and validates the repo's shipped data", () => {
    expect(CELLS.length).toBe(12);
    expect(CONTRASTS.map((c) => c.id).sort()).toEqual([
      "en-r-l",
      "en-tense-lax-i",
      "en-th-s",
      "en-v-w",
    ]);
    expect(CAPSULES[0]?.id).toBe("en-articles");
  });
});

describe("banks", () => {
  it("builds object-storage URLs from an opaque objectKey", () => {
    expect(manifestUrl("https://cdn.example", "en-r-l", "0.2.0")).toBe(
      "https://cdn.example/corpan-beyond/audio-banks/en/en-r-l/0.2.0/manifest.json",
    );
    expect(audioUrl("", "corpan-beyond/audio-banks/en/x.wav")).toBe(
      "/corpan-beyond/audio-banks/en/x.wav",
    );
  });
});

describe("cards", () => {
  it("introduces, reviews and orders due cards deterministically", () => {
    const model = makeModel();
    const now = 1_767_000_000_000;
    let store = introduceCard(model, {}, "b", now);
    store = introduceCard(model, store, "a", now);
    expect(dueCards(store, now)).toEqual(["a", "b"]);
    const reviewed = reviewCard(model, store, "a", 4, now);
    expect(reviewed.intervalDays).toBeGreaterThan(0);
    expect(reviewed.stateBefore.view.state).toBe("new");
    expect(dueCards(reviewed.store, now)).toEqual(["b"]);
  });
});

describe("persist", () => {
  const memoryKv = (): KeyValueStore & { map: Map<string, string> } => {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => void map.set(k, v),
      removeItem: (k) => void map.delete(k),
    };
  };

  it("round-trips a snapshot through the validating log parser", () => {
    const kv = memoryKv();
    const log = new EventLog();
    log.append({
      type: "review",
      learnerId: "demo-learner",
      cardId: "x",
      timestampMs: 5,
      rating: 3,
      state: "new",
      target: "en",
    });
    saveSnapshot(kv, {
      store: {},
      logJsonl: log.toJsonl(),
      consent: { telemetry: false },
    });
    const loaded = loadSnapshot(kv);
    expect(loaded).toBeDefined();
    expect(EventLog.fromJsonl(loaded?.logJsonl ?? "").length).toBe(1);
    clearSnapshot(kv);
    expect(loadSnapshot(kv)).toBeUndefined();
  });

  it("refuses a corrupt snapshot instead of propagating it", () => {
    const kv = memoryKv();
    kv.map.set(STORAGE_KEY, "{not json");
    expect(loadSnapshot(kv)).toBeUndefined();
    kv.map.set(
      STORAGE_KEY,
      JSON.stringify({ store: {}, logJsonl: '{"type":"bogus"}', consent: { telemetry: false } }),
    );
    expect(loadSnapshot(kv)).toBeUndefined();
  });
});
