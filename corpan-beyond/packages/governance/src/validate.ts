/**
 * Validators. Like the schema package's validators, these return a list of
 * human-readable errors; an empty list means the value stands.
 */
import { isEvidenceGrade, mayShipAsDefault } from "@corpan-beyond/schema";
import {
  EXPERIMENT_STATUSES,
  GUARDRAIL_METRICS,
  STATUS_TRANSITIONS,
  type ExperimentStatus,
  type RegisteredExperiment,
} from "./experiment.js";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PROBE_MEASURES = ["recall-rate", "savings", "transfer-accuracy"] as const;
const MIN_PROBE_DELAY_DAYS = 7;

export function validateExperiment(exp: RegisteredExperiment): string[] {
  const errors: string[] = [];
  const where = exp.experimentId || "<no experimentId>";

  if (!exp.experimentId?.trim()) errors.push("experiment with empty experimentId");
  if (!exp.flagId?.trim()) errors.push(`${where}: empty flagId`);
  if (!exp.hypothesis?.trim()) errors.push(`${where}: empty hypothesis`);
  if (!exp.policyVersion?.trim()) errors.push(`${where}: empty policyVersion`);
  if (!ISO_DATE.test(exp.registeredOn) || Number.isNaN(Date.parse(exp.registeredOn))) {
    errors.push(`${where}: registeredOn must be an ISO date (YYYY-MM-DD)`);
  }
  if (!(EXPERIMENT_STATUSES as readonly string[]).includes(exp.status)) {
    errors.push(`${where}: unknown status "${exp.status}"`);
  }

  // The value under test: graded, sourced, and not already defaultable.
  if (!isEvidenceGrade(exp.underTest?.grade)) {
    errors.push(`${where}: underTest.grade is not an evidence grade`);
  } else if (mayShipAsDefault(exp.underTest.grade)) {
    errors.push(
      `${where}: grade ${exp.underTest.grade} already ships as a default; ` +
        "an experiment earns a default, it does not re-test one",
    );
  }
  if (!exp.underTest?.refs?.length) {
    errors.push(`${where}: underTest.refs is empty; the hypothesis carries its sources`);
  } else {
    for (const ref of exp.underTest.refs) {
      if (!ref.source?.trim()) errors.push(`${where}: underTest ref with empty source`);
    }
  }

  // Arms: at least two, exactly one control, allocations sum to 1.
  // Checked as data, not just types: experiments arrive from JSON too.
  const arms = Array.isArray(exp.arms) ? exp.arms : [];
  if (!Array.isArray(exp.arms)) errors.push(`${where}: arms must be an array`);
  if (arms.length < 2) errors.push(`${where}: needs at least two arms (control + treatment)`);
  const armIds = new Set<string>();
  let controls = 0;
  let allocation = 0;
  let numericAllocations = true;
  for (const arm of arms) {
    if (!arm.armId?.trim()) errors.push(`${where}: arm with empty armId`);
    if (armIds.has(arm.armId)) errors.push(`${where}: duplicate arm "${arm.armId}"`);
    armIds.add(arm.armId);
    if (!arm.description?.trim()) errors.push(`${where}: arm "${arm.armId}" has no description`);
    if (typeof arm.allocation !== "number" || !Number.isFinite(arm.allocation)) {
      errors.push(`${where}: arm "${arm.armId}" allocation must be a finite number`);
      numericAllocations = false;
    } else {
      if (!(arm.allocation > 0 && arm.allocation <= 1)) {
        errors.push(`${where}: arm "${arm.armId}" allocation must be in (0, 1]`);
      }
      allocation += arm.allocation;
    }
    if (arm.isControl) controls += 1;
  }
  if (arms.length >= 2 && numericAllocations && Math.abs(allocation - 1) > 0.001) {
    errors.push(`${where}: arm allocations sum to ${allocation.toFixed(3)}, not 1`);
  }
  if (arms.length >= 2 && controls !== 1) {
    errors.push(`${where}: exactly one arm must be the control (found ${controls})`);
  }

  // Primary endpoint: delayed retention, nothing else, and not too soon.
  // Checked as data, not just types: experiments arrive from JSON too.
  const endpoint = exp.primaryEndpoint as unknown as Record<string, unknown>;
  if (endpoint?.["kind"] !== "delayed-retention-probe") {
    errors.push(
      `${where}: primary endpoint must be a delayed-retention-probe ` +
        "(engagement and its relatives are guardrails, never the goal)",
    );
  } else {
    const delay = exp.primaryEndpoint.delayDays;
    if (typeof delay !== "number" || !Number.isFinite(delay)) {
      errors.push(`${where}: retention probe delayDays must be a finite number`);
    } else if (delay < MIN_PROBE_DELAY_DAYS) {
      errors.push(
        `${where}: retention probe at ${delay}d is not delayed; minimum ${MIN_PROBE_DELAY_DAYS}d`,
      );
    }
    if (!(PROBE_MEASURES as readonly string[]).includes(exp.primaryEndpoint.measure)) {
      errors.push(`${where}: unknown probe measure "${exp.primaryEndpoint.measure}"`);
    }
  }

  // Guardrails: known metrics, no duplicates.
  const guardrails = Array.isArray(exp.guardrails) ? exp.guardrails : [];
  if (!Array.isArray(exp.guardrails)) errors.push(`${where}: guardrails must be an array`);
  const seen = new Set<string>();
  for (const metric of guardrails) {
    if (!(GUARDRAIL_METRICS as readonly string[]).includes(metric)) {
      errors.push(`${where}: unknown guardrail metric "${metric}"`);
    }
    if (seen.has(metric)) errors.push(`${where}: duplicate guardrail "${metric}"`);
    seen.add(metric);
  }

  return errors;
}

export function validTransition(from: ExperimentStatus, to: ExperimentStatus): boolean {
  return (STATUS_TRANSITIONS[from] ?? []).includes(to);
}
