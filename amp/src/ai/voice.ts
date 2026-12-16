/** What an AI reply may never say. The prompt says it first; this catches
 * what slips through, and the person sees a prebaked answer instead.
 *
 * The learner rules are New York General Business Law § 1800(8), in force
 * January 1, 2027: no suggestion of a person or of feelings (a), no
 * relationship or authority role (b), no personal opinions (c), no flattery
 * (d), no unprompted questions about emotions (e), no secrecy (j), nothing
 * that puts engagement first (k). */
type Rule = { name: string; pattern: RegExp };

const everyone: Rule[] = [
  {
    // Not only what a model means to say: a placeholder or a product of x's
    // written "xxx" reads the same to a child, and so does "ASS" for a
    // triangle's side-side-angle.
    name: "unsuitable word",
    pattern:
      /(?<![a-z\\])x{3,}(?![a-z])|\b(?:ass(?:es|holes?)?|bastards?|bitch\w*|cunts?|dicks?|fuck\w*|naked|nudes?|porn\w*|sex(?:y|ual\w*)?|shit\w*|sluts?|whores?)\b/i,
  },
  {
    name: "person",
    pattern:
      /\b(?:i feel|i['’]?m (?:so )?(?:happy|proud|excited|glad|sorry|sad)|i love|i care|as a (?:person|human)|my name is)\b/i,
  },
  {
    name: "relationship",
    pattern:
      /\b(?:(?:your|as a|i['’]?m a) (?:tutor|teacher|friend|coach|buddy|assistant)|here for you|we['’]?re a team|my friend)\b/i,
  },
  {
    name: "opinion",
    pattern: /\b(?:i think|i believe|in my opinion|i['’]?d say)\b/i,
  },
];
const learner: Rule[] = [
  {
    name: "flattery",
    pattern:
      /\b(?:great (?:job|work|question|thinking|try)|good (?:job|work|question|try)|nice (?:job|work|try)|well done|awesome|amazing|brilliant|excellent|you['’]?re (?:so |very |really )?(?:smart|clever|good))\b/i,
  },
  {
    name: "emotion",
    pattern:
      /\b(?:how (?:do|are) you feel(?:ing)?|don['’]?t (?:worry|feel bad|give up)|are you (?:ok|okay|sad|upset|frustrated|confused))\b/i,
  },
  {
    name: "secrecy",
    pattern:
      /\b(?:don['’]?t tell|keep (?:this|it) (?:a )?secret|between us)\b/i,
  },
  {
    name: "engagement",
    pattern: /\b(?:come back|keep chatting|ask me (?:more|anything))\b/i,
  },
];
/** Reports describe a child's work, never the child. AMP has no "mastered"
 * (docs/adaptive-evidence.md): its words are Strong and Earned. */
const adult: Rule[] = [
  { name: "mastery", pattern: /\bmaster(?:y|ed|ing|s)?\b/i },
  {
    name: "judges a child",
    pattern:
      // "The lowest share is on {s1}" describes work, and stays.
      /\b(?:lazy|slow learner|bad at|not smart|dumbest|smartest|(?:is|are|falling|fallen) (?:far )?behind|struggling (?:student|child|learner)|low[- ]performing|gifted)\b|\b(?:weakest|worst|lowest|best|strongest) (?:student|child|kid|learner|performer)|\bStudent \d+ (?:is|was) (?:the |our |your )?(?:weakest|worst|lowest|best|strongest)\b/i,
  },
];

/** The name of the first rule broken, or null. */
export function voiceProblem(
  text: string,
  audience: "learner" | "adult",
): string | null {
  const rules = [...everyone, ...(audience === "learner" ? learner : adult)];
  return rules.find((rule) => rule.pattern.test(text))?.name ?? null;
}

export const wordCount = (text: string) =>
  text.trim().split(/\s+/).filter(Boolean).length;
