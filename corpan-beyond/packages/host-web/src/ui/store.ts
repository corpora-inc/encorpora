/**
 * One mutable app state with an external-store subscription, so React
 * components re-render on every notify without restructuring the engine
 * wiring. All engine decisions happen in src/app; these actions feed
 * answers back and record telemetry. Honesty rules carried into copy by
 * the screens: grades shown on everything graded, experiment flags named
 * where served, pace copy is expectation only, savings credit is labeled
 * seeded rather than mastered, and nothing says "research shows".
 */
import { useSyncExternalStore } from "react";
import type {
  KnownLanguage,
  LearnerProfile,
  ReviewEvent,
  ReviewRating,
} from "@corpan-beyond/schema";
import type { MergedPlan } from "@corpan-beyond/personalization/browser";
import {
  routeOnboarding,
  DEFAULT_PLACEMENT_POLICY,
  type OnboardingRoute,
} from "@corpan-beyond/engine-placement";
import {
  trialToReviewEvent,
  type BankManifest,
} from "@corpan-beyond/engine-perception/browser";
import {
  EventLog,
  type SyncConsent,
} from "@corpan-beyond/telemetry";
import { CONTRASTS } from "../app/data.js";
import { buildPlan } from "../app/plan.js";
import { makeModel, reviewCard, type CardStore } from "../app/cards.js";
import {
  answerItem,
  finishPlacement,
  nextItem,
  startPlacement,
  type PlacementOutcome,
  type PlacementState,
} from "../app/placement.js";
import { fetchManifest } from "../app/banks.js";
import {
  assembleSession,
  dailySeed,
  SessionTracer,
  type AssembledSession,
  type CardPayload,
} from "../app/session.js";
import {
  clearSnapshot,
  loadSnapshot,
  saveSnapshot,
  type Snapshot,
} from "../app/persist.js";

export const LEARNER_ID = "demo-learner";
const model = makeModel();
/** One tracer per placement run: the sequence counter is what keeps
 * traceIds unique when answers land in the same millisecond. */
let placementTracer: SessionTracer | undefined;

export interface SessionRun {
  assembled: AssembledSession;
  phase: "lesson" | "cards" | "perception" | "summary";
  cardIndex: number;
  perceptionIndex: number;
  trialIndex: number;
  trialsServed: number;
  lastAnswer?: { choiceIndex: number; correctIndex: number };
  counts: {
    rated: number;
    grammarCorrect: number;
    grammarTotal: number;
    trials: number;
    trialsCorrect: number;
    interference: number;
  };
}

export interface App {
  draftNative: string;
  draftKnown: KnownLanguage[];
  profile?: LearnerProfile;
  route?: OnboardingRoute;
  plan?: MergedPlan;
  planProblems: string[];
  placement?: PlacementState;
  placementOutcome?: PlacementOutcome;
  session?: SessionRun;
  store: CardStore;
  log: EventLog;
  consent: SyncConsent;
  manifests: Record<string, BankManifest>;
  bankNotes: string[];
  bankBase: string;
  busy: boolean;
}

export const state: App = {
  draftNative: "ja",
  draftKnown: [],
  planProblems: [],
  store: {},
  log: new EventLog(),
  consent: { telemetry: false },
  manifests: {},
  bankNotes: [],
  bankBase: "",
  busy: false,
};

// ---------- subscription ----------

let version = 0;
const listeners = new Set<() => void>();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getVersion = (): number => version;

export function notify(): void {
  version += 1;
  for (const listener of listeners) listener();
}

/** Re-renders the calling component on every store change. */
export function useApp(): App {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return state;
}

// ---------- persistence ----------

function persist(): void {
  const snapshot: Snapshot = {
    ...(state.profile !== undefined ? { profile: state.profile } : {}),
    store: state.store,
    logJsonl: state.log.toJsonl(),
    consent: state.consent,
    ...(state.placementOutcome !== undefined
      ? { placementBand: state.placementOutcome.band }
      : {}),
  };
  saveSnapshot(localStorage, snapshot);
}

