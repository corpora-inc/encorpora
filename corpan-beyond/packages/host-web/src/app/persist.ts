/**
 * Local-first persistence: the host owns storage, the telemetry log is
 * append-only and rehydrated through its own validating parser. Nothing
 * here syncs; sync happens only through telemetry's consented,
 * allowlisted prepareSyncBatch, and the profile (which can carry the
 * sensitive heritage flag) never leaves the device from this module.
 */
import type { LearnerProfile } from "@corpan-beyond/schema";
import { EventLog, type SyncConsent } from "@corpan-beyond/telemetry";
import type { CardStore } from "./cards.js";

export const STORAGE_KEY = "corpan-beyond-demo:v1";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Snapshot {
  profile?: LearnerProfile;
  store: CardStore;
  logJsonl: string;
  consent: SyncConsent;
  placementBand?: string;
  /** E13: the learner's timer opt-in; hidden by default. */
  timersOptIn?: boolean;
  /** E4: the learner's standing scaffold choice; it always wins. */
  scaffoldOverride?: string;
}

export function saveSnapshot(kv: KeyValueStore, snapshot: Snapshot): void {
  kv.setItem(STORAGE_KEY, JSON.stringify(snapshot));
}

export function loadSnapshot(kv: KeyValueStore): Snapshot | undefined {
  const raw = kv.getItem(STORAGE_KEY);
  if (raw === null) return undefined;
  try {
    const parsed = JSON.parse(raw) as Snapshot;
    // Rehydrating through the validating parser proves the log survives
    // the round trip before we trust the snapshot at all.
    EventLog.fromJsonl(parsed.logJsonl ?? "");
    return parsed;
  } catch {
    return undefined;
  }
}

export const clearSnapshot = (kv: KeyValueStore): void =>
  kv.removeItem(STORAGE_KEY);
