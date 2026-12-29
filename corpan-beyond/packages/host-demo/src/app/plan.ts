/**
 * Profile to merged plan, with the validation the Node loader used to own.
 * Experiment flags are derived from the actions themselves so this module
 * is correct both before and after MergedPlan.experimentFlags changes
 * shape (it is a string[] on main and gains cells in a pending PR).
 */
import {
  validateProfile,
  type LearnerProfile,
  type TransferCell,
} from "@corpan-beyond/schema";
import {
  mergeProfile,
  type MergedAction,
  type MergedPlan,
} from "@corpan-beyond/personalization/browser";
import { CELLS } from "./data.js";

export function buildPlan(
  profile: LearnerProfile,
  cells: readonly TransferCell[] = CELLS,
): { plan: MergedPlan; problems: string[] } {
  const problems = validateProfile(profile);
  if (problems.length > 0) {
    return { plan: mergeProfile({ ...profile, known: [] }, []), problems };
  }
  return { plan: mergeProfile(profile, cells), problems: [] };
}

/** The actions that may only ship behind an auditable experiment flag. */
export const flaggedActions = (plan: MergedPlan): MergedAction[] =>
  plan.actions.filter((action) => action.shipMode === "experiment-flag");

export const defaultActions = (plan: MergedPlan): MergedAction[] =>
  plan.actions.filter((action) => action.shipMode === "default");
