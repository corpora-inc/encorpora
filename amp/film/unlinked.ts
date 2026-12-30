/**
 * Problem types a film must not be served to, by film. A skill's film is linked to every type of the skill without a
 * film of its own, and some of those ask for something else: `round-to-hundred` says "look only at the tens digit",
 * which gives a wrong answer to the nearest ten. No film is better than the wrong one. The film stays linked
 * everywhere else, and a film made for the type is linked as usual; then its row here can go.
 */
export const UNLINKED: Readonly<Record<string, readonly string[]>> = {
  // To the nearest ten the ones digit decides.
  "round-to-hundred": ["round-to-ten"],
  // The film goes from the larger unit to the smaller and multiplies; this type goes the other way and divides.
  "unit-rename-larger--su": ["unit-rename-larger"],
  // Counting coins and bills says nothing of income, saving, expenses or credit.
  "compare-money-sets--sc": ["early-money-decisions", "fixed-variable-expense-table", "staar-money-vocabulary"],
  // Faces of solids, not which two flat figures match.
  "solid-bottom-face-shape--ss": ["congruent-figure-pair"],
  // Decimal place value, not a salary over years of work.
  "multidigit-decimal-quotient--sm": ["lifetime-income-salary"],
  // Start and rate of a line, not what a loan costs in all.
  "linear-initial-value-meaning--sk": ["loan-total-cost"],
  // Two lines crossing on a graph, not elimination in three unknowns.
  "system-intersection-reason--sg": ["gauss-3x3-solve"],
  // Mean and median; no stem-and-leaf plot.
  "measure-meaning-choice--sm": ["stem-leaf-match-select"],
};