/** Restores the saved device state. Returns the screen to start on. */
export function boot(): "plan" | "profile" {
  const snapshot = loadSnapshot(localStorage);
  if (!snapshot) return "profile";
  state.store = snapshot.store ?? {};
  state.log = EventLog.fromJsonl(snapshot.logJsonl ?? "");
  state.consent = snapshot.consent ?? { telemetry: false };
  if (snapshot.profile) {
    state.profile = snapshot.profile;
    const built = buildPlan(snapshot.profile);
    state.plan = built.plan;
    state.planProblems = built.problems;
    return "plan";
  }
  return "profile";
}

// ---------- actions ----------

export function setDraftNative(code: string): void {
  state.draftNative = code;
  notify();
}

export function addKnown(known: KnownLanguage): void {
  if (!state.draftKnown.some((k) => k.code === known.code)) {
    state.draftKnown.push(known);
  }
  notify();
}

export function removeKnown(index: number): void {
  state.draftKnown.splice(index, 1);
  notify();
}

/** Builds the plan from the draft. Returns true when the profile is valid. */
export function createProfile(): boolean {
  const profile: LearnerProfile = {
    native: state.draftNative,
    known: state.draftKnown,
    target: "en",
  };
  const built = buildPlan(profile);
  state.planProblems = built.problems;
  if (built.problems.length > 0) {
    notify();
    return false;
  }
  state.profile = profile;
  state.plan = built.plan;
  persist();
  notify();
  return true;
}

export function submitOnboarding(
  priorStudy: boolean,
  childhoodExposure: boolean,
  canRead: boolean,
): void {
  state.route = routeOnboarding({ priorStudy, childhoodExposure, canRead });
  notify();
}

/** Returns the screen the route leads to. */
export function continueFromRoute(): "placement" | "plan" {
  if (!state.plan || !state.route) return "plan";
  if (state.route.savingsPlacement) {
    state.placement = startPlacement(state.plan);
    const now = Date.now();
    placementTracer = new SessionTracer(
      state.log,
      dailySeed(now),
      now,
      state.plan.cellsUsed,
    );
    persist();
    notify();
    return "placement";
  }
  persist();
  notify();
  return "plan";
}

export function answerPlacement(choiceIndex: number): void {
  if (!state.placement || !state.plan) return;
  const item = nextItem(state.placement);
  if (!item) return;
  const correct = choiceIndex === item.correct;
  const now = Date.now();
  placementTracer ??= new SessionTracer(
    state.log,
    dailySeed(now),
    now,
    state.plan.cellsUsed,
  );
  placementTracer.trace(
    DEFAULT_PLACEMENT_POLICY.version,
    `placement:${state.placement.probe.id}:${item.id}`,
    state.placement.probe.shipMode === "experiment-flag"
      ? state.placement.probe.drivingPropertyId
      : undefined,
  );
  state.placement = answerItem(state.placement, item, correct);
  if (state.placement.done || nextItem(state.placement) === undefined) {
    state.placementOutcome = finishPlacement(
      state.placement,
      model,
      state.store,
      now,
    );
    state.store = state.placementOutcome.store;
  }
  persist();
  notify();
}

export async function startSession(): Promise<boolean> {
  if (!state.plan) return false;
  state.busy = true;
  notify();
  try {
    const notes: string[] = [];
    for (const contrast of CONTRASTS) {
      if (state.manifests[contrast.id]) continue;
      const fetched = await fetchManifest(state.bankBase, contrast);
      if (fetched.manifest) state.manifests[contrast.id] = fetched.manifest;
      notes.push(...fetched.problems);
    }
    state.bankNotes = notes;
    const now = Date.now();
    const assembled = assembleSession({
      plan: state.plan,
      store: state.store,
      log: state.log,
      seed: dailySeed(now),
      nowMs: now,
      manifests: state.manifests,
    });
    state.session = {
      assembled,
      phase: assembled.capsules.length > 0 ? "lesson" : "cards",
      cardIndex: 0,
      perceptionIndex: 0,
      trialIndex: 0,
      trialsServed: 0,
      counts: {
        rated: 0,
        grammarCorrect: 0,
        grammarTotal: 0,
        trials: 0,
        trialsCorrect: 0,
        interference: 0,
      },
    };
    persist();
    return true;
  } finally {
    state.busy = false;
    notify();
  }
}

export function advancePhase(): void {
  const run = state.session;
  if (!run) return;
  if (run.phase === "lesson")
    run.phase =
      run.assembled.cards.length > 0
        ? "cards"
        : run.assembled.perception.length > 0
          ? "perception"
          : "summary";
  else if (run.phase === "cards")
    run.phase = run.assembled.perception.length > 0 ? "perception" : "summary";
  else run.phase = "summary";
  delete run.lastAnswer;
  notify();
}

