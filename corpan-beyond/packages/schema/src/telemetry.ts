/**
 * Telemetry: an append-only local event log. A fully offline host
 * accumulates events on device and never syncs; an online host syncs with
 * consent. Review events are designed to export losslessly to the
 * srs-benchmark log format (card_id, review_th, delta_t, rating) so
 * scheduler quality is comparable to public research.
 */
import type { LanguageCode } from "./profile.js";

/** 1 = again, 2 = hard, 3 = good, 4 = easy. */
export type ReviewRating = 1 | 2 | 3 | 4;

export const CARD_STATES = ["new", "learning", "review", "relearning"] as const;
export type CardState = (typeof CARD_STATES)[number];

export const MODALITIES = ["read", "listen", "speak", "write"] as const;
export type Modality = (typeof MODALITIES)[number];

export interface ReviewEvent {
  type: "review";
  /** Local pseudonymous learner id; never an account identifier. */
  learnerId: string;
  cardId: string;
  /** Unix epoch milliseconds at answer time. */
  timestampMs: number;
  rating: ReviewRating;
  /** Time from presentation to answer. */
  durationMs?: number;
  state: CardState;
  target: LanguageCode;
  modality?: Modality;
  /** 1-based position within the session. */
  sessionPosition?: number;
  /** Links the event to the selection decision that served the item. */
  traceId?: string;
}

/** An observed intrusion from another language the learner knows (e.g. a
 * false friend applied, donor-language phonology substituted). Attribution
 * is a hypothesis; record the basis, never present it as fact. */
export interface InterferenceEvent {
  type: "interference";
  learnerId: string;
  cardId: string;
  timestampMs: number;
  target: LanguageCode;
  /** Suspected donor language. */
  donor: LanguageCode;
  /** What suggested the attribution, e.g. "false-friend-set:es-en-012". */
  basis: string;
  traceId?: string;
}

/** Why an item was served: required for reproducibility. */
export interface DecisionTrace {
  traceId: string;
  timestampMs: number;
  /** Versions pinned at decision time. */
  policyVersion: string;
  packVersions: Record<string, string>;
  /** e.g. "frontier", "review-due", "contrast-drill", "exploration". */
  selectionMode: string;
  /** Set when the item was served for exploration/experiment, with flag id. */
  experimentFlag?: string;
}

export type TelemetryEvent = ReviewEvent | InterferenceEvent;

/** srs-benchmark export row: one review, in that project's field names. */
export interface SrsBenchmarkRow {
  card_id: string;
  /** 1-based review index for the card. */
  review_th: number;
  /** Days since the previous review of this card; -1 for the first. */
  delta_t: number;
  rating: ReviewRating;
}
