// A pool drawn as text, for the hand-made levels and the daily puzzle.
//
//     .  sand                     #  rock (not part of the pool)
//     1-7  a tile already there (its material)
//     @  a friend asleep in the sand       $  a friend asleep under a tile
//     *  a coral bud in the sand           %  a bud under a tile
//     X  a hard crust (two clears)         x  a crust (one clear)
//     C  a hard crust with a friend under  c  a crust with a friend under
//     ~  kelp                              o  a pearl in the sand
//
// Friends are named in reading order by the level's `who` list.

import { Board, BUD, PEARL, SLEEPER } from "./board.ts"
import { speciesByKey } from "./creatures.ts"
import { CRUST, GLASS } from "./shapes.ts"

export function parsePool(art: readonly string[], who: readonly string[] = []): Board {
  const h = art.length
  const w = Math.max(...art.map((r) => r.length))
  if (art.some((r) => r.length !== w)) throw new Error(`tidebloom: every row of a pool is ${w} wide`)
  const rock = new Uint16Array(h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (art[y]?.[x] === "#") rock[y] = (rock[y] as number) | (1 << x)
  const b = new Board(w, h, rock)
  let friend = 0
  const nextFriend = () => {
    const key = who[friend]
    friend += 1
    if (!key) throw new Error(`tidebloom: the pool has more sleeping friends than its who list (${who.length})`)
    return speciesByKey(key).id
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = art[y]?.[x] as string
      switch (c) {
        case ".":
        case "#":
          break
        case "@":
          b.setUnder(x, y, SLEEPER, nextFriend())
          break
        case "$":
          b.setTile(x, y, GLASS)
          b.setUnder(x, y, SLEEPER, nextFriend())
          break
        case "*":
          b.setUnder(x, y, BUD)
          break
        case "%":
          b.setTile(x, y, GLASS)
          b.setUnder(x, y, BUD)
          break
        case "X":
          b.setTile(x, y, CRUST, 0, true)
          break
        case "x":
          b.setTile(x, y, CRUST)
          break
        case "C":
          b.setTile(x, y, CRUST, 0, true)
          b.setUnder(x, y, SLEEPER, nextFriend())
          break
        case "c":
          b.setTile(x, y, CRUST)
          b.setUnder(x, y, SLEEPER, nextFriend())
          break
        case "~":
          b.setKelp(x, y)
          break
        case "o":
          b.setUnder(x, y, PEARL)
          break
        default:
          if (c >= "1" && c <= "7") b.setTile(x, y, Number(c))
          else throw new Error(`tidebloom: "${c}" is not a pool mark`)
      }
    }
  }
  if (friend !== who.length) throw new Error(`tidebloom: the who list names ${who.length} friends, the pool holds ${friend}`)
  // Neighbouring tiles of one material are one piece, so they look like one thing.
  const seen = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || b.mat[i] === 0 || b.mat[i] === CRUST) continue
    const mat = b.mat[i]
    const pid = b.nextPid++
    const stack = [i]
    seen[i] = 1
    while (stack.length > 0) {
      const j = stack.pop() as number
      b.pid[j] = pid
      const x = j % w
      const y = (j - x) / w
      for (const [nx, ny] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ] as const) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const k = ny * w + nx
        if (!seen[k] && b.mat[k] === mat) {
          seen[k] = 1
          stack.push(k)
        }
      }
    }
  }
  return b
}
