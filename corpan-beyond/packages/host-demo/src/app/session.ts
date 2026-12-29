/**
 * One day's session, assembled deterministically from (policy versions,
 * seed, inputs) per the repo rule. Every served item records a decision
 * trace into the append-only log at assembly; the trace's id is carried
 * on the review events the learner's answers produce.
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
  | { kind: "placement"; item: PlacementItem };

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

export interface AssembledSession {
  cards: ServedCard[];
  perception: ServedPerception[];
  capsules: CapsulePlan[];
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
}

const drillFlag = (drill: ContrastDrill): string | undefined =>
  drill.shipMode === "experiment-flag" ? drill.id : undefined;

export function assembleSession(input: AssembleInput): AssembledSession {
  const policy = input.policy ?? DEFAULT_POLICY;
  const manifests = input.manifests ?? {};
  const tracer = new SessionTracer(
    input.log,
    input.seed,
    input.nowMs,
    input.plan.cellsUsed,
  );

  // The catalog of cards this plan can serve.
  const drills = buildContrastDrills(input.plan);
  const capsules = selectCapsules(input.plan, CAPSULES);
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
  // Placement-credited items are review-only: they enter the store through
  // savings credit, never as new introductions, but once seeded their
  // schedule must actually advance, so they are servable here.
  for (const item of PLACEMENT_ITEMS) {
    catalog.set(`place:${item.id}`, { kind: "placement", item });
  }

  const confusableSets = contrastConfusableSets(drills);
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

  const perception: ServedPerception[] = selectContrasts(
    input.plan,
    CONTRASTS,
  ).map((selected) => {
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

  return { cards, perception, capsules, plan: sessionPlan, problems };
}

/** A stable daily seed: same day, same learner, same session. */
export const dailySeed = (nowMs: number): number =>
  Number(new Date(nowMs).toISOString().slice(0, 10).replaceAll("-", ""));
