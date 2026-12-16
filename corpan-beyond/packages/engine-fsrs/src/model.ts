/**
 * E1 memory model. Wraps ts-fsrs (the reference FSRS implementation) behind
 * a product-owned interface so the model is swappable (a Rust-fitted model
 * can replace it later) and the review policy never touches vendor types.
 * Fuzz is disabled: scheduling must be deterministic given (model version,
 * state, rating, time).
 */
import {
  createEmptyCard,
  fsrs,
  FSRSVersion,
  generatorParameters,
  type Card,
  type Grade,
} from "ts-fsrs";
import type { CardState, ReviewRating } from "@corpan-beyond/schema";

/** JSON-safe memory state. `card` is the model's opaque payload (dates as
 * ISO strings); `view` is the typed projection policy code may read. */
export interface MemoryState {
  model: string;
  card: Record<string, unknown>;
  view: {
    state: CardState;
    dueMs: number;
    stability: number;
    difficulty: number;
    reps: number;
    lapses: number;
  };
}

export interface ReviewOutcome {
  state: MemoryState;
  /** Days until the next due date, from the review moment. */
  intervalDays: number;
}

export interface MemoryModel {
  readonly id: string;
  newState(nowMs: number): MemoryState;
  review(state: MemoryState, rating: ReviewRating, nowMs: number): ReviewOutcome;
  /** Predicted recall probability at nowMs. */
  retrievability(state: MemoryState, nowMs: number): number;
}

export interface FsrsModelConfig {
  /** Target recall probability at review time. Corpus dial: 0.80–0.95. */
  desiredRetention: number;
  maximumIntervalDays: number;
  /** Optional fitted FSRS weights; defaults to the published defaults. */
  weights?: readonly number[];
}

const STATE_NAMES: readonly CardState[] = ["new", "learning", "review", "relearning"];

function toJsonCard(card: Card): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(card)) {
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out;
}

function toView(card: Card): MemoryState["view"] {
  return {
    state: STATE_NAMES[card.state] ?? "new",
    dueMs: new Date(card.due).getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
  };
}

export function createFsrsModel(config: FsrsModelConfig): MemoryModel {
  const params = generatorParameters({
    request_retention: config.desiredRetention,
    maximum_interval: config.maximumIntervalDays,
    enable_fuzz: false,
    ...(config.weights ? { w: [...config.weights] } : {}),
  });
  const scheduler = fsrs(params);
  const id = `fsrs@${FSRSVersion}/dr=${config.desiredRetention}`;

  return {
    id,
    newState(nowMs) {
      const card = createEmptyCard(new Date(nowMs));
      return { model: id, card: toJsonCard(card), view: toView(card) };
    },
    review(state, rating, nowMs) {
      const { card } = scheduler.next(
        state.card as never,
        new Date(nowMs),
        rating as Grade,
      );
      const dayMs = 24 * 60 * 60 * 1000;
      return {
        state: { model: id, card: toJsonCard(card), view: toView(card) },
        intervalDays: (new Date(card.due).getTime() - nowMs) / dayMs,
      };
    },
    retrievability(state, nowMs) {
      return scheduler.get_retrievability(
        state.card as never,
        new Date(nowMs),
        false,
      );
    },
  };
}
