// Looks: what a child can put on or up. Every one is earned by play; points
// buy one sooner, and a problem solved gives the next one. Nothing here makes
// anyone stronger. Prices live in game.json as skus: the host owns them.
//
// `defineWardrobe` is the list and who has what; `Rack` is the shop over it,
// for a seam (../seam) to spend through.

/** What play earns a look by: one measure and how much of it. Left out: every child starts with it. */
export type Earn<M extends string> = { readonly [P in M]: { readonly [Q in P]: number } }[M]
export type Item<Shelf extends string = string, M extends string = string> = {
  readonly shelf: Shelf
  readonly id: string
  readonly name: string
  readonly earn: Earn<M> | null
  /** What the host sells it as; `null` for what every child has, or what is not for sale. */
  readonly sku: string | null
}
export type Look<M extends string> = {
  readonly id: string
  readonly name: string
  readonly earn?: Earn<M>
  /** `null`: earned only, never sold. Left out: "<shelf>-<id>". */
  readonly sku?: string | null
}

export type Wardrobe<S, Shelf extends string = string, M extends string = string> = {
  readonly shelves: readonly Shelf[]
  readonly items: readonly Item<Shelf, M>[]
  /** Every sku the game sells: game.json must declare exactly these. Hold it with a test. */
  readonly skus: readonly string[]
  readonly find: (shelf: Shelf, id: string) => Item<Shelf, M> | null
  /** What there is and what is needed. */
  readonly progress: (save: S, earn: Earn<M>) => [have: number, need: number]
  readonly earned: (save: S, earn: Earn<M> | null) => boolean
  /** Earned, given, or bought (`owned`: the skus the child owns). */
  readonly has: (save: S, item: Item<Shelf, M>, owned: ReadonlySet<string>) => boolean
  /** The next look a problem gives; `null` when all of them are had. */
  readonly nextGift: (save: S, owned: ReadonlySet<string>) => Item<Shelf, M> | null
  /** Everything had now, by key: compare before and after for what is new. */
  readonly keys: (save: S, owned: ReadonlySet<string>) => Set<string>
}

export const itemKey = (item: { readonly shelf: string; readonly id: string }): string => `${item.shelf}:${item.id}`

/** `S` is the game's save. It throws, at once, on a list no child could finish or start from. */
export function defineWardrobe<S extends { readonly gifts: readonly string[] }, M extends string, Shelf extends string>(spec: {
  /** What play is measured by: `{ stars: totalStars, wins: (s) => s.wins }`. */
  readonly measures: Readonly<Record<M, (save: S) => number>>
  /** Each shelf's looks, in the order they stand. */
  readonly shelves: Readonly<Record<Shelf, readonly Look<NoInfer<M>>[]>>
  /** The order a problem gives them in, "shelf:id": the nearest treats first. Looks left out are never given. */
  readonly gifts: readonly string[]
}): Wardrobe<S, Shelf, M> {
  const shelves = Object.keys(spec.shelves) as Shelf[]
  const items = shelves.flatMap((shelf) =>
    spec.shelves[shelf].map((l): Item<Shelf, M> => ({ shelf, id: l.id, name: l.name, earn: l.earn ?? null, sku: l.earn === undefined ? null : l.sku === undefined ? `${shelf}-${l.id}` : l.sku })),
  )
  const byKey = new Map(items.map((i) => [itemKey(i), i]))
  if (byKey.size !== items.length) throw new Error("wardrobe: two looks on one shelf share an id")
  for (const shelf of shelves) if (!items.some((i) => i.shelf === shelf && i.earn === null)) throw new Error(`wardrobe: "${shelf}" has nothing a child starts with`)
  for (const i of items) if (i.earn && !((Object.keys(i.earn)[0] ?? "") in spec.measures)) throw new Error(`wardrobe: ${itemKey(i)} is earned by "${Object.keys(i.earn)[0]}", which nothing measures`)
  for (const key of spec.gifts) if (!byKey.has(key)) throw new Error(`wardrobe: no look is "${key}", so it cannot be given`)

  const progress = (save: S, earn: Earn<M>): [number, number] => {
    const [measure, need] = Object.entries(earn)[0] as [M, number]
    return [spec.measures[measure](save), need]
  }
  const earned = (save: S, earn: Earn<M> | null) => {
    if (earn === null) return true
    const [have, need] = progress(save, earn)
    return have >= need
  }
  const has = (save: S, i: Item<Shelf, M>, owned: ReadonlySet<string>) => earned(save, i.earn) || save.gifts.includes(itemKey(i)) || (i.sku !== null && owned.has(i.sku))
  return {
    shelves,
    items,
    skus: items.flatMap((i) => (i.sku ? [i.sku] : [])),
    find: (shelf, id) => byKey.get(`${shelf}:${id}`) ?? null,
    progress,
    earned,
    has,
    nextGift: (save, owned) => {
      for (const key of spec.gifts) {
        const i = byKey.get(key)
        if (i && !has(save, i, owned)) return i
      }
      return null
    },
    keys: (save, owned) => new Set(items.filter((i) => has(save, i, owned)).map(itemKey)),
  }
}

