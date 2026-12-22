// A picture behind a door, by what it is.

import { features, type Folk, FOLK, type Pic, setOf } from "../core/pictures.ts"
import { drawFolk, drawMoleMood, type Mood } from "./folk.ts"
import type { G } from "./pen.ts"
import { drawCap, drawCup, drawKite, drawMoth, drawSnail, drawSock, drawThing, TONES } from "./things.ts"

/** Draw a picture centered at 0,0, within r. */
export function drawPic(g: G, pic: Pic, r: number, mood: Mood = "open"): void {
  const set = setOf(pic.set)
  const { a, b } = features(pic)
  const A = set.a[a] as string
  const B = set.b[b] as string
  const tone = TONES[pic.tone % TONES.length] as (typeof TONES)[number]
  g.save()
  g.scale(r, r)
  if (pic.set === "folk") drawFolk(g, FOLK[pic.i] as Folk, mood)
  else if (pic.set === "hats") drawFolk(g, A as Folk, mood, B)
  else if (pic.set === "moods") drawMoleMood(g, A, B)
  else if (pic.set === "snails") drawSnail(g, A, B, tone)
  else if (pic.set === "moths") drawMoth(g, A, B, tone)
  else if (pic.set === "socks") drawSock(g, A, B, tone)
  else if (pic.set === "caps") drawCap(g, A, B, tone)
  else if (pic.set === "tea") drawCup(g, A, B, tone)
  else if (pic.set === "kites") drawKite(g, A, B, tone)
  else drawThing(g, A)
  g.restore()
}
/** Whether a picture stands at the door itself, or is held up by the hill's host. */
export const stands = (pic: Pic) => pic.set === "folk" || pic.set === "hats" || pic.set === "moods" || pic.set === "snails" || pic.set === "moths"
