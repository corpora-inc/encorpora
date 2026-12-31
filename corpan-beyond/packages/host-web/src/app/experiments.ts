/**
 * The governance loop, host side. The registry is derived from the shipped
 * transfer cells: every property whose grade may not ship as a default
 * gets a registered experiment, with the property's own statement as the
 * hypothesis and its own refs as the evidence under test. Registration
 * enters as draft and is moved to running, the only status that may serve
 * (the lifecycle is the gate). auditPlan then checks every flag the plan
 * wants to serve; anything uncovered is withheld from the session, and the
 * audit is shown on the Data screen.
 */
import {
  auditFlags,
  ExperimentRegistry,
  type RegisteredExperiment,
} from "@corpan-beyond/governance";
import { mayShipAsDefault, type TransferCell } from "@corpan-beyond/schema";
import type { MergedPlan } from "@corpan-beyond/personalization/browser";
import { CELLS } from "./data.js";

/** The date this host's experiment set was registered (content, fixed). */
const REGISTERED_ON = "2026-12-31";

export function experimentsFromCells(
  cells: readonly TransferCell[],
): RegisteredExperiment[] {
  const experiments: RegisteredExperiment[] = [];
  for (const cell of cells) {
    for (const property of [
      ...cell.positiveProperties,
      ...cell.negativeProperties,
    ]) {
      if (mayShipAsDefault(property.grade)) continue;
      experiments.push({
        experimentId: `exp:${cell.l1}:${property.id}`,
        flagId: property.id,
        cell: cell.l1,
        hypothesis: property.statement,
        underTest: { grade: property.grade, refs: property.refs },
        arms: [
          {
            armId: "control",
            description: "Flag off: current behavior.",
            allocation: 0.5,
            isControl: true,
          },
          {
            armId: "flag-on",
            description: `Serve ${property.id} as the cell infers.`,
            allocation: 0.5,
          },
        ],
        primaryEndpoint: {
          kind: "delayed-retention-probe",
          delayDays: 14,
          measure: "recall-rate",
        },
        guardrails: ["engagement", "dropout"],
        registeredOn: REGISTERED_ON,
        status: "draft",
        /** The merge version whose flags these cover. */
        policyVersion: "merge-0.1.0",
      });
    }
  }
  return experiments;
}

export interface RegistryBuild {
  registry: ExperimentRegistry;
  /** Registration or transition errors; empty when the content is sound. */
  problems: string[];
}

export function buildRegistry(
  cells: readonly TransferCell[] = CELLS,
): RegistryBuild {
  const registry = new ExperimentRegistry();
  const problems: string[] = [];
  for (const exp of experimentsFromCells(cells)) {
    const errors = registry.register(exp);
    problems.push(...errors);
    if (errors.length === 0) {
      problems.push(...registry.transition(exp.experimentId, "running"));
    }
  }
  return { registry, problems };
}

export interface FlagAuditRow {
  flagId: string;
  cell?: string | undefined;
  experimentId?: string | undefined;
  status?: string | undefined;
  servable: boolean;
}

export interface PlanAudit {
  rows: FlagAuditRow[];
  /** One error per flag that may not be served, verbatim from the gate. */
  errors: string[];
  /** Flag ids cleared to serve. */
  servable: Set<string>;
}

export function auditPlan(
  plan: MergedPlan,
  registry: ExperimentRegistry,
): PlanAudit {
  const errors = auditFlags(plan.experimentFlags, registry);
  const rows: FlagAuditRow[] = [];
  const servable = new Set<string>();
  for (const served of plan.experimentFlags) {
    const flagId = typeof served === "string" ? served : served.flagId;
    const cell = typeof served === "string" ? undefined : served.cell;
    const exp =
      registry.activeFor(flagId, cell) ??
      (cell !== undefined ? registry.activeFor(flagId) : undefined);
    const ok = exp?.status === "running";
    if (ok) servable.add(flagId);
    rows.push({
      flagId,
      cell,
      experimentId: exp?.experimentId,
      status: exp?.status,
      servable: ok,
    });
  }
  return { rows, errors, servable };
}
