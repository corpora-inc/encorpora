/**
 * One day's session, assembled deterministically from (policy versions,
 * seed, inputs) per the repo rule. Every served item records a decision
 * trace into the append-only log at assembly; the trace's id is carried
 * on the review events the learner's answers produce.
 *
 * The serving gate (governance) runs here: an item that ships behind an
 * experiment flag is withheld unless the flag is covered by a running
 * registered experiment, and every withholding is named in the output.
 */
import {
  DEFAULT_POLICY,
  makeTrace,
  planSession,
  verifyPlan,
  type ReviewPolicyConfig,
  type SessionPlan,
  type TraceContext,
} from "@corpan-beyond/engine-fsrs";
import {
  buildContrastDrills,
  contrastConfusableSets,
  type ContrastDrill,
} from "@corpan-beyond/engine-contrast";
import {
  selectCapsules,
  type CapsulePlan,
} from "@corpan-beyond/engine-grammar/browser";
import {
  buildPerceptionSession,
  selectContrasts,
  DEFAULT_PERCEPTION_POLICY,
  type BankManifest,
  type PerceptionSession,
  type SelectedContrast,
} from "@corpan-beyond/engine-perception/browser";
import {
  buildFluencySession,
  DEFAULT_FLUENCY_POLICY,
  type FluencyExclusion,
  type FluencySession,
} from "@corpan-beyond/engine-fluency";
import {
  decideFeedback,
  DEFAULT_FEEDBACK_POLICY,
  type FeedbackDecision,
} from "@corpan-beyond/engine-feedback";
import type {
  InputRejection,
  InputSelection,
} from "@corpan-beyond/engine-input";
import type { VocabularyPick } from "@corpan-beyond/engine-vocabulary";
import type { SurfaceSelection } from "@corpan-beyond/engine-register";
import type {
  ScaffoldDecision,
  ScaffoldKind,
  ScaffoldLevel,
} from "@corpan-beyond/engine-script";
import type { PlacementBand } from "@corpan-beyond/engine-placement";
import type { MergedPlan } from "@corpan-beyond/personalization/browser";
import type { DecisionTrace } from "@corpan-beyond/schema";
import type { EventLog } from "@corpan-beyond/telemetry";
import { CAPSULES, CONTRASTS } from "./data.js";
import {
  ARTICLE_EXERCISES,
  PLACEMENT_ITEMS,
  type ArticleExercise,
  type PlacementItem,
} from "./content.js";
import { dueCards, type CardStore } from "./cards.js";
import { LEXICON, lexiconById, type VocabEntry } from "./lexicon.js";
import { buildVocabBatch, surfaceFor, vocabCardId } from "./vocab.js";
import {
  auditGeneration,
  buildReading,
  coverageKnown,
  readingDisplay,
  type GenerationAudit,
} from "./reading.js";
import { scaffoldFor } from "./scaffold.js";

export class SessionTracer {
  readonly #log: EventLog;
  readonly #seed: number;
  readonly #nowMs: number;
  readonly #packVersions: Record<string, string>;
  #sequence = 0;

  constructor(
    log: EventLog,
    seed: number,
    nowMs: number,
    packVersions: Record<string, string>,
  ) {
    this.#log = log;
    this.#seed = seed;
    this.#nowMs = nowMs;
    this.#packVersions = packVersions;
  }

