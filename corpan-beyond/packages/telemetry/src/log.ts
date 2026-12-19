/**
 * Append-only telemetry log. The host owns persistence (embedded SQLite on
 * device, a database on the web); this log owns the invariants: records are
 * validated on append, frozen forever, never updated or deleted, and they
 * round-trip losslessly through JSONL so any host can store them.
 */
import {
  CARD_STATES,
  isLanguageCode,
  MODALITIES,
  type DecisionTrace,
  type TelemetryEvent,
} from "@corpan-beyond/schema";

/** A decision trace as a log record, tagged like the event types. */
export type TraceRecord = { type: "trace" } & DecisionTrace;

export type LogRecord = TelemetryEvent | TraceRecord;

/** What the log holds: the record plus its 1-based append position. */
export type StoredRecord = Readonly<LogRecord & { seq: number }>;
export type StoredReview = Extract<StoredRecord, { type: "review" }>;
export type StoredInterference = Extract<StoredRecord, { type: "interference" }>;
export type StoredTrace = Extract<StoredRecord, { type: "trace" }>;

export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkNonEmptyString(
  record: Record<string, unknown>,
  field: string,
  problems: string[],
): void {
  const value = record[field];
  if (typeof value !== "string" || value.trim() === "") {
    problems.push(`${field} must be a non-empty string`);
  }
}

function checkTimestamp(record: Record<string, unknown>, problems: string[]): void {
  const value = record["timestampMs"];
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    problems.push("timestampMs must be a positive finite number");
  }
}

function checkEventCommon(record: Record<string, unknown>, problems: string[]): void {
  checkNonEmptyString(record, "learnerId", problems);
  checkNonEmptyString(record, "cardId", problems);
  checkTimestamp(record, problems);
  if (!isLanguageCode(record["target"])) {
    problems.push("target must be a valid language code");
  }
  if (record["traceId"] !== undefined) {
    checkNonEmptyString(record, "traceId", problems);
  }
}

function checkReview(record: Record<string, unknown>, problems: string[]): void {
  checkEventCommon(record, problems);
  const rating = record["rating"];
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 4) {
    problems.push("rating must be an integer 1-4");
  }
  if (!(CARD_STATES as readonly string[]).includes(record["state"] as string)) {
    problems.push(`state must be one of ${CARD_STATES.join(", ")}`);
  }
  const durationMs = record["durationMs"];
  if (durationMs !== undefined) {
    if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0) {
      problems.push("durationMs must be a non-negative finite number");
    }
  }
  const modality = record["modality"];
  if (modality !== undefined && !(MODALITIES as readonly string[]).includes(modality as string)) {
    problems.push(`modality must be one of ${MODALITIES.join(", ")}`);
  }
  const position = record["sessionPosition"];
  if (position !== undefined) {
    if (typeof position !== "number" || !Number.isInteger(position) || position < 1) {
      problems.push("sessionPosition must be a positive integer");
    }
  }
}

function checkInterference(record: Record<string, unknown>, problems: string[]): void {
  checkEventCommon(record, problems);
  if (!isLanguageCode(record["donor"])) {
    problems.push("donor must be a valid language code");
  }
  checkNonEmptyString(record, "basis", problems);
}

function checkTrace(record: Record<string, unknown>, problems: string[]): void {
  checkNonEmptyString(record, "traceId", problems);
  checkTimestamp(record, problems);
  checkNonEmptyString(record, "policyVersion", problems);
  checkNonEmptyString(record, "selectionMode", problems);
  const packVersions = record["packVersions"];
  if (!isPlainObject(packVersions)) {
    problems.push("packVersions must be an object of pack id to version");
  } else {
    for (const [pack, version] of Object.entries(packVersions)) {
      if (typeof version !== "string" || version.trim() === "") {
        problems.push(`packVersions["${pack}"] must be a non-empty version string`);
      }
    }
  }
  if (record["experimentFlag"] !== undefined) {
    checkNonEmptyString(record, "experimentFlag", problems);
  }
}

/** Problems with a candidate record; empty means appendable. */
export function recordProblems(record: unknown): string[] {
  if (!isPlainObject(record)) {
    return ["record must be an object"];
  }
  const problems: string[] = [];
  switch (record["type"]) {
    case "review":
      checkReview(record, problems);
      break;
    case "interference":
      checkInterference(record, problems);
      break;
    case "trace":
      checkTrace(record, problems);
      break;
    default:
      problems.push('type must be "review", "interference", or "trace"');
  }
  return problems;
}

export class EventLog {
  #records: StoredRecord[] = [];

  get length(): number {
    return this.#records.length;
  }

  /** Validates, deep-copies, freezes, and assigns the next 1-based seq. */
  append(record: LogRecord): StoredRecord {
    const problems = recordProblems(record);
    if (problems.length > 0) {
      throw new Error(`telemetry append rejected: ${problems.join("; ")}`);
    }
    const stored = deepFreeze({
      ...structuredClone(record),
      seq: this.#records.length + 1,
    }) as StoredRecord;
    this.#records.push(stored);
    return stored;
  }

  /** Snapshot in append order: the array is a fresh copy, the records frozen. */
  records(): StoredRecord[] {
    return this.#records.slice();
  }

  reviews(): StoredReview[] {
    return this.#records.filter((r): r is StoredReview => r.type === "review");
  }

  interference(): StoredInterference[] {
    return this.#records.filter((r): r is StoredInterference => r.type === "interference");
  }

  traces(): StoredTrace[] {
    return this.#records.filter((r): r is StoredTrace => r.type === "trace");
  }

  /** One record per line; seq is omitted because it is the line's position. */
  toJsonl(): string {
    return this.#records
      .map(({ seq: _seq, ...rest }) => JSON.stringify(rest))
      .join("\n");
  }

  /** Rebuilds a log, re-validating every line; throws naming the bad line. */
  static fromJsonl(text: string): EventLog {
    const log = new EventLog();
    const lines = text.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (line.trim() === "") {
        continue;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        throw new Error(`telemetry JSONL line ${index + 1}: not valid JSON`);
      }
      try {
        log.append(parsed as LogRecord);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`telemetry JSONL line ${index + 1}: ${message}`);
      }
    }
    return log;
  }
}
