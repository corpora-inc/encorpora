import { ungroupThousands } from "./thousands";

/** Words that ask for one written form. A mixed number is another form, so
 * there it is sent back to be rewritten, never graded. */
const oneForm =
  /\bimproper\b|\bas a decimal\b|\b(?:what|which|that) decimal\b|\bsimplest form\b|^\s*simplify\b|\bnearest (?:tenth|hundredth|thousandth|cent|whole|integer)|\bround(?:ed|ing)?\b(?= to\b|\?)|\bexact fraction or integer\b|\b(?:write|enter|give)\b[^.]*\bas a fraction\b(?!,)/i;

type Asked = {
  prompt: string;
  response: { kind: string; label?: string };
};
/** The letter an answer field asks for ("Value of $x$"), if it names one. */
const askedLetter = (label = "") =>
  /^(?:(?:exact )?value of )?\$?([a-z])\$?$/i.exec(label.trim())?.[1] ?? null;

/** A typed number without the two ways of writing around it that change
 * nothing: a leading "x =" and a whole number beside its fraction. "x = 3"
 * is 3 where x is asked, and "-2 3/5" is -13/5 (the sign belongs to the whole
 * mixed number). Anything else comes back unchanged. Without `asked` (the
 * input, before a request) any letter and any mixed number may pass on; the
 * server, which knows the problem, has the last word. */
export function plainEntry(
  input: string,
  asked?: Asked,
  policy?: "sat-spr",
): string {
  let s = input.trim().replaceAll("−", "-");
  const named = /^([A-Za-z])\s*=\s*([^=]+)$/.exec(s);
  if (named) {
    if (asked && askedLetter(asked.response.label) !== named[1]) return input;
    s = named[2]!;
  }
  const mixed = /^([+-]?)([1-9]\d{0,8})\s+(\d{1,9})\s*\/\s*(\d{1,9})$/.exec(s);
  if (mixed) {
    const [whole, n, d] = mixed.slice(2).map(Number) as [
      number,
      number,
      number,
    ];
    // The SAT's own entry rules take no mixed numbers (sat-spr-entry.ts).
    const refused =
      policy === "sat-spr" ||
      (asked &&
        (oneForm.test(asked.prompt) ||
          /^decimal\b/i.test(asked.response.label ?? "")));
    if (refused || n === 0 || n >= d) return input;
    return `${mixed[1]}${BigInt(whole) * BigInt(d) + BigInt(n)}/${d}`;
  }
  return named ? s : input;
}

/** Mirrors the server's accepted answer forms (engine.normalizeAnswer) so a
 * malformed answer is caught at the input before any request is made. `asked`
 * is the problem on screen: "y = 3" where x is asked is caught here too. */
export function acceptedAnswer(input: string, asked?: Asked): boolean {
  const s = ungroupThousands(plainEntry(input, asked))
    .trim()
    .replaceAll("−", "-")
    .replace(/^([+-]?)\./, "$10.");
  const fraction = /^[+-]?\d{1,18}\s*\/\s*([+-]?\d{1,18})$/.exec(s);
  if (fraction) return BigInt(fraction[1]!) !== 0n;
  return /^[+-]?\d{1,18}(?:\.\d{1,18})?$/.test(s);
}
