/**
 * Grammar capsule contract. A capsule is data (see data/capsules/): the
 * engine never hardcodes pedagogy, it selects among graded variants that
 * the transfer properties in a merged plan switch on.
 */
import {
  isEvidenceGrade,
  isLanguageCode,
  type EvidenceGrade,
  type EvidenceRef,
  type LanguageCode,
} from "@corpan-beyond/schema";

export interface CapsuleVariant {
  id: string;
  /** What this variant teaches, in one line. */
  summary: string;
  /** Transfer-property ids that switch this variant on. */
  activatesOn: string[];
  grade: EvidenceGrade;
  refs: EvidenceRef[];
}

/** Features whose instructed gains decay get re-exposure through E1. */
export interface ReExposureRule {
  activatesOn: string[];
  /** e.g. "aggressive-spaced-re-exposure". */
  policy: string;
  refs: EvidenceRef[];
}

export interface GrammarCapsule {
  id: string;
  /** Feature key, e.g. "articles". */
  feature: string;
  target: LanguageCode;
  version: string;
  variants: CapsuleVariant[];
  reExposure?: ReExposureRule;
}

const SEMVER = /^\d+\.\d+\.\d+$/;

function checkRefs(refs: EvidenceRef[], where: string, errors: string[]): void {
  if (refs.length === 0) {
    errors.push(`${where}: graded value has no evidence refs`);
  }
  for (const ref of refs) {
    if (ref.source.trim() === "") {
      errors.push(`${where}: evidence ref with empty source`);
    }
  }
}

export function validateCapsule(capsule: GrammarCapsule): string[] {
  const errors: string[] = [];
  const where = capsule.id || "<no id>";
  if (capsule.id.trim() === "") errors.push("capsule with empty id");
  if (capsule.feature.trim() === "") errors.push(`${where}: empty feature`);
  if (!isLanguageCode(capsule.target)) errors.push(`${where}: invalid target code`);
  if (!SEMVER.test(capsule.version)) errors.push(`${where}: version must be semver`);
  if (capsule.variants.length === 0) errors.push(`${where}: no variants`);

  const variantIds = new Set<string>();
  const activators = new Map<string, string>();
  for (const variant of capsule.variants) {
    const vWhere = `${where}/${variant.id || "<no id>"}`;
    if (variant.id.trim() === "") errors.push(`${where}: variant with empty id`);
    if (variantIds.has(variant.id)) errors.push(`${where}: duplicate variant id "${variant.id}"`);
    variantIds.add(variant.id);
    if (variant.summary.trim() === "") errors.push(`${vWhere}: empty summary`);
    if (variant.activatesOn.length === 0) errors.push(`${vWhere}: activatesOn is empty`);
    for (const propertyId of variant.activatesOn) {
      if (propertyId.trim() === "") errors.push(`${vWhere}: empty activation property id`);
      const taken = activators.get(propertyId);
      if (taken !== undefined && taken !== variant.id) {
        errors.push(
          `${where}: property "${propertyId}" activates both "${taken}" and "${variant.id}"`,
        );
      }
      activators.set(propertyId, variant.id);
    }
    if (!isEvidenceGrade(variant.grade)) {
      errors.push(`${vWhere}: invalid grade "${String(variant.grade)}"`);
    }
    checkRefs(variant.refs, vWhere, errors);
  }

  if (capsule.reExposure !== undefined) {
    const rWhere = `${where}/reExposure`;
    if (capsule.reExposure.activatesOn.length === 0) {
      errors.push(`${rWhere}: activatesOn is empty`);
    }
    if (capsule.reExposure.policy.trim() === "") errors.push(`${rWhere}: empty policy`);
    checkRefs(capsule.reExposure.refs, rWhere, errors);
  }
  return errors;
}
