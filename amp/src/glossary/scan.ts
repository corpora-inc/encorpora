import type { GlossaryLexicon, TermId } from "./types";
import { idiomInsteadOfTerm } from "./senses";

/** Word matching shared by the server linker (every glossary form) and the
 * client (one payload's lexicon). It imports no glossary data, so a client
 * bundle carries only the words its payload sent. */

/** Curly apostrophes read as straight ones, without moving any index. */
export const normalizeForm = (s: string) => s.replace(/’/g, "'");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A letter, digit, apostrophe or hyphen continues a word. */
const WORD = String.raw`[\p{L}\p{N}'-]`;
// "iu" as in the form pattern: case folding can make a mark a letter.
const wordBefore = new RegExp(`${WORD}$`, "iu");

/** Patterns for a set of lowercase forms: longest first, so "unit rate"
 * wins over "rate" at the same position. A word boundary treats hyphens and
 * apostrophes as part of a word, so "negative" is not found in
 * "non-negative". The pattern checks the boundary after a form; `scanForms`
 * checks the one before it (Safari before 16.4 has no lookbehind). */
export function formPattern(forms: Iterable<string>): RegExp[] {
  const sorted = [...new Set([...forms].map(normalizeForm))].sort(
    (a, b) => b.length - a.length || (a < b ? -1 : 1),
  );
  // V8 slows sharply on the full dictionary (over 20,000 characters).
  // Keep each expression small. A payload's own lexicon usually fits in one.
  const patterns: RegExp[] = [];
  const compile = (source: string) =>
    new RegExp(`(?:${source})(?!${WORD})`, "giu");
  let alternatives = "";
  for (const form of sorted) {
    const literal = escape(form);
    if (alternatives && alternatives.length + literal.length + 1 > 8192) {
      patterns.push(compile(alternatives));
      alternatives = "";
    }
    alternatives += (alternatives ? "|" : "") + literal;
  }
  if (alternatives) patterns.push(compile(alternatives));
  return patterns;
}

/** Every form the pattern finds in one prose run (no formulas), in order,
 * lowercased. */
export function scanForms(
  prose: string,
  patterns: readonly RegExp[],
): { start: number; end: number; form: string }[] {
  // A prose run that starts with a hyphen continues a formula ("$y$-intercept"):
  // the hyphen there is a boundary.
  const text = normalizeForm(prose).replace(/^-/, " ");
  const found: { start: number; end: number; form: string }[] = [];
  // Merge left to right. At the same position the first pattern wins
  // because the forms were sorted by length before splitting. Retain later
  // matches so each expression scans the prose only as far as necessary.
  const pending = patterns.map((pattern) => {
    pattern.lastIndex = 0;
    return pattern.exec(text);
  });
  let at = 0;
  for (;;) {
    let match: RegExpExecArray | null = null;
    for (const [i, pattern] of patterns.entries()) {
      let candidate = pending[i];
      if (candidate && candidate.index < at) {
        pattern.lastIndex = at;
        candidate = pending[i] = pattern.exec(text);
      }
      if (candidate && (!match || candidate.index < match.index))
        match = candidate;
    }
    if (!match) break;
    const start = match.index;
    const next = start + (text.codePointAt(start)! > 0xffff ? 2 : 1);
    // Inside a word: retry from the next character, where a shorter form
    // ("rate" in "sunit rate") can still begin.
    if (wordBefore.test(text.slice(Math.max(0, start - 2), start))) {
      at = next;
      continue;
    }
    const end = start + match[0].length;
    at = end === start ? next : end;
    found.push({ start, end, form: match[0].toLowerCase() });
  }
  return found;
}

export type ProsePiece = { text: string; id?: TermId };

const patterns = new WeakMap<GlossaryLexicon, RegExp[]>();
/** One prose run split into plain text and terms, as the server's linker
 * would split it. The lexicon names every form the server's linker matched
 * in this payload's texts, with the entry it means or null for an ordinary
 * word, so matching only those forms reproduces its result exactly. */
export function linkProse(
  prose: string,
  lexicon: GlossaryLexicon,
): ProsePiece[] {
  let pattern = patterns.get(lexicon);
  if (!pattern) {
    pattern = formPattern(Object.keys(lexicon));
    patterns.set(lexicon, pattern);
  }
  const out: ProsePiece[] = [];
  let at = 0;
  for (const { start, end, form } of scanForms(prose, pattern)) {
    const id = lexicon[form];
    if (!id || idiomInsteadOfTerm(prose, start, end, form)) continue;
    if (start > at) out.push({ text: prose.slice(at, start) });
    out.push({ text: prose.slice(start, end), id });
    at = end;
  }
  if (at < prose.length) out.push({ text: prose.slice(at) });
  return out;
}