  trace(
    policyVersion: string,
    selectionMode: string,
    experimentFlag?: string,
  ): DecisionTrace {
    const context: TraceContext = {
      policyVersion,
      packVersions: this.#packVersions,
      seed: this.#seed,
      nowMs: this.#nowMs,
      ...(experimentFlag !== undefined ? { experimentFlag } : {}),
    };
    const trace = makeTrace(context, selectionMode, this.#sequence);
    this.#sequence += 1;
    this.#log.append({ type: "trace", ...trace });
    return trace;
  }
}

export type CardPayload =
  | { kind: "drill"; drill: ContrastDrill }
  | { kind: "grammar"; exercise: ArticleExercise; capsule: CapsulePlan }
  | { kind: "placement"; item: PlacementItem }
  | {
      kind: "vocab";
      entry: VocabEntry;
      /** Present on today's introductions; a store-resident review card
       * was picked by an earlier session's batch. */
      pick?: VocabularyPick;
      surface?: SurfaceSelection;
      scaffold?: ScaffoldDecision;
    };

export interface ServedCard {
  id: string;
  mode: "review-due" | "new-intro";
  payload: CardPayload;
  trace: DecisionTrace;
}

export interface ServedPerception {
  selected: SelectedContrast;
  session: PerceptionSession;
  trace: DecisionTrace;
}

export interface SprintItem {
  id: string;
  label: string;
}

export interface SprintRound {
  items: SprintItem[];
  secondsPerItem: number;
  trace: DecisionTrace;
}

export interface AssembledSprint {
  rounds: SprintRound[];
  excluded: FluencyExclusion[];
  recap: FluencySession["recap"];
  feedback: FeedbackDecision;
}

export interface ServedReading {
  textId: string;
  display: string;
  coverage: number;
  newLexemes: { id: string; lemma: string }[];
  trace: DecisionTrace;
}

export interface AssembledReading {
  selections: ServedReading[];
  rejected: InputRejection[];
  /** True when coverage counted placement-seeded words. */
  seededByPlacement: boolean;
  feedback: FeedbackDecision;
}

export interface AssembledVocab {
  batch: VocabularyPick[];
  deferred: { id: string; lemma: string }[];
  violations: string[];
}

export interface AssembledSession {
  cards: ServedCard[];
  perception: ServedPerception[];
  capsules: CapsulePlan[];
  vocab: AssembledVocab;
  sprint: AssembledSprint;
  reading: AssembledReading;
  generation: GenerationAudit;
  /** Items the governance gate withheld, one plain line each. */
  withheld: string[];
  plan: SessionPlan;
  problems: string[];
}

export interface AssembleInput {
  plan: MergedPlan;
  store: CardStore;
  log: EventLog;
  seed: number;
  nowMs: number;
  maxItems?: number;
  manifests?: Readonly<Record<string, BankManifest>>;
  policy?: ReviewPolicyConfig;
  /** Flag ids cleared by the governance audit. Absent means no registry
   * was consulted, so every flagged item is withheld (fail closed). */
  servableFlags?: ReadonlySet<string>;
  /** Placement outcome band, for coverage seeding in reading. */
  placedBand?: PlacementBand;
  /** Pronunciation scaffold for this learner, when their native script
   * calls for one; override is the learner's stored choice. */
  scaffold?: { kind: ScaffoldKind; override?: ScaffoldLevel };
}

const drillFlag = (drill: ContrastDrill): string | undefined =>
  drill.shipMode === "experiment-flag" ? drill.id : undefined;

/** An action drill's flag id (its propertyId), recovered from the id that
 * buildContrastDrills mints: `prop:<donor>:<propertyId>`. */
const drillPropertyId = (drill: ContrastDrill): string | undefined => {
  const prefix = `prop:${drill.donor}:`;
  return drill.id.startsWith(prefix) ? drill.id.slice(prefix.length) : undefined;
};

export function assembleSession(input: AssembleInput): AssembledSession {
  const policy = input.policy ?? DEFAULT_POLICY;
  const manifests = input.manifests ?? {};
  const servable = input.servableFlags ?? new Set<string>();
  const packVersions = input.plan.cellsUsed;
  const withheld: string[] = [];
  const tracer = new SessionTracer(
    input.log,
    input.seed,
    input.nowMs,
    packVersions,
  );
  /** Engine-minted traces are logged too; one session, one record. */
  const logTrace = (trace: DecisionTrace): void => {
    input.log.append({ type: "trace", ...trace });
  };

  // The catalog of cards this plan can serve. The governance gate runs
  // first: a flagged item with no running experiment never enters it.
  const drills = buildContrastDrills(input.plan).filter((drill) => {
    if (drill.shipMode !== "experiment-flag") return true;
    const flagId = drillPropertyId(drill);
    if (flagId !== undefined && servable.has(flagId)) return true;
    withheld.push(
      `drill ${drill.id}: experiment flag ${flagId ?? drill.id} has no running experiment`,
    );
    return false;
  });
  const capsules = selectCapsules(input.plan, CAPSULES).filter((capsule) => {
    if (capsule.shipMode !== "experiment-flag") return true;
    if (servable.has(capsule.drivingPropertyId)) return true;
    withheld.push(
      `lesson ${capsule.capsuleId}/${capsule.variantId}: experiment flag ` +
        `${capsule.drivingPropertyId} has no running experiment`,
    );
    return false;
  });

  const reviews = input.log.reviews();
  const vocabSelection = buildVocabBatch(input.plan, input.store, input.nowMs);
  const catalog = new Map<string, CardPayload>();
  for (const drill of drills) {
    catalog.set(drill.id, { kind: "drill", drill });
  }
  for (const capsule of capsules) {
    for (const exercise of ARTICLE_EXERCISES) {
      catalog.set(`gram:${capsule.capsuleId}:${exercise.id}`, {
        kind: "grammar",
        exercise,
        capsule,
      });
    }
  }
  let vocabSeq = 0;
  const addVocabCard = (entry: VocabEntry, pick?: VocabularyPick): void => {
    const cardId = vocabCardId(entry.id);
    const surface = surfaceFor(entry.id, input.nowMs, vocabSeq, packVersions);
    if (surface) logTrace(surface.trace);
    const scaffold = input.scaffold
      ? scaffoldFor(
          cardId,
          entry.id,
          input.scaffold.kind,
          reviews,
          input.scaffold.override,
          packVersions,
          input.nowMs,
          vocabSeq,
        )
      : undefined;
    if (scaffold) logTrace(scaffold.trace);
    vocabSeq += 1;
    catalog.set(cardId, {
      kind: "vocab",
      entry,
      ...(pick !== undefined ? { pick } : {}),
      ...(surface !== undefined ? { surface } : {}),
      ...(scaffold !== undefined ? { scaffold } : {}),
    });
  };
  for (const pick of vocabSelection.batch) {
    logTrace(pick.trace);
    const entry = lexiconById.get(pick.lexeme.id);
    if (entry) addVocabCard(entry, pick);
  }
  // Introduced vocabulary stays in the loop: a lexeme whose card lives in
  // the store was picked by an earlier batch, and its due reviews (and the
  // E4 scaffold fade, which runs on this unit's own exposures) must keep
  // advancing — review-only, exactly like the placement block below.
  for (const entry of LEXICON) {
    const cardId = vocabCardId(entry.id);
    if (cardId in input.store && !catalog.has(cardId)) addVocabCard(entry);
  }
  // Placement-credited items are review-only: they enter the store through
  // savings credit, never as new introductions, but once seeded their
  // schedule must actually advance, so they are servable here.
  for (const item of PLACEMENT_ITEMS) {
    catalog.set(`place:${item.id}`, { kind: "placement", item });
  }

  // Confusable sets: contrast groups plus the lexicon's semantic sets, so
  // the planner interleaves vocabulary confusables too (T1, never batch).
  const confusableSets = contrastConfusableSets(drills);
  for (const [cardId, payload] of catalog) {
    if (payload.kind !== "vocab") continue;
    for (const setId of payload.entry.confusableSets ?? []) {
      const members = confusableSets.get(setId) ?? [];
      members.push(cardId);
      confusableSets.set(setId, members);
    }
  }

  const dueReviews = dueCards(input.store, input.nowMs).filter((id) =>
    catalog.has(id),
  );
  const newCandidates = [...catalog.keys()].filter(
    (id) => !(id in input.store) && catalog.get(id)?.kind !== "placement",
  );
  const sessionPlan = planSession({
    policy,
    seed: input.seed,
    dueReviews,
    newCandidates,
    confusableSets,
    maxItems: input.maxItems ?? 12,
  });
  const problems = [
    ...sessionPlan.batchViolations,
    ...verifyPlan(sessionPlan, confusableSets),
  ];

  const cards: ServedCard[] = [];
  for (const planned of sessionPlan.queue) {
    const payload = catalog.get(planned.id);
    if (!payload) continue;
    const flag =
      payload.kind === "drill"
        ? drillFlag(payload.drill)
        : payload.kind === "grammar" &&
            payload.capsule.shipMode === "experiment-flag"
          ? payload.capsule.drivingPropertyId
          : undefined;
    cards.push({
      id: planned.id,
      mode: planned.mode,
      payload,
      trace: tracer.trace(
        policy.version,
        `${payload.kind}:${planned.mode}:${planned.id}`,
        flag,
      ),
    });
  }

  const perception: ServedPerception[] = selectContrasts(input.plan, CONTRASTS)
    .filter((selected) => {
      if (selected.shipMode !== "experiment-flag") return true;
      if (servable.has(selected.drivingPropertyId)) return true;
      withheld.push(
        `listening ${selected.contrast.id}: experiment flag ` +
          `${selected.drivingPropertyId} has no running experiment`,
      );
      return false;
    })
    .map((selected) => {
      const manifest = manifests[selected.contrast.id];
      const session = buildPerceptionSession({
        selected,
        policy: DEFAULT_PERCEPTION_POLICY,
        seed: input.seed,
        ...(manifest !== undefined ? { manifest } : {}),
      });
      return {
        selected,
        session,
        trace: tracer.trace(
          DEFAULT_PERCEPTION_POLICY.version,
          `perception:${selected.contrast.id}:${session.shipMode}`,
          selected.shipMode === "experiment-flag"
            ? selected.drivingPropertyId
            : undefined,
        ),
      };
    });

  // E6: the timed sprint runs over well-known items only, from the store's
  // own stability (direct evidence); E7 decides its feedback contract.
  const labelFor = (id: string): string => {
    const payload = catalog.get(id);
    if (payload) {
      if (payload.kind === "drill") return payload.drill.prompt;
      if (payload.kind === "grammar") return payload.exercise.prompt;
      if (payload.kind === "placement") return payload.item.word;
      return payload.entry.lemma;
    }
    if (id.startsWith("vox:")) {
      return lexiconById.get(id.slice(4))?.lemma ?? id;
    }
    if (id.startsWith("place:")) {
      return PLACEMENT_ITEMS.find((p) => `place:${p.id}` === id)?.word ?? id;
    }
    return id;
  };
  // Only catalog-covered cards may sprint: the catalog already passed the
  // governance gate, and it is what gives every item a readable label.
  const fluency = buildFluencySession({
    policy: DEFAULT_FLUENCY_POLICY,
    seed: input.seed,
    items: Object.entries(input.store)
      .filter(([id]) => catalog.has(id))
      .map(([id, state]) => ({
        id,
        stabilityDays: state.view.stability,
      })),
    packVersions,
    nowMs: input.nowMs,
  });
  const sprintFeedback = decideFeedback({
    policy: DEFAULT_FEEDBACK_POLICY,
    activity: "fluency-sprint",
    packVersions,
    nowMs: input.nowMs,
    sequence: 0,
  });
  logTrace(sprintFeedback.trace);
  const sprint: AssembledSprint = {
    rounds: fluency.rounds.map((round) => {
      logTrace(round.trace);
      return {
        items: round.itemIds.map((id) => ({ id, label: labelFor(id) })),
        secondsPerItem: round.secondsPerItem,
        trace: round.trace,
      };
    }),
    excluded: fluency.excluded,
    recap: fluency.recap,
    feedback: sprintFeedback,
  };

  // E5 reading over hand-authored texts; E14's audit runs beside it and
  // ships nothing (the demo generator has not cleared the clearance rule).
  const known = coverageKnown(input.store, input.placedBand);
  const generation = auditGeneration(known);
  const readingResult = buildReading(known, packVersions, input.nowMs);
  const readingFeedback = decideFeedback({
    policy: DEFAULT_FEEDBACK_POLICY,
    activity: "input-reading",
    packVersions,
    nowMs: input.nowMs,
    sequence: 1,
  });
  logTrace(readingFeedback.trace);
  const reading: AssembledReading = {
    selections: readingResult.selections.map((selection: InputSelection) => {
      logTrace(selection.trace);
      return {
        textId: selection.text.id,
        display: readingDisplay(selection.text.id),
        coverage: selection.coverage,
        newLexemes: selection.newLexemes.map((id) => ({
          id,
          lemma: lexiconById.get(id)?.lemma ?? id,
        })),
        trace: selection.trace,
      };
    }),
    rejected: readingResult.rejected,
    seededByPlacement: input.placedBand !== undefined,
    feedback: readingFeedback,
  };

  return {
    cards,
    perception,
    capsules,
    vocab: {
      batch: vocabSelection.batch,
      deferred: vocabSelection.deferred.map((lexeme) => ({
        id: lexeme.id,
        lemma: lexiconById.get(lexeme.id)?.lemma ?? lexeme.id,
      })),
      violations: vocabSelection.neverBatchViolations,
    },
    sprint,
    reading,
    generation,
    withheld,
    plan: sessionPlan,
    problems,
  };
}

/** A stable daily seed: same day, same learner, same session. */
export const dailySeed = (nowMs: number): number =>
  Number(new Date(nowMs).toISOString().slice(0, 10).replaceAll("-", ""));
