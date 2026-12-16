/**
 * What a visitor keeps in this browser that a public page can show on its
 * first screen: the static-paint gate (web/static-paint-gate.ts) paints a
 * page's static copy only for a browser holding none of them (docs/seo.md,
 * "First paint"). The modules that own them take their names from here, so
 * a rename moves both. No imports.
 */

/** A visit's answers before an account (features/try/visit-store.ts): the
 * comparisons' "Try it free" becomes "Pick up where you left off". */
export const VISIT_SLOT = "amp.visit.v1";
/** A school's study application as written so far (features/study/draft.ts),
 * in `/schools/study`'s fields. */
export const STUDY_DRAFT_SLOT = "amp.study-application";
/** The pilot study's application, between sending it and agreeing
 * (features/research/join-draft.ts), in `/research/pilot`'s card. */
export const RESEARCH_JOIN_SLOT = "amp.research-join.v1";
/** A Stripe return kept across a sign-in (purchase-return.ts): the first
 * navigation after it can open its confirmation. Session storage. */
export const PURCHASE_RETURN_SLOT = "amp.purchase-return.v1";

export const PAGE_STATE_SLOTS = [
  VISIT_SLOT,
  STUDY_DRAFT_SLOT,
  RESEARCH_JOIN_SLOT,
  PURCHASE_RETURN_SLOT,
] as const;
