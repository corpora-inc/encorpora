import { describe, expect, it } from "vitest";
import type { InterferenceEvent, ReviewEvent } from "@corpan-beyond/schema";
import {
  ConsentError,
  EventLog,
  prepareSyncBatch,
  recordProblems,
  srsBenchmarkCsv,
  SRS_BENCHMARK_HEADER,
  type LogRecord,
  type SyncConsent,
  type TraceRecord,
} from "../src/index.js";

const DAY = 24 * 60 * 60 * 1000;

function review(overrides: Partial<ReviewEvent> = {}): ReviewEvent {
  return {
    type: "review",
    learnerId: "learner-1",
    cardId: "card-a",
    timestampMs: 1_000,
    rating: 3,
    state: "review",
    target: "en",
    ...overrides,
  };
}

function interference(overrides: Partial<InterferenceEvent> = {}): InterferenceEvent {
  return {
    type: "interference",
    learnerId: "learner-1",
    cardId: "card-a",
    timestampMs: 2_000,
    target: "en",
    donor: "es",
    basis: "false-friend-set:es-en-012",
    ...overrides,
  };
}

function trace(overrides: Partial<TraceRecord> = {}): TraceRecord {
  return {
    type: "trace",
    traceId: "0.1.0:1000:7:0",
    timestampMs: 1_000,
    policyVersion: "0.1.0",
    packVersions: { "matrix-en": "0.1.0" },
    selectionMode: "review-due",
    ...overrides,
  };
}

const consent: SyncConsent = { telemetry: true, grantedAtMs: 500 };

describe("EventLog", () => {
  it("appends in order with 1-based seq", () => {
    const log = new EventLog();
    const first = log.append(review());
    const second = log.append(interference());
    const third = log.append(trace());
    expect([first.seq, second.seq, third.seq]).toEqual([1, 2, 3]);
    expect(log.length).toBe(3);
    expect(log.records().map((r) => r.type)).toEqual(["review", "interference", "trace"]);
  });

  it("rejects invalid records with named problems", () => {
    const log = new EventLog();
    expect(() => log.append(review({ rating: 9 as never }))).toThrow(/rating/);
    expect(() => log.append(review({ cardId: "" }))).toThrow(/cardId/);
    expect(() => log.append(review({ target: "EN" as never }))).toThrow(/target/);
    expect(() => log.append(interference({ basis: " " }))).toThrow(/basis/);
    expect(() => log.append(trace({ policyVersion: "" }))).toThrow(/policyVersion/);
    expect(() => log.append({} as LogRecord)).toThrow(/type/);
    expect(log.length).toBe(0);
  });

  it("collects multiple problems in one report", () => {
    const problems = recordProblems({ type: "review", learnerId: "", cardId: "x" });
    expect(problems.length).toBeGreaterThan(2);
  });

  it("is append-only: stored records are frozen and snapshots are copies", () => {
    const log = new EventLog();
    const input = review();
    const stored = log.append(input);
    expect(Object.isFrozen(stored)).toBe(true);

    // Mutating the caller's object after append must not reach the log.
    input.rating = 1;
    expect(log.reviews()[0]?.rating).toBe(3);

    // Mutating a snapshot array must not reach the log.
    const snapshot = log.records();
    snapshot.pop();
    expect(log.length).toBe(1);
    expect(log.records()).not.toBe(snapshot);
  });

  it("round-trips losslessly through JSONL", () => {
    const log = new EventLog();
    log.append(review({ durationMs: 1800, modality: "listen", sessionPosition: 2, traceId: "t-1" }));
    log.append(interference());
    log.append(trace({ experimentFlag: "dra-articles-absent" }));

    const restored = EventLog.fromJsonl(log.toJsonl());
    expect(restored.records()).toEqual(log.records());

    expect(EventLog.fromJsonl("").length).toBe(0);
    expect(new EventLog().toJsonl()).toBe("");
  });

  it("names the offending line when JSONL is malformed or invalid", () => {
    const good = JSON.stringify({ ...review() });
    expect(() => EventLog.fromJsonl(`${good}\nnot json`)).toThrow(/line 2.*not valid JSON/);
    const bad = JSON.stringify({ ...review(), rating: 7 });
    expect(() => EventLog.fromJsonl(`${good}\n${bad}`)).toThrow(/line 2.*rating/);
  });

  it("filters typed views by record type", () => {
    const log = new EventLog();
    log.append(review());
    log.append(interference());
    log.append(trace());
    log.append(review({ cardId: "card-b", timestampMs: 9_000 }));
    expect(log.reviews()).toHaveLength(2);
    expect(log.interference()).toHaveLength(1);
    expect(log.traces()).toHaveLength(1);
    expect(log.interference()[0]?.donor).toBe("es");
  });
});

