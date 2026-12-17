/**
 * The learner profile: the runtime input to personalization. Mirrors the
 * Corpán stack model — languages[0] is the native/UI language, the rest are
 * known or being learned — extended with the fields transfer research needs.
 */

/** Lowercase BCP-47 primary subtag, optionally with region or script
 * (e.g. "es", "pt-br", "sr-latn"). */
export type LanguageCode = string;

export const CEFR_LEVELS = ["A0", "A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const RECENCY = ["active", "recent", "dormant"] as const;
/** active: used regularly now; recent: used within ~2 years; dormant: longer. */
export type Recency = (typeof RECENCY)[number];

export interface KnownLanguage {
  code: LanguageCode;
  proficiency: CefrLevel;
  recency: Recency;
  /** Grew up hearing/speaking it at home. Heritage languages weigh high as
   * sound and high-frequency-vocabulary donors even at low measured
   * proficiency; they also get their own placement path. */
  heritage?: boolean;
}

export interface LearnerProfile {
  /** The native / UI language (Corpán stack languages[0]). */
  native: LanguageCode;
  /** Every other language the learner knows, any proficiency. */
  known: KnownLanguage[];
  /** The language currently being learned in this session. */
  target: LanguageCode;
}
