/**
 * The arcade's upgrade cards.
 *
 * A picture, a name, one plain change and how many times it was taken. Fewer
 * and bigger than Dynawalla's: a child stops to choose about four times a
 * minute at the start and less often after, and every choice is felt.
 *
 * `tag` is the card's promise: `deck.test.ts` reads the words, takes the card
 * in the real game, and measures. A percentage multiplies what there is now;
 * a plain number adds.
 */
import { type Build, type Card, CONSTANT, makeWeapon, MAX_WEAPONS, PASSIVE_HUE, WEAPON_BLURB, WEAPON_HUE, type Weapon, type WeaponKey } from "./loadout.ts"
import { MAX_ARMOR } from "./damage.ts"

export type Icon = WeaponKey | "stronger" | "faster" | "wider" | "life" | "fins" | "pull" | "luck" | "mend" | "shell" | "gems" | "rest"

export type DeckCard = Card & {
  readonly icon: Icon
  /** A small badge on a weapon's picture: which way it grows. */
  readonly badge: "more" | "stronger" | "faster" | "wider" | "new" | null
  readonly rank: number
  readonly max: number
}

export type Ranks = Map<string, number>

const NOUN: Record<WeaponKey, readonly [one: string, many: string]> = {
  splinter: ["SHARD", "SHARDS"], halo: ["BLADE", "BLADES"], arc: ["JUMP", "JUMPS"], pulse: ["RING", "RINGS"],
  swarm: ["MOTE", "MOTES"], lance: ["BEAM", "BEAMS"], spore: ["POD", "PODS"], comet: ["COMET", "COMETS"],
  wake: ["GLOW", "GLOWS"], splash: ["DROP", "DROPS"], chime: ["RING", "RINGS"],
}
/** How many more one card adds; none for the ones that come one at a time. */
const MORE: Partial<Record<WeaponKey, number>> = { splinter: 2, halo: 1, arc: 2, swarm: 2, lance: 1, spore: 1, comet: 1, splash: 3 }

/** Minutes of the dive's clock before each can turn up. The rest must be earned first. */
const FROM: Record<WeaponKey, number> = {
  splinter: 0, halo: 0, arc: 0, pulse: 0.5, swarm: 0.8, spore: 1.4, lance: 2, comet: 0, wake: 0, splash: 0, chime: 0,
}
const EARNED_FIRST: readonly WeaponKey[] = ["comet", "wake", "splash", "chime"]

/** Experience for the next level in the arcade: the first comes in seconds, then they spread out. */
export function deckXp(level: number): number {
  return level <= 1 ? 8 : Math.round(8 + level * 6 + level * level * 0.7)
}

type Offer = { readonly weight: number; readonly card: DeckCard }