describe("srs-benchmark export", () => {
  it("matches the reference format exactly", () => {
    const events = [
      review({ cardId: "A", timestampMs: 1_000, rating: 3 }),
      review({ cardId: "B", timestampMs: 5_000, rating: 1 }),
      review({ cardId: "A", timestampMs: 1_000 + 3 * DAY, rating: 4 }),
      review({ cardId: "B", timestampMs: 5_000 + DAY / 2, rating: 2 }),
    ];
    expect(srsBenchmarkCsv(events)).toBe(
      `${SRS_BENCHMARK_HEADER}\n` + "A,1,-1,3\nA,2,3,4\nB,1,-1,1\nB,2,0,2\n",
    );
  });

  it("escapes delimiter-bearing card ids", () => {
    const csv = srsBenchmarkCsv([review({ cardId: 'a,"b"' })]);
    expect(csv).toContain('"a,""b""",1,-1,3');
  });

  it("exports an empty history as the bare header", () => {
    expect(srsBenchmarkCsv([])).toBe(`${SRS_BENCHMARK_HEADER}\n`);
  });
});

describe("consented sync", () => {
  it("refuses to build a batch without explicit, dated consent", () => {
    expect(() => prepareSyncBatch([review()], { telemetry: false }, 10)).toThrow(ConsentError);
    expect(() => prepareSyncBatch([review()], { telemetry: true }, 10)).toThrow(ConsentError);
    expect(() =>
      prepareSyncBatch([review()], { telemetry: true, grantedAtMs: -1 }, 10),
    ).toThrow(ConsentError);
  });

  it("strips every field the allowlist does not name", () => {
    const polluted = {
      ...review(),
      heritage: "ko",
      age: 34,
      email: "someone@example.com",
    } as unknown as LogRecord;

    const batch = prepareSyncBatch([polluted], consent, 9_999);
    const synced = batch.records[0] as unknown as Record<string, unknown>;
    expect(synced["heritage"]).toBeUndefined();
    expect(synced["age"]).toBeUndefined();
    expect(synced["email"]).toBeUndefined();
    expect(synced["rating"]).toBe(3);
    expect(synced["cardId"]).toBe("card-a");

    // The local-only seq never syncs either.
    const log = new EventLog();
    log.append(review());
    const fromLog = prepareSyncBatch(log.records(), consent, 9_999);
    expect((fromLog.records[0] as unknown as Record<string, unknown>)["seq"]).toBeUndefined();
  });

  it("carries consent and export times and keeps allowlisted fields intact", () => {
    const batch = prepareSyncBatch(
      [review({ durationMs: 2_000, modality: "listen" }), trace()],
      consent,
      42_000,
    );
    expect(batch.consentGrantedAtMs).toBe(500);
    expect(batch.exportedAtMs).toBe(42_000);
    expect(batch.records).toHaveLength(2);
    expect(Object.isFrozen(batch)).toBe(true);
    expect(Object.isFrozen(batch.records[0])).toBe(true);

    const syncedTrace = batch.records[1] as unknown as Record<string, unknown>;
    expect(syncedTrace["policyVersion"]).toBe("0.1.0");
    expect(syncedTrace["packVersions"]).toEqual({ "matrix-en": "0.1.0" });
  });
});
