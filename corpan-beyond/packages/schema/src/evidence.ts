/**
 * Evidence grading. Every pedagogical value in Corpán Beyond carries one of
 * these grades plus at least one source reference; validators reject
 * ungraded values. See AGENTS.md "The evidence law".
 */

/** Finding tiers, strongest first:
 * T1 meta-analysis / systematic review
 * T2 randomized controlled trial
 * T3 quasi-experimental
 * T4 observational / correlational
 * T5 theoretical framework or expert consensus
 * T6 industry claim, unverified
 */
export const EVIDENCE_TIERS = ["T1", "T2", "T3", "T4", "T5", "T6"] as const;
export type EvidenceTier = (typeof EVIDENCE_TIERS)[number];

/** Transfer-matrix cell grades:
 * A  direct studies of this ordered language pair
 * B  studies of a close sibling pair or robust family-level evidence
 * C* contrastive-analysis inference, literature likely exists unreviewed
 * C  contrastive-analysis inference only
 */
export const CELL_GRADES = ["A", "B", "C*", "C"] as const;
export type CellGrade = (typeof CELL_GRADES)[number];

export type EvidenceGrade = EvidenceTier | CellGrade;

export interface EvidenceRef {
  /** Citation key, DOI, URL, or internal corpus locator. Never empty. */
  source: string;
  /** Section, page, or table within the source. */
  locator?: string;
  note?: string;
}

/** A value that cannot exist without its grade and sources. */
export interface Graded<T> {
  value: T;
  grade: EvidenceGrade;
  refs: EvidenceRef[];
}

/** Grades whose values may ship as silent defaults. Everything else ships
 * only behind an auditable experiment flag. */
export const DEFAULTABLE_GRADES: ReadonlySet<EvidenceGrade> = new Set([
  "T1",
  "T2",
  "T3",
  "A",
  "B",
]);

export function mayShipAsDefault(grade: EvidenceGrade): boolean {
  return DEFAULTABLE_GRADES.has(grade);
}

export function isEvidenceGrade(value: unknown): value is EvidenceGrade {
  return (
    (EVIDENCE_TIERS as readonly string[]).includes(value as string) ||
    (CELL_GRADES as readonly string[]).includes(value as string)
  );
}
