/**
 * The words of the market's one way back to practice: the reward variable
 * `copy.backToPractice` (variables.ts) and the page's check of the state
 * (web/features/market/api.ts) read this one list. Kept apart from the
 * registry so the page carries the words and nothing else of it.
 */
export const backToPracticeWords = [
  "Earn more",
  "Back to earning",
  "Save time",
] as const;
export type BackToPracticeWords = (typeof backToPracticeWords)[number];
