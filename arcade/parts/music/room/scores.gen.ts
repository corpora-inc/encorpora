// Stands in for the list of every score, which `bin/serve.ts` and the build make from the directories.
import type { ScoreSpec } from "../score.ts"

/** `of`: the game, or the name of a demonstration; and which, where it has several. */
export const SCORES: readonly { readonly of: string; readonly score: ScoreSpec }[] = []
