// How many in a hundred a younger child finishes at least, level by level through
// the gardens: one who sees two swaps and thinks of the goal every other time.
// The levels were made harder for no thought at all once, and it fell on this child.
// In the first sixteen levels it is half at least: about two tries, with the swaps a loss adds.
// Used by tools/budgets.ts and the tests, and never by the game.
export const LEAST: readonly number[] = [76, 69, 58, 63, 59, 79, 52, 50, 55, 50, 50, 55, 60, 52, 50, 51, 43, 37, 30, 53, 42, 50, 56, 33, 56, 53, 65, 63, 43, 69, 59, 53, 53, 46, 37, 34, 42, 39, 31, 44, 54, 47, 47, 53, 58, 54, 58, 60, 44, 44, 46, 46, 41, 25, 27, 36, 26, 29, 40, 36, 34, 50, 40, 51, 50, 40, 62, 28, 59, 36, 34, 27, 45, 60, 33, 22, 62, 51, 50, 51]
/** Under the skies: what the same child has in the gardens on the whole. */
export const LEAST_BEYOND = 44
