/**
 * Onboarding profile routing [MT§6]: true beginner / returning / heritage.
 * Two questions detect the heritage profile; the routes themselves are
 * graded config with sources.
 */
import type { EvidenceRef } from "@corpan-beyond/schema";

export type OnboardingProfile = "true-beginner" | "returning" | "heritage";

export interface OnboardingAnswers {
  /** Studied this language before (school, app, lived abroad)? */
  priorStudy: boolean;
  /** Heard or spoken at home in childhood? */
  childhoodExposure: boolean;
  /** Can read it? Separates literacy-first needs within heritage. */
  canRead: boolean;
}

export interface OnboardingRoute {
  profile: OnboardingProfile;
  /** Heritage: receptive phonology is ahead of what tests show. */
  skipAuralOnRamp: boolean;
  /** Heritage: start from literacy, register, late-acquired morphology. */
  literacyAndRegisterFirst: boolean;
  /** Returning: run the savings placement and accelerate relearning. */
  savingsPlacement: boolean;
  refs: EvidenceRef[];
}

const HERITAGE_REFS: EvidenceRef[] = [
  {
    source: "Montrul, Second Language Research (heritage ≠ L2 profiles)",
    note: "T5 review of T3/T4 — heritage speakers ahead in phonology/early structures, behind in literacy-dependent knowledge",
  },
  {
    source: "internal corpus: foundations/multilingualism-transfer.md",
    locator: "§6 heritage learners — skip aural on-ramp; literacy, register, late morphology first",
  },
];

const RETURNING_REFS: EvidenceRef[] = [
  {
    source: "de Bot, Martens & Stoessel 2004",
    note: "T2/T3 savings in FL vocabulary relearning",
  },
  {
    source: "internal corpus: foundations/multilingualism-transfer.md",
    locator: "§6 returning learners — savings-based accelerated relearning placement",
  },
];

export function routeOnboarding(answers: OnboardingAnswers): OnboardingRoute {
  if (answers.childhoodExposure) {
    return {
      profile: "heritage",
      skipAuralOnRamp: true,
      literacyAndRegisterFirst: true,
      // Heritage learners also show savings; relearning placement applies.
      savingsPlacement: true,
      refs: HERITAGE_REFS,
    };
  }
  if (answers.priorStudy) {
    return {
      profile: "returning",
      skipAuralOnRamp: false,
      literacyAndRegisterFirst: false,
      savingsPlacement: true,
      refs: RETURNING_REFS,
    };
  }
  return {
    profile: "true-beginner",
    skipAuralOnRamp: false,
    literacyAndRegisterFirst: false,
    savingsPlacement: false,
    refs: [
      {
        source: "internal corpus: foundations/multilingualism-transfer.md",
        locator: "§6 — three onboarding profiles per target",
      },
    ],
  };
}