// ─── The shop ────────────────────────────────────────────────────────────────

/** What the rack needs of a seam. `../seam` has all of it. */
export type Till<S> = {
  save: S
  readonly over: boolean
  readonly balance: number | null
  /** Whether a spend may be offered now at all. */
  readonly canSpend: boolean
  owned(): ReadonlySet<string>
  price(sku: string): number | null
  spend(sku: string): Promise<Bought>
  store(): Promise<void>
}
export type Bought = "bought" | "declined" | "insufficient" | "unavailable"
export type ShopItem<Shelf extends string = string, M extends string = string> = {
  readonly item: Item<Shelf, M>
  readonly have: boolean
  /** The host's price, only where a spend could be offered now. */
  readonly price: number | null
  /** What a tap does: put it on, buy it, or nothing yet (play earns it). */
  readonly action: "wear" | "buy" | null
}

export class Rack<S extends { readonly gifts: string[] } & { [K in Shelf]: string }, Shelf extends string, M extends string> {
  private readonly till: Till<S>
  private readonly wardrobe: Wardrobe<S, Shelf, M>
  constructor(till: Till<S>, wardrobe: Wardrobe<S, Shelf, M>) {
    this.till = till
    this.wardrobe = wardrobe
  }

  has(item: Item<Shelf, M>): boolean {
    return this.wardrobe.has(this.till.save, item, this.till.owned())
  }
  shop(shelf: Shelf): ShopItem<Shelf, M>[] {
    const { balance, canSpend } = this.till
    return this.wardrobe.items
      .filter((i) => i.shelf === shelf)
      .map((item) => {
        const have = this.has(item)
        const price = !have && item.sku !== null && canSpend ? this.till.price(item.sku) : null
        const action = have ? "wear" : price !== null && balance !== null && balance >= price ? "buy" : null
        return { item, have, price, action }
      })
  }
  /** What is on: the child's choice while it is still had, else what every child starts with. */
  wearing(shelf: Shelf): string {
    const id: string = this.till.save[shelf]
    const item = this.wardrobe.find(shelf, id)
    if (item && this.has(item)) return id
    return (this.wardrobe.items.find((i) => i.shelf === shelf && i.earn === null) as Item<Shelf, M>).id
  }
  wear(shelf: Shelf, id: string): boolean {
    const item = this.wardrobe.find(shelf, id)
    if (this.till.over || !item || !this.has(item)) return false
    this.put(shelf, id)
    void this.till.store()
    return true
  }
  /** Through the host, which asks the child first. Bought is put on. `null`: it was not for sale just now. */
  async buy(shelf: Shelf, id: string): Promise<Bought | null> {
    const entry = this.shop(shelf).find((s) => s.item.id === id)
    if (entry?.action !== "buy" || entry.item.sku === null) return null
    const result = await this.till.spend(entry.item.sku)
    if (result === "bought") this.wear(shelf, id)
    return result
  }
  /** A problem solved: the next look, given and put on at once. `null`: every one is had; give something else. */
  gift(): Item<Shelf, M> | null {
    const item = this.wardrobe.nextGift(this.till.save, this.till.owned())
    if (!item) return null
    this.till.save.gifts.push(itemKey(item))
    this.put(item.shelf, item.id)
    void this.till.store()
    return item
  }
  private put(shelf: Shelf, id: string): void {
    ;(this.till.save as Record<Shelf, string>)[shelf] = id
  }
}
