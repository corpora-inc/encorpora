/**
 * E11 surface selection: one lexeme core, many surfaces (variety,
 * register, script). The language-data honesty rule is structural here:
 * a surface measured for one variety is never silently applied to a
 * sibling. When the exact variety has no form, the fallback is explicit:
 * the result names whose form is shown and the note is display-ready.
 */
import { makeTrace } from "@corpan-beyond/engine-fsrs";
import type { DecisionTrace } from "@corpan-beyond/schema";

export type Register = "neutral" | "formal" | "informal";

/** One realization of a lexeme core in one variety and register. */
export interface LexemeSurface {
  form: string;
  /** The variety the form belongs to (a member_scope value, e.g. "es-MX"). */
  variety: string;
  register: Register;
  /** Optional script tag when one core writes in several scripts. */
  script?: string;
}

/** One meaning, many surfaces. */
export interface LexemeCore {
  coreId: string;
  gloss: string;
  surfaces: readonly LexemeSurface[];
}

export interface RegisterPolicyConfig {
  version: string;
  preferredRegister: Register;
  /** Whether a sibling variety's form may stand in (always explicitly)
   * when the target variety has none. */
  allowVarietyFallback: boolean;
}

export const DEFAULT_REGISTER_POLICY: RegisterPolicyConfig = {
  version: "0.1.0",
  preferredRegister: "neutral",
  allowVarietyFallback: true,
};

export function validateRegisterPolicy(config: RegisterPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!["neutral", "formal", "informal"].includes(config.preferredRegister)) {
    errors.push(`preferredRegister "${config.preferredRegister}" is not a register`);
  }
  if (typeof config.allowVarietyFallback !== "boolean") {
    errors.push("allowVarietyFallback must be a boolean");
  }
  return errors;
}

export type SurfaceMatch =
  | "exact"
  | "register-fallback"
  | "variety-fallback"
  | "none";

export interface SurfaceSelection {
  coreId: string;
  surface?: LexemeSurface;
  match: SurfaceMatch;
  /** Display-ready honesty note for any non-exact match. */
  note?: string;
  trace: DecisionTrace;
}

export interface SurfaceSelectionInput {
  policy: RegisterPolicyConfig;
  core: LexemeCore;
  /** The learner's target variety (a member_scope value). */
  targetVariety: string;
  packVersions: Record<string, string>;
  nowMs: number;
  sequence: number;
}

const byRegisterThenForm =
  (preferred: Register) =>
  (a: LexemeSurface, b: LexemeSurface): number => {
    const ap = a.register === preferred ? 0 : 1;
    const bp = b.register === preferred ? 0 : 1;
    return ap - bp || a.form.localeCompare(b.form);
  };

export function selectSurface(input: SurfaceSelectionInput): SurfaceSelection {
  const { policy, core, targetVariety } = input;
  const inVariety = [...core.surfaces]
    .filter((s) => s.variety === targetVariety)
    .sort(byRegisterThenForm(policy.preferredRegister));
  const elsewhere = [...core.surfaces]
    .filter((s) => s.variety !== targetVariety)
    .sort(byRegisterThenForm(policy.preferredRegister));

  let surface: LexemeSurface | undefined;
  let match: SurfaceMatch;
  let note: string | undefined;

  if (inVariety[0] && inVariety[0].register === policy.preferredRegister) {
    surface = inVariety[0];
    match = "exact";
  } else if (inVariety[0]) {
    surface = inVariety[0];
    match = "register-fallback";
    note = `shown in ${surface.register} register; no ${policy.preferredRegister} form in the pack`;
  } else if (policy.allowVarietyFallback && elsewhere[0]) {
    surface = elsewhere[0];
    match = "variety-fallback";
    note = `this is the ${surface.variety} form; the pack has no ${targetVariety} form for "${core.gloss}"`;
  } else {
    match = "none";
    note = `no surface for ${targetVariety}${policy.allowVarietyFallback ? "" : " and variety fallback is off"}`;
  }

  const base = makeTrace(
    {
      policyVersion: policy.version,
      packVersions: input.packVersions,
      seed: 0,
      nowMs: input.nowMs,
    },
    `surface:${match}`,
    input.sequence,
  );
  return {
    coreId: core.coreId,
    ...(surface !== undefined ? { surface } : {}),
    match,
    ...(note !== undefined ? { note } : {}),
    // E11's own id space: traceId is the join key telemetry carries back.
    trace: { ...base, traceId: `E11:${base.traceId}` },
  };
}
