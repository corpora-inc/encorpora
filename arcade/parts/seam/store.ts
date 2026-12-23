// The save's way to the host and back. Rules this keeps:
//
//   * Nothing is stored before the load resolves: an empty save never lands
//     on a full one.
//   * There is one way a save from the host joins the one in hand, for the
//     first load and for a newer save from another device: `reconcile`.
//   * The revision never goes down. A stale store merges the newer save (from
//     another device) and tries again.
//   * A load that fails opens play, and is tried again: until one has
//     succeeded the child's own save is not known (`known`), and nothing may
//     be sold on the strength of it.
//   * Changes made while one store is on its way go in the next, whether that
//     one was kept or not.
//   * An ordinary change that is not kept waits for the next one. A purchase
//     the host keeps no record of (`owe`) is tried until it is kept.

import type { Arcade, Json } from "../../kit/src/index.ts"
import { reconcile, type SaveKind } from "../save/index.ts"

const KEEP_WAITS_MS = [500, 1000, 2000, 4000, 8000, 15000]
/** Tries to load again after a failure: ten minutes of them. */
const RELOADS = 40
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export type StoreSpec<S> = {
  /** The game's id, for its logs. */
  readonly game: string
  readonly save: SaveKind<S>
  /** The last thing before it is stored: shed what does not fit (`fitSave`). */
  readonly fit?: (save: S) => S
  /** How it waits between tries. A timer; tests pass their own. */
  readonly wait?: (ms: number) => Promise<void>
}

export class Store<S extends { own: string[] }> {
  data: S
  private readonly arcade: Arcade
  private readonly spec: StoreSpec<S>
  private revision = 0
  /** The last save this device and the host both had. */
  private base: S
  private isLoaded = false
  private isKnown = false
  /** The save came after all, or came to be known: called once, after a load that failed. */
  late: (() => void) | null = null
  private readonly loading: Promise<void>
  private markLoaded: () => void = () => {}
  private dirty = false
  private draining: Promise<void> | null = null
  private readonly unkept = new Set<string>()

  constructor(arcade: Arcade, spec: StoreSpec<S>) {
    this.arcade = arcade
    this.spec = spec
    this.data = spec.save.empty()
    this.base = spec.save.empty()
    this.loading = new Promise<void>((resolve) => {
      this.markLoaded = resolve
    })
  }

  get loaded(): boolean {
    return this.isLoaded
  }
  /** Whether what the host holds has been seen: the save in hand is the child's own, and not a guess. */
  get known(): boolean {
    return this.isKnown
  }
  private learn(): void {
    if (this.isKnown) return
    this.isKnown = true
    // Before the first load has answered, the game is told by the load itself.
    if (this.isLoaded) this.late?.()
  }
  /** When the load has answered, whatever it said. */
  get ready(): Promise<void> {
    return this.loading
  }
  /** Skus spent on and not yet in a kept save. */
  get owing(): number {
    return this.unkept.size
  }
  /** Bought where the host keeps no record: the save must carry it. */
  owe(sku: string): void {
    this.unkept.add(sku)
  }

  /** Once, at the start. Whether it changed what we hold. */
  async load(): Promise<boolean> {
    if (!this.arcade.saves.available) {
      this.isLoaded = true
      this.markLoaded()
      return false
    }
    const came = await this.ask(true)
    this.isLoaded = true
    this.markLoaded()
    if (came === null) void this.reload()
    return came === true
  }
  /** Ask the host for the save. `true`: there was one; `false`: the child is new; `null`: it could not say. */
  private async ask(first: boolean): Promise<boolean | null> {
    try {
      const loaded = await this.arcade.saves.load()
      if (this.isKnown) return false
      if (!loaded.ok) {
        if (first) console.error(`[${this.spec.game}] the save could not be loaded (${loaded.code}): trying again`)
        return null
      }
      if (loaded.save) {
        this.join(this.spec.save.read(loaded.save.data))
        this.revision = Math.max(this.revision, loaded.save.revision)
      }
      this.learn()
      return loaded.save !== null
    } catch (error) {
      if (first) console.error(`[${this.spec.game}] the save could not be loaded: trying again`, error)
      else console.warn(`[${this.spec.game}] the save could not be loaded yet`, error)
      return null
    }
  }
  private async reload(): Promise<void> {
    for (let i = 0; i < RELOADS && !this.isKnown && !this.arcade.over; i++) {
      await this.pause(i)
      if (!this.isKnown && (await this.ask(false)) !== null) return
    }
  }
  private pause(tries: number): Promise<void> {
    return (this.spec.wait ?? sleep)(KEEP_WAITS_MS[Math.min(tries, KEEP_WAITS_MS.length - 1)] as number)
  }

  private join(theirs: S): void {
    this.data = reconcile(this.spec.save, this.base, this.data, theirs)
    this.base = JSON.parse(JSON.stringify(theirs)) as S
  }

  /** Call it after any change; it never throws. */
  store(): Promise<void> {
    if (!this.arcade.saves.available) return Promise.resolve()
    this.dirty = true
    this.draining ??= this.drain()
    return this.draining
  }
  /** When nothing is waiting to be stored. */
  async settled(): Promise<void> {
    while (this.draining) await this.draining
  }

  private async drain(): Promise<void> {
    await this.loading
    let tries = 0
    while (this.dirty) {
      this.dirty = false
      const kept = await this.once()
      if (kept) {
        for (const sku of [...this.unkept]) if (kept.own.includes(sku)) this.unkept.delete(sku)
        tries = 0
        continue
      }
      if (this.unkept.size === 0) {
        // What changed while that one was failing has not been tried yet.
        if (this.dirty) continue
        break
      }
      this.dirty = true
      await this.pause(tries)
      tries += 1
    }
    // Here, in the same instant that `dirty` was last looked at. A moment
    // later (after this promise has settled), and a change made in between
    // would wait for a store that is already over.
    this.draining = null
  }

  private async once(): Promise<S | null> {
    const { game, save, fit } = this.spec
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const data = JSON.parse(JSON.stringify(fit ? fit(this.data) : this.data)) as S
        const result = await this.arcade.saves.store(data as unknown as Json, this.revision)
        if (result.ok) {
          this.revision = Math.max(this.revision, result.revision)
          this.base = data
          this.learn()
          return data
        }
        if (result.code !== "stale") {
          console.error(`[${game}] the save was not kept (${result.code})`)
          return null
        }
        this.join(save.read(result.save.data))
        this.revision = Math.max(this.revision, result.save.revision)
        this.learn()
      }
      console.error(`[${game}] the save was not kept (stale three times)`)
      return null
    } catch (error) {
      console.error(`[${game}] the save was not kept`, error)
      return null
    }
  }
}
