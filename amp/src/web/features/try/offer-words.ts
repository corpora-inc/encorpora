import { VISIT_ANSWERS } from "../../../learning/visit-start";

/*
 * What a visit's result offers, in the words its result and the sign-up
 * after it share (docs/parent-signup.md, "Keeping it"). Each line is a fact
 * of the product, checked where it is kept:
 *
 * - The answers and the start are kept: `POST /api/v1/start/keep` writes the
 *   visit's answers to the new learner, who keeps its start
 *   (`amp_learners.visit_start`), so practice picks up where it ended.
 * - A free account's workbooks are made for one learner at their level, five
 *   of them (`freeAllowance`, src/learning/free-allowance.ts): "infinite"
 *   belongs only to access, so the free list never says it.
 * - The study gives study access: an access gift covering the family and
 *   the adult's own practice, so nothing asks to buy and workbooks have no
 *   limit (docs/research-join.md, "Study access"; src/workbook/routes.ts
 *   `beforeMaking`). A short growth report at the end and records under a
 *   study ID are the study's own terms (src/research/report.ts `pilotPage`,
 *   src/research/join-terms.ts `researchConsent`).
 *
 * No price: the offer is what is free, never a number.
 */

/** A free account. */
export const keepOffer = {
  title: "Keep this starting point",
  items: [
    `These ${VISIT_ANSWERS} answers, kept`,
    "Practice picks up right here",
    "Personalized workbooks, made fresh for this learner",
    "No card needed",
  ],
  action: "Create a free account",
  /** The sign-up's one line of it. */
  free: "Free, no card needed",
} as const;

/** The AMP study (`/research/pilot`). */
export const studyOffer = {
  eyebrow: "Research study",
  title: "Or join the AMP study",
  lede: "Full AMP, free, starting today.",
  items: [
    "Everything in a free account",
    "Infinite, personalized workbooks",
    "A growth report at the end",
  ],
  note: "Practice records go to the study under a study ID, never a name.",
  action: "Join the study",
  /** The sign-up's way to it instead. */
  link: "Or join the AMP study: full AMP, free",
} as const;
