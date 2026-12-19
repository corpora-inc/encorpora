/**
 * Perception contrast contract. A contrast is data: two categories, the
 * minimal pairs that separate them, the transfer properties that switch it
 * on, and the evidence behind training it.
 */
import {
  isEvidenceGrade,
  isLanguageCode,
  type EvidenceGrade,
  type EvidenceRef,
  type LanguageCode,
} from "@corpan-beyond/schema";

export interface MinimalPair {
  a: string;
  b: string;
}

export interface PerceptionContrast {
  id: string;
  target: LanguageCode;
  /** The two categories, e.g. ["ɹ", "l"]. */
  categories: [string, string];
  /** Transfer-property ids that switch this contrast on (additive:
   * several contrasts may fire for one learner). */
  activatesOn: string[];
  pairs: MinimalPair[];
  grade: EvidenceGrade;
  refs: EvidenceRef[];
  note?: string;
}

function checkRefs(refs: EvidenceRef[], where: string, errors: string[]): void {
  if (refs.length === 0) errors.push(`${where}: graded value has no evidence refs`);
  for (const ref of refs) {
    if (ref.source.trim() === "") errors.push(`${where}: evidence ref with empty source`);
  }
}

export function validateContrast(contrast: PerceptionContrast): string[] {
  const errors: string[] = [];
  const where = contrast.id || "<no id>";
  if (contrast.id.trim() === "") errors.push("contrast with empty id");
  if (!isLanguageCode(contrast.target)) errors.push(`${where}: invalid target code`);
  if (contrast.categories.length !== 2 || contrast.categories.some((c) => c.trim() === "")) {
    errors.push(`${where}: categories must be exactly two non-empty labels`);
  }
  if (contrast.activatesOn.length === 0) errors.push(`${where}: activatesOn is empty`);
  for (const propertyId of contrast.activatesOn) {
    if (propertyId.trim() === "") errors.push(`${where}: empty activation property id`);
  }
  if (contrast.pairs.length === 0) errors.push(`${where}: no minimal pairs`);
  for (const [i, pair] of contrast.pairs.entries()) {
    if (pair.a.trim() === "" || pair.b.trim() === "") {
      errors.push(`${where}: pairs[${i}] has an empty side`);
    }
    if (pair.a === pair.b) errors.push(`${where}: pairs[${i}] sides are identical`);
  }
  if (!isEvidenceGrade(contrast.grade)) {
    errors.push(`${where}: invalid grade "${String(contrast.grade)}"`);
  }
  checkRefs(contrast.refs, where, errors);
  return errors;
}
