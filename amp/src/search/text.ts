/**
 * Search's word rules, shared by the API's index (lexical.ts) and the open
 * library's index and its browser search (library/search/): folding,
 * stopwords, a plurals-only stemmer and standards codes kept whole. No
 * imports, so the library's search script carries only these lines.
 */

/** Lowercase, without accents. */
export const fold = (text: string) =>
  text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const stopwords = new Set(
  (
    "a an the and or of to in on for with by at from is are be been was were " +
    "how do does did i me my what which who why when where it its this that " +
    "these those can could you your we our us about into as if then than so " +
    "not no yes find learn help need want please show way get some any there " +
    "here should would will just like"
  ).split(" "),
);

/** Words whose final "s" is not a plural: "times" (multiply) is not more
 * than one "time" (clocks). */
const notPlural = new Set(["times"]);

/** A light English stemmer: plurals only, the same on both sides. */
export function stem(word: string) {
  if (word.length <= 3 || /\d/.test(word) || notPlural.has(word)) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s") && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}

/** A standards code typed or stored whole: `4.NF.B.3`, `HSA.REI.B.4`. */
export const CODE = /^[a-z0-9]+(?:\.[a-z0-9-]+)+$/;

/** Words of free text, folded. */
export const words = (text: string) =>
  fold(text)
    .split(/[^a-z0-9.]+/)
    .flatMap((token) =>
      CODE.test(token) ? [token] : token.split(".").filter(Boolean),
    );

/** Text as it is said: its words in order, folded, a space between. An
 * apostrophe joins ("don't" is "dont"), as many people type it. */
export const saidWords = (text: string) =>
  fold(text)
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A query word or a document word as the index stores it, or null when it
 * carries no meaning for search. */
export function term(word: string): string | null {
  if (!word || stopwords.has(word)) return null;
  return CODE.test(word) ? word : stem(word);
}

