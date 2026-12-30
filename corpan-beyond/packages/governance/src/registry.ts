/**
 * The registry and the two gates it exists for:
 *
 * - `auditFlags`: a served plan may carry an experiment flag only while a
 *   RUNNING registered experiment covers that flag. A flag with no
 *   experiment, or one still in draft or already closed, is an error.
 * - `promote`: an experiment's flag becomes a default only with new evidence
 *   whose grade passes `mayShipAsDefault` — the same gate the merge consults.
 */
import { mayShipAsDefault } from "@corpan-beyond/schema";
import type {
  ExperimentStatus,
  PromotionEvidence,
  RegisteredExperiment,
} from "./experiment.js";
import { validateExperiment, validTransition } from "./validate.js";

function flagKey(flagId: string, cell?: string): string {
  return cell ? `${cell}:${flagId}` : flagId;
}

const ACTIVE: ReadonlySet<ExperimentStatus> = new Set(["draft", "running", "stopped"]);

export class ExperimentRegistry {
  private readonly byId = new Map<string, RegisteredExperiment>();

  /** Validates and adds. Returns errors; empty means registered. */
  register(exp: RegisteredExperiment): string[] {
    const errors = validateExperiment(exp);
    if (exp.status !== "draft") {
      errors.push(
        `"${exp.experimentId}": experiments register as draft, not "${exp.status}" ` +
          "(the lifecycle is the gate)",
      );
    }
    if (this.byId.has(exp.experimentId)) {
      errors.push(`duplicate experimentId "${exp.experimentId}"`);
    }
    const clash = this.activeFor(exp.flagId, exp.cell);
    if (clash && ACTIVE.has(exp.status)) {
      errors.push(
        `flag "${flagKey(exp.flagId, exp.cell)}" already has active experiment ` +
          `"${clash.experimentId}"`,
      );
    }
    if (!errors.length) this.byId.set(exp.experimentId, exp);
    return errors;
  }

  get(experimentId: string): RegisteredExperiment | undefined {
    return this.byId.get(experimentId);
  }

  list(status?: ExperimentStatus): RegisteredExperiment[] {
    const all = [...this.byId.values()];
    return status ? all.filter((e) => e.status === status) : all;
  }

  /** The draft/running/stopped experiment covering a flag, if any. */
  activeFor(flagId: string, cell?: string): RegisteredExperiment | undefined {
    const key = flagKey(flagId, cell);
    return [...this.byId.values()].find(
      (e) => flagKey(e.flagId, e.cell) === key && ACTIVE.has(e.status),
    );
  }

  /** Lifecycle move. Returns errors; empty means the registry was updated. */
  transition(experimentId: string, to: ExperimentStatus): string[] {
    const exp = this.byId.get(experimentId);
    if (!exp) return [`no experiment "${experimentId}"`];
    if (!validTransition(exp.status, to)) {
      return [`"${experimentId}": illegal transition ${exp.status} -> ${to}`];
    }
    this.byId.set(experimentId, { ...exp, status: to });
    return [];
  }

  /**
   * Close a stopped experiment as promoted. The new evidence must carry
   * sources and a grade that may ship as a default; otherwise the flag has
   * not earned anything and the errors say why.
   */
  promote(experimentId: string, evidence: PromotionEvidence): string[] {
    const exp = this.byId.get(experimentId);
    if (!exp) return [`no experiment "${experimentId}"`];
    const errors: string[] = [];
    if (exp.status !== "stopped") {
      errors.push(
        `"${experimentId}" is ${exp.status}; only a stopped experiment can be promoted`,
      );
    }
    if (!evidence.summary?.trim()) errors.push(`"${experimentId}": promotion needs a result summary`);
    if (!evidence.refs?.length) {
      errors.push(`"${experimentId}": promotion evidence has no refs`);
    } else {
      for (const ref of evidence.refs) {
        if (!ref.source?.trim()) errors.push(`"${experimentId}": promotion ref with empty source`);
      }
    }
    if (!mayShipAsDefault(evidence.grade)) {
      errors.push(
        `"${experimentId}": evidence grade ${evidence.grade} may not ship as a default; ` +
          "the flag stays an experiment",
      );
    }
    if (!errors.length) this.byId.set(experimentId, { ...exp, status: "promoted" });
    return errors;
  }
}

/**
 * A flag as a host is about to serve it. The merge's `experimentFlags` are
 * bare propertyIds today; a host that knows each flag's donor cell passes
 * `{ flagId, cell }` pairs so cell-scoped experiments are matched correctly.
 */
export type ServedFlag = string | { flagId: string; cell?: string };

/**
 * The serving gate: every experiment flag a host is about to serve must be
 * covered by a RUNNING experiment. A cell-scoped registration covers its
 * cell; a cell-less registration covers the flag wherever it appears.
 * Returns one error per uncovered flag.
 */
export function auditFlags(
  flags: readonly ServedFlag[],
  registry: ExperimentRegistry,
): string[] {
  const errors: string[] = [];
  for (const served of flags) {
    const flagId = typeof served === "string" ? served : served.flagId;
    const cell = typeof served === "string" ? undefined : served.cell;
    const exp =
      registry.activeFor(flagId, cell) ??
      (cell !== undefined ? registry.activeFor(flagId) : undefined);
    if (!exp || exp.status !== "running") {
      const state = exp ? `experiment "${exp.experimentId}" is ${exp.status}` : "no registered experiment";
      errors.push(`experiment flag "${flagKey(flagId, cell)}" may not be served: ${state}`);
    }
  }
  return errors;
}
