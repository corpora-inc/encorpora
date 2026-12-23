// The cove: one dive, from sunny water at the top to the moonlit bottom, with
// every friend a child has freed swimming in its own depth and the treasures
// the tide has brought standing on the ledges. The friends are real buttons
// over a painted sea; each swims in its own time (CSS), so nothing here is
// drawn again while the child looks.

import { friendOf, GLOW, SPECIES, type Species } from "../core/creatures.ts"
import { WORLDS } from "../core/levels.ts"
import { TREASURES, treasuresAt } from "../core/treasures.ts"
import { friendsFreed, type SaveData } from "../save.ts"
import { drawCreature } from "./creatures-art.ts"
import { h, icon } from "./dom.ts"
import { drawKelp } from "./scenery.ts"
import { SCENERY } from "./skins.ts"
import { drawTreasure } from "./treasures-art.ts"

const DEPTHS = ["shallows", "garden", "bay", "kelp"] as const

/** The sea itself, w × h CSS pixels: four depths that run into each other, each with its ledge. */
function paintSea(c: HTMLCanvasElement, w: number, hh: number, save: SaveData): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  c.width = Math.max(1, Math.round(w * dpr))
  c.height = Math.max(1, Math.round(hh * dpr))
  const g = c.getContext("2d")
  if (!g) return
  g.scale(dpr, dpr)
  const water = g.createLinearGradient(0, 0, 0, hh)
  DEPTHS.forEach((look, i) => {
    water.addColorStop(i / 4 + 0.02, SCENERY[look].water[i === 0 ? 0 : 1])
    water.addColorStop((i + 1) / 4 - 0.02, SCENERY[look].water[i === 3 ? 2 : 1])
  })
  g.fillStyle = water
  g.fillRect(0, 0, w, hh)
  // Light from the surface, gone by the third depth.
  for (let k = 0; k < 6; k++) {
    const x = w * (0.04 + k * 0.18)
    const ray = g.createLinearGradient(0, 0, 0, hh * 0.62)
    ray.addColorStop(0, "rgba(255, 255, 230, 0.3)")
    ray.addColorStop(1, "rgba(255, 255, 230, 0)")
    g.fillStyle = ray
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + w * 0.05, 0)
    g.lineTo(x + w * (0.14 + (k % 3) * 0.03), hh * 0.62)
    g.lineTo(x + w * 0.03, hh * 0.62)
    g.fill()
  }
  const band = hh / 4
  const have = new Set(treasuresAt(friendsFreed(save)).map((t) => t.key))
  // The next to wash in shows already, faint, where it will stand.
  const coming = TREASURES.find((t) => !have.has(t.key))
  DEPTHS.forEach((look, i) => {
    const s = SCENERY[look]
    const base = band * (i + 1)
    const lip = band * 0.2
    // A ledge of sand, higher to one side and then the other.
    g.fillStyle = s.floor
    g.globalAlpha = i === 3 ? 1 : 0.85
    g.beginPath()
    g.moveTo(0, base)
    for (let x = 0; x <= w + 1; x += w / 16) g.lineTo(x, base - lip * (0.75 + 0.3 * Math.sin(x / (w / 5) + i * 2)))
    g.lineTo(w, base)
    g.fill()
    g.globalAlpha = 1
    // Something growing at each end.
    for (const [k, x] of [0.03, 0.97].entries()) {
      const c2 = band * 0.42
      if (i === 3 || i === 0) drawKelp(g, w * x - c2 / 2, base - lip * 0.7 - c2, c2, k ? 0.05 : -0.05)
      else {
        g.fillStyle = i === 1 ? (k ? s.deco : s.deco2) : s.deco
        for (let b = 0; b < 3; b++) {
          g.beginPath()
          g.ellipse(w * x + (b - 1) * c2 * 0.32, base - lip * 0.8 - (b % 2) * c2 * 0.12, c2 * 0.26, c2 * (i === 1 ? 0.34 : 0.2), 0, 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    const here = TREASURES.filter((t) => t.world === i)
    here.forEach((t, k) => {
      if (!have.has(t.key) && t !== coming) return
      g.globalAlpha = t === coming ? 0.28 : 1
      drawTreasure(g, t.key, w * (0.13 + (k * 0.74) / (here.length - 1)), base - lip * 0.42, Math.min(band * 0.17, w * 0.05), k * 1.7)
    })
    g.globalAlpha = 1
  })
  // Motes.
  for (let k = 0; k < 60; k++) {
    g.fillStyle = `rgba(255,255,255,${0.12 + (k % 5) * 0.05})`
    g.beginPath()
    g.arc(((k * 0.618) % 1) * w, ((k * 0.377) % 1) * hh, 1 + (k % 3) * 0.6, 0, Math.PI * 2)
    g.fill()
  }
}

/** The scene, and a way to paint it again when the frame changes size. */
export function coveScene(save: SaveData, open: (sp: Species) => void): HTMLElement {
  const sea = h("canvas", { class: "cove-sea", attrs: { "aria-hidden": "true" } })
  const friend = (sp: Species, at: number) => {
    const n = save.cove[sp.id] ?? 0
    const shimmer = (save.glow[sp.id] ?? 0) > 0
    const art = icon(72, (g, s) => {
      if (n > 0) drawCreature(g, shimmer ? (friendOf(sp.id + GLOW) as Species) : sp, s / 2, s / 2 + s * 0.02, s * (shimmer ? 0.33 : 0.4), "happy", 0.4)
      else {
        // Not found yet: a pale shape of it, asleep somewhere in its world.
        g.globalAlpha = 0.3
        g.filter = "brightness(0) invert(1)"
        drawCreature(g, sp, s / 2, s / 2 + s * 0.02, s * 0.34, "sleep")
      }
    }, "portrait")
    const button = h(
      "button",
      {
        class: `friend${n > 0 ? " found" : ""}${shimmer ? " shimmer" : ""}`,
        label: n > 0 ? `${sp.name}, freed ${n}${shimmer ? ", shimmering found" : ""}` : `A friend not found yet, in ${WORLDS[sp.world]?.name ?? ""}`,
        on: () => open(sp),
        attrs: { "data-friend": String(sp.id), style: `--k:${(sp.id * 7) % 10};--dy:${[0, 1, 0.3, 0.9, 0.15, 0.7][at] ?? 0}` },
      },
      art,
    )
    return button
  }
  const bands = DEPTHS.map((look, i) => h("div", { class: `cove-band ${look}` }, ...SPECIES.filter((s) => s.world === i).map(friend)))
  const scene = h("div", { class: "cove-scene" }, sea, ...bands)
  new ResizeObserver(() => {
    if (sea.clientWidth > 0) paintSea(sea, sea.clientWidth, sea.clientHeight, save)
  }).observe(scene)
  return scene
}
