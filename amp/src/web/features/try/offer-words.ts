import {
  FREE_ONLINE_PROBLEMS,
  TRIAL_WORKBOOKS_MAX,
} from "../../../learning/free-limits";
import { VISIT_ANSWERS } from "../../../learning/visit-start";

/*
 * What a visit's result offers, and what the sign-up after it says of it (docs/parent-signup.md, "Keeping it"). Each line is a fact
 * of the product, checked where it is kept:
 *
 * - The answers and the start are kept: `POST /api/v1/start/keep` writes the
 *   visit's answers to the new learner, who keeps its start
 *   (`amp_learners.visit_start`), so practice picks up where it ended.
 * - A free account's workbooks are made for one learner at their level, five
 *   of them, and 100 problems (`freeAllowance`, src/learning/free-allowance.ts): "infinite"
 *   belongs only to access, so the free list never says it.
 * - The study gives study access: an access gift covering the family and
 *   the adult's own practice, so nothing asks to buy and workbooks have no
 *   limit (docs/research-join.md, "Study access"; src/workbook/routes.ts
 *   `beforeMaking`). A short growth report at the end and records under a
 *   study ID are the study's own terms (src/research/report.ts `pilotPage`,
 *   src/research/join-terms.ts `researchConsent`).
 * - The study has a fixed number of places, each kept by practice. The
 *   study page and the words a person agrees to say so before anyone joins
 *   (`pilotPage.places`, `researchConsent`); the offer here stays the one
 *   line, and never says how many places are open.
 *
 * No price: the offer is what is free, never a number.
 */

/** A free account. */
export const keepOffer = {
  action: "Create a free account",
  /** What it still holds: the visit's own answers count among its problems. */
  free: `${FREE_ONLINE_PROBLEMS - VISIT_ANSWERS} more problems and ${TRIAL_WORKBOOKS_MAX} workbooks, free. No\u00a0card.`,
} as const;

/** The AMP study (`/research/pilot`). */
export const studyOffer = {
  title: "Join the AMP study",
  lede: "Full AMP, free, starting today.",
  /** Under its button at the head of the result. */
  short: "Full AMP, free.",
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