export function rateCard(rating: ReviewRating): void {
  const run = state.session;
  const card = run?.assembled.cards.at(run.cardIndex);
  if (!run || !card) return;
  const now = Date.now();
  const reviewed = reviewCard(model, state.store, card.id, rating, now);
  state.store = reviewed.store;
  const event: ReviewEvent = {
    type: "review",
    learnerId: LEARNER_ID,
    cardId: card.id,
    timestampMs: now,
    rating,
    state: reviewed.stateBefore.view.state,
    target: "en",
    modality: "read",
    sessionPosition: run.counts.rated + 1,
    traceId: card.trace.traceId,
  };
  state.log.append(event);
  if (
    card.payload.kind === "drill" &&
    card.payload.drill.kind === "false-friend-contrast" &&
    rating <= 2
  ) {
    state.log.append({
      type: "interference",
      learnerId: LEARNER_ID,
      cardId: card.id,
      timestampMs: now,
      target: "en",
      donor: card.payload.drill.donor,
      basis: card.payload.drill.confusableGroup ?? card.payload.drill.id,
      traceId: card.trace.traceId,
    });
    run.counts.interference += 1;
  }
  run.counts.rated += 1;
  delete run.lastAnswer;
  if (run.cardIndex + 1 < run.assembled.cards.length) run.cardIndex += 1;
  else advancePhase();
  persist();
  notify();
}

export interface Mcq {
  prompt: string;
  choices: readonly string[];
  correct: number;
}

export const mcqOf = (payload: CardPayload): Mcq | undefined =>
  payload.kind === "grammar"
    ? {
        prompt: payload.exercise.prompt,
        choices: payload.exercise.choices,
        correct: payload.exercise.correct,
      }
    : payload.kind === "placement"
      ? {
          prompt: `What does \u201c${payload.item.word}\u201d mean?`,
          choices: payload.item.choices,
          correct: payload.item.correct,
        }
      : undefined;

export function answerGrammar(choiceIndex: number): void {
  const run = state.session;
  const card = run?.assembled.cards.at(run.cardIndex);
  const mcq = card ? mcqOf(card.payload) : undefined;
  if (!run || !card || !mcq || run.lastAnswer) return;
  run.lastAnswer = { choiceIndex, correctIndex: mcq.correct };
  if (card.payload.kind === "grammar") {
    run.counts.grammarTotal += 1;
    if (choiceIndex === mcq.correct) run.counts.grammarCorrect += 1;
  }
  notify();
}

export function confirmGrammar(): void {
  const run = state.session;
  const card = run?.assembled.cards.at(run.cardIndex);
  if (!run || !card || !run.lastAnswer) return;
  rateCard(run.lastAnswer.choiceIndex === run.lastAnswer.correctIndex ? 3 : 1);
}

export function answerTrial(choiceIndex: 0 | 1): void {
  const run = state.session;
  const served = run?.assembled.perception.at(run.perceptionIndex);
  const trial = served?.session.trials.at(run?.trialIndex ?? 0);
  if (!run || !served || !trial) return;
  const correct = choiceIndex === trial.correctChoice;
  const now = Date.now();
  run.trialsServed += 1;
  state.log.append(
    trialToReviewEvent({
      trial,
      correct,
      learnerId: LEARNER_ID,
      timestampMs: now,
      target: "en",
      sessionPosition: run.trialsServed,
      traceId: served.trace.traceId,
    }),
  );
  run.counts.trials += 1;
  if (correct) run.counts.trialsCorrect += 1;
  if (run.trialIndex + 1 < served.session.trials.length) run.trialIndex += 1;
  else if (run.perceptionIndex + 1 < run.assembled.perception.length) {
    run.perceptionIndex += 1;
    run.trialIndex = 0;
  } else run.phase = "summary";
  persist();
  notify();
}

export function toggleConsent(): void {
  state.consent = state.consent.telemetry
    ? { telemetry: false }
    : { telemetry: true, grantedAtMs: Date.now() };
  persist();
  notify();
}

export function download(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function resetAll(): void {
  clearSnapshot(localStorage);
  location.reload();
}