export function deal(
  build: Build, ranks: Ranks, rng: () => number, n: number, minutes: number,
  options: { readonly earned?: readonly WeaponKey[]; readonly rare?: boolean } = {},
): DeckCard[] {
  const s = build.stats
  const offers: Offer[] = []
  const add = (
    weight: number, id: string, max: number, card: Pick<DeckCard, "title" | "tag" | "icon" | "badge" | "hue"> & { head?: string; kind?: Card["kind"]; before?: string },
    apply: () => void,
  ) => {
    const rank = ranks.get(id) ?? 0
    if (rank >= max) return
    offers.push({
      weight,
      card: {
        kind: "passive", before: "", head: "", after: "", sub: "", rarity: 1, ...card, id, rank, max,
        apply: () => {
          ranks.set(id, rank + 1)
          apply()
        },
      },
    })
  }

  for (const w of build.weapons) {
    const hue = WEAPON_HUE[w.key]
    const up = (kind: string, weight: number, max: number, badge: DeckCard["badge"], tag: string, apply: (w: Weapon) => void) =>
      add(weight, `${w.key}-${kind}`, max, { title: w.name, tag, icon: w.key, badge, hue, kind: "weapon-up" }, () => { apply(w); w.level++ })
    const more = MORE[w.key]
    if (more) up("more", 26, 4, "more", `+${more} ${NOUN[w.key][more === 1 ? 0 : 1]}`, () => { w.count += more })
    up("stronger", 26, 6, "stronger", "+50% STRONGER", () => { w.dmg *= 1.5 })
    if (w.cdMs > 0 && !CONSTANT.has(w.key)) up("faster", 16, 4, "faster", "+25% FASTER", () => { w.cdMs /= 1.25 })
    if (w.radius > 0 && w.key !== "wake") up("wider", 13, 3, "wider", "+30% WIDER", () => { w.radius *= 1.3 })
  }

  if (build.weapons.length < MAX_WEAPONS) {
    for (const key of Object.keys(FROM) as WeaponKey[]) {
      if (build.has(key) || minutes < FROM[key]) continue
      if (EARNED_FIRST.includes(key) && !options.earned?.includes(key)) continue
      const w = makeWeapon(key)
      add(EARNED_FIRST.includes(key) ? 60 : 44, `new-${key}`, 1, {
        title: w.name, tag: "NEW LIGHT", icon: key, badge: "new", hue: WEAPON_HUE[key], kind: "weapon-new", before: WEAPON_BLURB[key],
      }, () => { build.weapons.push(w) })
    }
  }

  const all = (weight: number, id: string, max: number, title: string, tag: string, icon: Icon, apply: () => void) =>
    add(weight, id, max, { title, tag, icon, badge: null, hue: PASSIVE_HUE }, apply)
  all(24, "p-dmg", 8, "BRIGHTER", "+25% STRONGER", "stronger", () => { s.dmgPct *= 1.25 })
  all(18, "p-rate", 6, "QUICKER", "+20% FASTER", "faster", () => { s.ratePct *= 1.2 })
  // Only with a light that has a width to grow.
  if (build.weapons.some((w) => w.radius > 0)) all(14, "p-area", 5, "BIGGER", "+20% WIDER", "wider", () => { s.areaPct *= 1.2 })
  all(20, "p-hp", 8, "BIG HEART", "+40 LIFE", "life", () => { s.maxHp += 40; s.hp += 40 })
  all(13, "p-speed", 5, "FINS", "+10% SWIMMING", "fins", () => { s.speed *= 1.1 })
  all(12, "p-magnet", 4, "PULL", "+40% PULL", "pull", () => { s.magnet *= 1.4 })
  all(12, "p-luck", 5, "LUCKY", "+10% LUCK", "luck", () => { s.critPct += 10 })
  all(15, "p-mend", 5, "MENDING", "+6 HEALING", "mend", () => { s.regenPer10s += 6 })
  if (s.armor < MAX_ARMOR) all(16, "p-shell", 5, "SHELL", "−12% HURT", "shell", () => { s.armor = 100 - (100 - s.armor) * 0.88 })
  all(9, "p-xp", 4, "SPARKLE", "+25% GEM LIGHT", "gems", () => { s.xpPct *= 1.25 })
  if (s.hp < s.maxHp * 0.65) all(26, "rest", 99, "A REST", "ALL LIFE BACK", "rest", () => { s.hp = s.maxHp })

  const pool = offers.filter((o) => !options.rare || o.card.kind === "weapon-new" || o.card.badge === "stronger" || o.card.badge === "more")
  const out: DeckCard[] = []
  while (out.length < n && pool.length > 0) {
    let r = rng() * pool.reduce((a, o) => a + o.weight, 0)
    let i = 0
    while (i < pool.length - 1 && (r -= (pool[i] as Offer).weight) > 0) i++
    const [took] = pool.splice(i, 1)
    if (!took) break
    out.push(took.card)
    // Not three cards for one weapon: a choice is between different things.
    if (took.card.kind === "weapon-up") {
      const same = out.filter((c) => c.icon === took.card.icon).length
      if (same >= 2) for (let k = pool.length - 1; k >= 0; k--) if ((pool[k] as Offer).card.icon === took.card.icon) pool.splice(k, 1)
    }
  }
  // Every upgrade taken to its end: more light, for as long as the dive lasts.
  while (out.length < n) {
    const k = out.length
    out.push({
      id: `more-${k}`, kind: "passive", title: ["BRIGHTER", "BIG HEART", "QUICKER"][k % 3] as string, tag: ["+10% STRONGER", "+20 LIFE", "+5% FASTER"][k % 3] as string,
      before: "", after: "", head: "", sub: "", rarity: 1, hue: PASSIVE_HUE, icon: (["stronger", "life", "faster"] as const)[k % 3] as Icon, badge: null, rank: 0, max: 0,
      apply: [() => { s.dmgPct *= 1.1 }, () => { s.maxHp += 20; s.hp += 20 }, () => { s.ratePct *= 1.05 }][k % 3] as () => void,
    })
  }
  return out
}

/** What a sealed cache gives: a new light where there is room for one, or the best card twice over. */
export function treasure(build: Build, ranks: Ranks, rng: () => number, minutes: number, earned: readonly WeaponKey[]): DeckCard {
  const [card] = deal(build, ranks, rng, 1, Math.max(3, minutes), { earned, rare: true })
  const one = card as DeckCard
  if (one.kind !== "weapon-up") return one
  const w = build.has(one.icon as WeaponKey)
  if (!w) return one
  return { ...one, tag: "TWICE AS STRONG", badge: "stronger", apply: () => { w.dmg *= 2; w.level++ } }
}
