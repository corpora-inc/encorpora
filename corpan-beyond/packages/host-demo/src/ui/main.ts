/**
 * The demo host's one screen stack. All engine decisions happen in
 * src/app; this file renders them and feeds answers back. Honesty rules
 * carried into copy: grades shown on everything graded, experiment flags
 * named where served, pace copy is expectation only, savings credit is
 * labeled seeded rather than mastered, and nothing says "research shows".
 */
import "./styles.css";
import {
  CEFR_LEVELS,
  RECENCY,
  type CefrLevel,
  type KnownLanguage,
  type LearnerProfile,
  type Recency,
  type ReviewEvent,
  type ReviewRating,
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
import { EventLog, prepareSyncBatch, srsBenchmarkCsv, ConsentError, type SyncConsent } from "@corpan-beyond/telemetry";
import { CONTRASTS } from "../app/data.js";
import {
  ARTICLE_LESSONS,
  LANGUAGE_LABELS,
  languageLabel,
} from "../app/content.js";
import { buildPlan, defaultActions, flaggedActions } from "../app/plan.js";
import { dueCards, makeModel, reviewCard, type CardStore } from "../app/cards.js";
import {
  answerItem,
  currentBand,
  finishPlacement,
  nextItem,
  startPlacement,
  type PlacementOutcome,
  type PlacementState,
} from "../app/placement.js";
import { audioUrl, fetchManifest } from "../app/banks.js";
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

const LEARNER_ID = "demo-learner";
const model = makeModel();
/** One tracer per placement run: the sequence counter is what keeps
 * traceIds unique when answers land in the same millisecond. */
let placementTracer: SessionTracer | undefined;

type Screen = "profile" | "onboarding" | "placement" | "plan" | "session" | "data";

interface SessionRun {
  assembled: AssembledSession;
  phase: "lesson" | "cards" | "perception" | "summary";
  cardIndex: number;
  perceptionIndex: number;
  trialIndex: number;
  trialsServed: number;
  lastAnswer?: { choiceIndex: number; correctIndex: number };
  counts: { rated: number; grammarCorrect: number; grammarTotal: number; trials: number; trialsCorrect: number; interference: number };
}

interface App {
  screen: Screen;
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

const state: App = {
  screen: "profile",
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

function boot(): void {
  const snapshot = loadSnapshot(localStorage);
  if (snapshot) {
    state.store = snapshot.store ?? {};
    state.log = EventLog.fromJsonl(snapshot.logJsonl ?? "");
    state.consent = snapshot.consent ?? { telemetry: false };
    if (snapshot.profile) {
      state.profile = snapshot.profile;
      const built = buildPlan(snapshot.profile);
      state.plan = built.plan;
      state.planProblems = built.problems;
      state.screen = "plan";
    }
  }
  render();
}

// ---------- helpers ----------

const esc = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const gradeBadge = (grade: string): string =>
  `<span class="badge grade-${esc(grade.replace("*", "star"))}">grade ${esc(grade)}</span>`;

const flagBadge = (flagId?: string): string =>
  flagId !== undefined
    ? `<span class="badge flag">experiment flag: ${esc(flagId)}</span>`
    : "";

function appendReview(event: ReviewEvent): void {
  state.log.append(event);
}

// ---------- actions ----------

function createProfile(): void {
  const profile: LearnerProfile = {
    native: state.draftNative,
    known: state.draftKnown,
    target: "en",
  };
  const built = buildPlan(profile);
  state.planProblems = built.problems;
  if (built.problems.length > 0) {
    render();
    return;
  }
  state.profile = profile;
  state.plan = built.plan;
  state.screen = "onboarding";
  persist();
  render();
}

function submitOnboarding(priorStudy: boolean, childhoodExposure: boolean, canRead: boolean): void {
  state.route = routeOnboarding({ priorStudy, childhoodExposure, canRead });
  render();
}

function continueFromRoute(): void {
  if (!state.plan || !state.route) return;
  if (state.route.savingsPlacement) {
    state.placement = startPlacement(state.plan);
    const now = Date.now();
    placementTracer = new SessionTracer(
      state.log,
      dailySeed(now),
      now,
      state.plan.cellsUsed,
    );
    state.screen = "placement";
  } else {
    state.screen = "plan";
  }
  persist();
  render();
}

function answerPlacement(choiceIndex: number): void {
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
  render();
}

function leavePlacement(): void {
  state.screen = "plan";
  persist();
  render();
}

async function startSession(): Promise<void> {
  if (!state.plan) return;
  state.busy = true;
  render();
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
      counts: { rated: 0, grammarCorrect: 0, grammarTotal: 0, trials: 0, trialsCorrect: 0, interference: 0 },
    };
    state.screen = "session";
    persist();
  } finally {
    state.busy = false;
    render();
  }
}

function advancePhase(): void {
  const run = state.session;
  if (!run) return;
  if (run.phase === "lesson") run.phase = run.assembled.cards.length > 0 ? "cards" : run.assembled.perception.length > 0 ? "perception" : "summary";
  else if (run.phase === "cards") run.phase = run.assembled.perception.length > 0 ? "perception" : "summary";
  else run.phase = "summary";
  delete run.lastAnswer;
  render();
}

function rateCard(rating: ReviewRating): void {
  const run = state.session;
  const card = run?.assembled.cards.at(run.cardIndex);
  if (!run || !card) return;
  const now = Date.now();
  const reviewed = reviewCard(model, state.store, card.id, rating, now);
  state.store = reviewed.store;
  appendReview({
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
  });
  if (card.payload.kind === "drill" && card.payload.drill.kind === "false-friend-contrast" && rating <= 2) {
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
  render();
}

interface Mcq {
  prompt: string;
  choices: readonly string[];
  correct: number;
}

const mcqOf = (payload: CardPayload): Mcq | undefined =>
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

function answerGrammar(choiceIndex: number): void {
  const run = state.session;
  const card = run?.assembled.cards.at(run.cardIndex);
  const mcq = card ? mcqOf(card.payload) : undefined;
  if (!run || !card || !mcq || run.lastAnswer) return;
  run.lastAnswer = { choiceIndex, correctIndex: mcq.correct };
  if (card.payload.kind === "grammar") {
    run.counts.grammarTotal += 1;
    if (choiceIndex === mcq.correct) run.counts.grammarCorrect += 1;
  }
  render();
}

function confirmGrammar(): void {
  const run = state.session;
  const card = run?.assembled.cards.at(run.cardIndex);
  if (!run || !card || !run.lastAnswer) return;
  rateCard(run.lastAnswer.choiceIndex === run.lastAnswer.correctIndex ? 3 : 1);
}

function answerTrial(choiceIndex: 0 | 1): void {
  const run = state.session;
  const served = run?.assembled.perception.at(run.perceptionIndex);
  const trial = served?.session.trials.at(run?.trialIndex ?? 0);
  if (!run || !served || !trial) return;
  const correct = choiceIndex === trial.correctChoice;
  const now = Date.now();
  run.trialsServed += 1;
  appendReview(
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
  render();
}

function toggleConsent(): void {
  state.consent = state.consent.telemetry
    ? { telemetry: false }
    : { telemetry: true, grantedAtMs: Date.now() };
  persist();
  render();
}

function download(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function resetAll(): void {
  clearSnapshot(localStorage);
  location.reload();
}

// ---------- views ----------

function viewProfile(): string {
  const options = Object.keys(LANGUAGE_LABELS)
    .filter((code) => code !== "en")
    .map(
      (code) =>
        `<option value="${code}" ${code === state.draftNative ? "selected" : ""}>${esc(languageLabel(code))}</option>`,
    )
    .join("");
  const known = state.draftKnown
    .map(
      (k, i) => `
      <div class="row">
        <span class="grow">${esc(languageLabel(k.code))}, ${k.proficiency}, ${k.recency}${k.heritage ? ", heritage" : ""}</span>
        <button class="ghost" data-action="remove-known" data-i="${i}">Remove</button>
      </div>`,
    )
    .join("");
  const cefr = CEFR_LEVELS.map((l) => `<option ${l === "B1" ? "selected" : ""}>${l}</option>`).join("");
  const rec = RECENCY.map((r) => `<option>${r}</option>`).join("");
  return `
  <div class="card">
    <h2>Who is learning?</h2>
    <p class="hint">The plan is merged from typed transfer cells for your language background. Target: English.</p>
    <div class="row"><label class="grow">Native language
      <select id="native">${options}</select></label></div>
    <h3>Other languages you know</h3>
    ${known}
    <div class="row">
      <select id="known-code">${options}</select>
      <select id="known-level">${cefr}</select>
      <select id="known-recency">${rec}</select>
      <label class="check"><input type="checkbox" id="known-heritage" /> heritage</label>
      <button class="ghost" data-action="add-known">Add</button>
    </div>
    <p class="hint">Heritage background is sensitive: it stays on this device and is excluded from any sync by the field allowlist.</p>
    ${state.planProblems.map((p) => `<p class="error">${esc(p)}</p>`).join("")}
    <div class="row"><button class="primary" data-action="create-profile">Build my plan</button></div>
  </div>`;
}

function viewOnboarding(): string {
  if (state.route) {
    const r = state.route;
    return `
    <div class="card">
      <h2>Your route: ${esc(r.profile)}</h2>
      <ul class="list">
        <li>Aural on-ramp: ${r.skipAuralOnRamp ? "skipped (you can hear the language already)" : "included"}</li>
        <li>Literacy and register first: ${r.literacyAndRegisterFirst ? "yes" : "no"}</li>
        <li>Placement with savings credit: ${r.savingsPlacement ? "yes" : "no, starting fresh"}</li>
      </ul>
      <p class="meta">Basis: ${esc(r.refs.map((ref) => ref.source).join("; ") || "policy default")}</p>
      <div class="row"><button class="primary" data-action="continue-route">Continue</button></div>
    </div>`;
  }
  return `
  <div class="card">
    <h2>Three questions</h2>
    <div class="choices">
      <label class="check"><input type="checkbox" id="ob-prior" /> I have studied English before</label>
      <label class="check"><input type="checkbox" id="ob-childhood" /> I heard English regularly as a child</label>
      <label class="check"><input type="checkbox" id="ob-read" /> I can read English text</label>
    </div>
    <div class="row"><button class="primary" data-action="submit-onboarding">Route me</button></div>
  </div>`;
}

function viewPlacement(): string {
  const p = state.placement;
  if (!p || !state.plan) return "";
  if (state.placementOutcome) {
    const o = state.placementOutcome;
    return `
    <div class="card">
      <h2>Placed: ${esc(o.band)} ${o.converged ? "" : '<span class="badge pending">did not converge; band is the walk\u2019s end</span>'}</h2>
      <p>${o.creditedIds.length} proven items were seeded into your review schedule with savings credit ${gradeBadge(o.seedGrade)}.</p>
      <p class="hint">Seeded is not mastered: the schedule starts these items as known-for-now and your actual reviews decide everything after.</p>
      <div class="row"><button class="primary" data-action="leave-placement">See my plan</button></div>
    </div>`;
  }
  const item = nextItem(p);
  if (!item) return `<div class="card"><p>No items left.</p></div>`;
  return `
  <div class="card">
    <div class="progress">Question ${p.answers.length + 1}, band ${esc(currentBand(p))}, probe ${esc(p.probe.id)}</div>
    <p class="prompt">What does \u201c${esc(item.word)}\u201d mean?</p>
    <div class="choices">
      ${item.choices.map((c, i) => `<button data-action="answer-placement" data-i="${i}">${esc(c)}</button>`).join("")}
    </div>
    <p class="meta">Staircase path: ${p.result.path.join(" \u2192 ")}</p>
  </div>`;
}

function viewPlan(): string {
  const plan = state.plan;
  if (!plan) return "";
  const pace =
    plan.paceModifier === 1
      ? ""
      : `<p class="hint">Pace note: for your background this course typically takes about ${plan.paceModifier}x the usual repetitions. That is expectation copy only; nothing is gated on it.</p>`;
  const act = (kind: "exploit" | "contrast") =>
    defaultActions(plan)
      .filter((a) => a.kind === kind)
      .map(
        (a) => `
      <li>${esc(a.statement)} ${gradeBadge(a.grade)}
        <div class="row"><span class="hint">${esc(languageLabel(a.donor))}, engines ${a.engines.join(" ")}</span>
        <span class="grow weightbar"><span style="width:${Math.round(a.weight * 100)}%"></span></span></div>
      </li>`,
      )
      .join("");
  const flagged = flaggedActions(plan)
    .map(
      (a) =>
        `<li>${esc(a.statement)} ${gradeBadge(a.grade)} ${flagBadge(a.propertyId)}
         <div class="hint">Hypothesis, not established: ships only behind this auditable flag. Inference basis: ${esc(a.refs.map((r) => r.source).join("; "))}</div></li>`,
    )
    .join("");
  const ff = plan.falseFriends
    .slice(0, 6)
    .map((s) => `<li>${esc(s.items[0] ?? s.setId)} <span class="hint">(${esc(languageLabel(s.donor))}, set of ${s.items.length})</span></li>`)
    .join("");
  const due = dueCards(state.store, Date.now()).length;
  return `
  <div class="card">
    <h2>Your plan</h2>
    <p class="hint">This screen is the engine&rsquo;s reasoning, shown so it can be audited. A learner never reads these statements; they get the exercises the statements produce, with instructions in their own language. Merged from ${Object.keys(plan.cellsUsed).length} transfer cell(s): ${esc(Object.keys(plan.cellsUsed).join(", "))}. Every claim carries its evidence grade.</p>
    ${pace}
    <h3>Working for you</h3><ul class="list">${act("exploit") || "<li class='hint'>none for this profile</li>"}</ul>
    <h3>Working against you</h3><ul class="list">${act("contrast") || "<li class='hint'>none for this profile</li>"}</ul>
    ${flagged ? `<h3>Experiments you are in</h3><ul class="list">${flagged}</ul>` : ""}
    ${ff ? `<h3>False friends to watch</h3><ul class="list">${ff}</ul>` : ""}
  </div>
  <div class="card">
    <h2>Today</h2>
    <p>${due} card(s) due now.</p>
    <div class="row"><button class="primary" data-action="start-session" ${state.busy ? "disabled" : ""}>${state.busy ? "Assembling\u2026" : "Start today\u2019s session"}</button></div>
  </div>`;
}

function viewSession(): string {
  const run = state.session;
  if (!run) return "";
  if (run.phase === "lesson") {
    const blocks = run.assembled.capsules
      .map((capsule) => {
        const lesson = ARTICLE_LESSONS[capsule.variantId];
        if (!lesson) return "";
        return `
        <div class="card">
          <h2>${esc(lesson.title)} ${gradeBadge(String(capsule.variantGrade))} ${capsule.shipMode === "experiment-flag" ? flagBadge(capsule.drivingPropertyId) : ""}</h2>
          ${lesson.body.map((p) => `<p>${esc(p)}</p>`).join("")}
          <p class="meta">Variant ${esc(capsule.variantId)} of ${esc(capsule.capsuleId)} v${esc(capsule.capsuleVersion)}, chosen for ${esc(languageLabel(capsule.donor))} via ${esc(capsule.drivingPropertyId)}.${capsule.reExposure ? " Re-exposure is scheduled: gains on this feature decay without it." : ""}</p>
        </div>`;
      })
      .join("");
    return `${blocks}<div class="row"><button class="primary" data-action="advance-phase">Start the cards</button></div>`;
  }
  if (run.phase === "cards") {
    const card = run.assembled.cards.at(run.cardIndex);
    if (!card) return `<div class="card"><p>No cards today.</p><button class="primary" data-action="advance-phase">Continue</button></div>`;
    const head = `<div class="progress">Card ${run.cardIndex + 1} of ${run.assembled.cards.length} (${card.mode === "new-intro" ? "new" : "review"})</div>`;
    if (card.payload.kind === "drill") {
      const drill = card.payload.drill;
      return `
      <div class="card">${head}
        <p class="prompt">${esc(drill.prompt)}</p>
        <p class="meta">${esc(drill.kind)}, from ${esc(languageLabel(drill.donor))} ${flagBadge(drill.shipMode === "experiment-flag" ? drill.id : undefined)}</p>
        <div class="ratings">
          <button data-action="rate" data-r="1">Again</button>
          <button data-action="rate" data-r="2">Hard</button>
          <button data-action="rate" data-r="3">Good</button>
          <button data-action="rate" data-r="4">Easy</button>
        </div>
        <p class="meta">trace ${esc(card.trace.traceId)}</p>
      </div>`;
    }
    const mcq = mcqOf(card.payload);
    if (!mcq) return "";
    const answered = run.lastAnswer;
    return `
    <div class="card">${head}
      <p class="prompt">${esc(mcq.prompt)}</p>
      <div class="choices">
        ${mcq.choices
          .map((c, i) => {
            const cls =
              answered === undefined ? "" : i === answered.correctIndex ? "correct" : i === answered.choiceIndex ? "wrong" : "";
            return `<button class="${cls}" data-action="answer-grammar" data-i="${i}">${esc(c)}</button>`;
          })
          .join("")}
      </div>
      ${card.payload.kind === "placement" ? `<p class="meta">Placement-credited: seeded by savings credit, advanced only by real reviews like this one.</p>` : ""}
      ${answered ? `<div class="row"><button class="primary" data-action="confirm-grammar">Continue</button></div>` : ""}
      <p class="meta">trace ${esc(card.trace.traceId)}</p>
    </div>`;
  }
  if (run.phase === "perception") {
    const served = run.assembled.perception.at(run.perceptionIndex);
    const trial = served?.session.trials.at(run.trialIndex);
    if (!served || !trial) return `<div class="card"><p>No listening today.</p><button class="primary" data-action="advance-phase">Continue</button></div>`;
    const audio =
      trial.audio.status === "resolved"
        ? `<audio controls autoplay src="${esc(audioUrl(state.bankBase, trial.audio.objectKey))}"></audio>
           <p class="meta">talker ${esc(trial.audio.talkerId)}, bank ${esc(trial.audio.bankId)}</p>`
        : `<p class="hint"><span class="badge pending">audio bank pending</span> The bank for ${esc(served.selected.contrast.id)} is not uploaded yet, so this trial shows both words instead of playing one. It would play \u201c${esc(trial.plays === "a" ? served.selected.contrast.pairs.at(trial.pairIndex)?.a ?? "" : served.selected.contrast.pairs.at(trial.pairIndex)?.b ?? "")}\u201d.</p>`;
    return `
    <div class="card">
      <div class="progress">Listening ${run.trialIndex + 1} of ${served.session.trials.length}, contrast ${esc(served.selected.contrast.id)} ${gradeBadge(String(served.selected.contrast.grade))} ${served.session.shipMode === "experiment-flag" ? flagBadge(served.selected.drivingPropertyId) : ""}</div>
      <p class="prompt">Which word do you hear?</p>
      ${audio}
      <div class="choices">
        <button data-action="answer-trial" data-i="0">${esc(trial.choices[0])}</button>
        <button data-action="answer-trial" data-i="1">${esc(trial.choices[1])}</button>
      </div>
      <div class="row"><button class="ghost" data-action="advance-phase">End listening early</button></div>
      <p class="meta">trace ${esc(served.trace.traceId)}</p>
    </div>`;
  }
  const c = run.counts;
  const due = dueCards(state.store, Date.now() + 24 * 3600 * 1000).length;
  return `
  <div class="card">
    <h2>Session done</h2>
    <ul class="list">
      <li>${c.rated} card(s) rated${c.grammarTotal ? `, grammar ${c.grammarCorrect}/${c.grammarTotal}` : ""}</li>
      <li>${c.trials} listening trial(s)${c.trials ? `, ${c.trialsCorrect} right` : ""}</li>
      ${c.interference ? `<li>${c.interference} interference event(s) logged for missed false friends</li>` : ""}
      <li>${due} card(s) due within a day</li>
    </ul>
    ${run.assembled.problems.length > 0 ? `<p class="error">${run.assembled.problems.map(esc).join("<br>")}</p>` : ""}
    ${state.bankNotes.length > 0 ? `<p class="hint">${state.bankNotes.map(esc).join("<br>")}</p>` : ""}
    <div class="row"><button class="primary" data-action="goto" data-screen="data">See the decision record</button>
    <button class="ghost" data-action="goto" data-screen="plan">Back to plan</button></div>
  </div>`;
}

function viewData(): string {
  const records = state.log.records().slice(-25).reverse();
  const rows = records
    .map((r) => {
      const what =
        r.type === "review"
          ? `${r.cardId} rated ${r.rating}`
          : r.type === "interference"
            ? `${r.cardId} donor ${r.donor}`
            : `${r.selectionMode}${r.experimentFlag ? ` [flag ${r.experimentFlag}]` : ""}`;
      return `<tr><td>${r.seq}</td><td>${esc(r.type)}</td><td>${esc(what)}</td></tr>`;
    })
    .join("");
  let syncBlock: string;
  try {
    const batch = prepareSyncBatch(state.log.records(), state.consent, Date.now());
    syncBlock = `<pre class="sync">${esc(JSON.stringify(batch, null, 2).slice(0, 2500))}</pre>
      <p class="hint">Only allowlisted fields survive. The profile, including heritage background, is not in the batch at all.</p>`;
  } catch (error) {
    syncBlock =
      error instanceof ConsentError
        ? `<p class="hint">No consent, no sync: ${esc(error.message)}</p>`
        : `<p class="error">${esc(String(error))}</p>`;
  }
  return `
  <div class="card">
    <h2>Decision record</h2>
    <p class="hint">Append-only, local-first: ${state.log.length} record(s) on this device. Every served item above carries a trace; a session is reproducible from these.</p>
    <table class="traces"><tr><th>#</th><th>type</th><th>what</th></tr>${rows}</table>
    <div class="row">
      <button class="ghost" data-action="export-jsonl">Export JSONL</button>
      <button class="ghost" data-action="export-csv">Export srs-benchmark CSV</button>
    </div>
  </div>
  <div class="card">
    <h2>Sync preview</h2>
    <div class="row"><label class="check"><input type="checkbox" id="consent" ${state.consent.telemetry ? "checked" : ""} data-action="toggle-consent" /> I consent to telemetry sync</label></div>
    ${syncBlock}
  </div>
  <div class="card">
    <h2>Reset</h2>
    <div class="row"><button class="ghost danger" data-action="reset">Erase this device\u2019s data</button></div>
  </div>`;
}

function render(): void {
  const app = document.getElementById("app");
  if (!app) return;
  const tabs: Array<[Screen, string, boolean]> = [
    ["plan", "Plan", state.plan !== undefined],
    ["session", "Session", state.session !== undefined],
    ["data", "Data", true],
  ];
  const view: Record<Screen, () => string> = {
    profile: viewProfile,
    onboarding: viewOnboarding,
    placement: viewPlacement,
    plan: viewPlan,
    session: viewSession,
    data: viewData,
  };
  app.innerHTML = `
    <header class="top">
      <h1>Corp\u00e1n Beyond</h1>
      <span class="sub">demo host \u00b7 ${state.profile ? esc(languageLabel(state.profile.native)) + " \u2192 English" : "evidence-graded personalization"}</span>
    </header>
    <nav class="tabs">${tabs
      .map(
        ([screen, label, enabled]) =>
          `<button data-action="goto" data-screen="${screen}" ${enabled ? "" : "disabled"} class="${state.screen === screen ? "active" : ""}">${label}</button>`,
      )
      .join("")}</nav>
    ${view[state.screen]()}`;
}

// ---------- events ----------

document.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
  if (!target) return;
  const action = target.dataset["action"];
  const index = Number(target.dataset["i"] ?? -1);
  if (action === "goto") {
    const screen = target.dataset["screen"] as Screen;
    state.screen = screen;
    render();
  } else if (action === "add-known") {
    const code = (document.getElementById("known-code") as HTMLSelectElement).value;
    const proficiency = (document.getElementById("known-level") as HTMLSelectElement).value as CefrLevel;
    const recency = (document.getElementById("known-recency") as HTMLSelectElement).value as Recency;
    const heritage = (document.getElementById("known-heritage") as HTMLInputElement).checked;
    state.draftNative = (document.getElementById("native") as HTMLSelectElement).value;
    if (!state.draftKnown.some((k) => k.code === code)) {
      state.draftKnown.push({ code, proficiency, recency, ...(heritage ? { heritage: true } : {}) });
    }
    render();
  } else if (action === "remove-known") {
    state.draftNative = (document.getElementById("native") as HTMLSelectElement).value;
    state.draftKnown.splice(index, 1);
    render();
  } else if (action === "create-profile") {
    state.draftNative = (document.getElementById("native") as HTMLSelectElement).value;
    createProfile();
  } else if (action === "submit-onboarding") {
    submitOnboarding(
      (document.getElementById("ob-prior") as HTMLInputElement).checked,
      (document.getElementById("ob-childhood") as HTMLInputElement).checked,
      (document.getElementById("ob-read") as HTMLInputElement).checked,
    );
  } else if (action === "continue-route") continueFromRoute();
  else if (action === "answer-placement") answerPlacement(index);
  else if (action === "leave-placement") leavePlacement();
  else if (action === "start-session") void startSession();
  else if (action === "advance-phase") advancePhase();
  else if (action === "rate") rateCard(Number(target.dataset["r"]) as ReviewRating);
  else if (action === "answer-grammar") answerGrammar(index);
  else if (action === "confirm-grammar") confirmGrammar();
  else if (action === "answer-trial") answerTrial(index === 0 ? 0 : 1);
  else if (action === "toggle-consent") toggleConsent();
  else if (action === "export-jsonl") download("corpan-beyond-telemetry.jsonl", state.log.toJsonl(), "application/jsonl");
  else if (action === "export-csv") download("srs-benchmark.csv", srsBenchmarkCsv(state.log.reviews()), "text/csv");
  else if (action === "reset") resetAll();
});

boot();
