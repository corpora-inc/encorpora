/**
 * Consented sync contract. Telemetry is local-first: nothing leaves the
 * device without explicit, dated consent, and what leaves is allowlisted
 * field by field — a record can never smuggle a property the contract does
 * not name (see corpan-beyond/AGENTS.md, telemetry and privacy).
 */
import { deepFreeze, type LogRecord } from "./log.js";

export interface SyncConsent {
  /** Explicit opt-in to sync telemetry off-device. Absence is refusal. */
  telemetry: boolean;
  /** Unix epoch ms when the learner granted consent. Required to sync. */
  grantedAtMs?: number;
}

export class ConsentError extends Error {}

const EVENT_COMMON = ["type", "learnerId", "cardId", "timestampMs", "target", "traceId"] as const;

/**
 * The only fields that may cross the device boundary, per record type.
 * Everything else — including anything a host accidentally attaches to an
 * event object — stays on device by construction.
 */
export const SYNC_FIELD_ALLOWLIST: Readonly<Record<LogRecord["type"], readonly string[]>> = {
  review: [...EVENT_COMMON, "rating", "durationMs", "state", "modality", "sessionPosition"],
  interference: [...EVENT_COMMON, "donor", "basis"],
  trace: [
    "type",
    "traceId",
    "timestampMs",
    "policyVersion",
    "packVersions",
    "selectionMode",
    "experimentFlag",
  ],
};

export interface SyncBatch {
  readonly consentGrantedAtMs: number;
  readonly exportedAtMs: number;
  readonly records: readonly LogRecord[];
}

/**
 * Builds the only object that may be handed to a transport. Throws without
 * explicit consent; strips every field the allowlist does not name.
 */
export function prepareSyncBatch(
  records: readonly LogRecord[],
  consent: SyncConsent,
  nowMs: number,
): SyncBatch {
  if (!consent.telemetry) {
    throw new ConsentError("telemetry sync without explicit consent");
  }
  const grantedAtMs = consent.grantedAtMs;
  if (grantedAtMs === undefined || !Number.isFinite(grantedAtMs) || grantedAtMs <= 0) {
    throw new ConsentError("consent must carry the time it was granted");
  }
  const sanitized = records.map((record) => {
    const allowed = SYNC_FIELD_ALLOWLIST[record.type];
    const out: Record<string, unknown> = {};
    for (const field of allowed) {
      const value = (record as unknown as Record<string, unknown>)[field];
      if (value !== undefined) {
        out[field] = structuredClone(value);
      }
    }
    return deepFreeze(out) as unknown as LogRecord;
  });
  return deepFreeze({
    consentGrantedAtMs: grantedAtMs,
    exportedAtMs: nowMs,
    records: sanitized,
  });
}
