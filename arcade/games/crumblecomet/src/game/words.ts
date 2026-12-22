// What is said, and when it is true (seam.test.ts). None names an amount.

import type { Cleared } from "./seam.ts"

type Line = { readonly text: string; readonly when: (c: Cleared) => boolean }
const say = (when: Line["when"], ...texts: string[]): Line[] => texts.map((text) => ({ text, when }))
const never = (c: Cleared) => c.fell === 0 && c.twins === 0
export const LINES: readonly Line[] = [
  ...say(never, "Never dropped it!", "Safe on the hat!", "Not one fell!", "What a catcher!", "Hat magic!", "Steady as dough!", "Under it every time!", "Held it all the way!", "The comet never fell!", "Every catch caught!", "Soft landing, every one!", "The comet stayed up!"),
  ...say((c) => c.chain >= 7, "What a long rally!", "It went on and on!", "A crumb storm!", "One bounce, so many!", "Round and round up there!"),
  ...say((c) => !never(c), "All crumbled!", "Down to crumbs!", "Sky swept clean!", "Eaten up!", "Crumbs everywhere!", "The last one's gone!", "Clear sky!", "Every biscuit, gone!", "You finished it!", "Nothing left but crumbs!", "Crunch, and done!", "Wall's all gone!"),
  ...say((c) => c.fell >= 4, "You kept at it!", "Back up every time!", "You stayed with it!"),
]
/** The oven went cold: what is still so. */
export const COLD: readonly string[] = ["The wall waits for you", "Same wall, fewer biscuits", "The oven needs a rest", "Those crumbs stay down", "Warm it up again?", "It is all as you left it", "What crumbled stays crumbled", "The birds are puffed out", "Back in the oven soon", "The baker saved your place", "Nothing grew back", "Ready when you are"]
export const linesFor = (c: Cleared): string[] => LINES.filter((l) => l.when(c)).map((l) => l.text)
