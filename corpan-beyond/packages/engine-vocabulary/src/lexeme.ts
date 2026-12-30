/**
 * A lexeme as E12 selects it: identity, frequency, and the relations that
 * cognate-aware selection and the never-batch rule need. Content packs
 * supply these; evidence grades ride on pack data, not on this shape.
 */
import type { LanguageCode } from "@corpan-beyond/schema";

export interface Lexeme {
  id: string;
  lemma: string;
  /** 1 = most frequent. Frequency order is the selection backbone. */
  frequencyRank: number;
  /** Confusable-set ids this lexeme belongs to: semantic cluster,
   * same-root forms, same-radical characters, false-friend pairs. The
   * never-batch rule (T1) keeps set-mates out of one introduction batch. */
  confusableSets?: readonly string[];
  /** Donor languages this lexeme is cognate with (pack-supplied fact). */
  cognateWith?: readonly LanguageCode[];
}
