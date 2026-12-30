// The short notice at the top of the frame. A finished row and its card are
// what there is to see: while they are up no notice is drawn. One that was cut
// short, or came just then, waits for play to go on, if it still means anything.

export type Notice = { readonly text: string; readonly seconds: number; /** Still worth saying later: not so of the time that is left. */ readonly keeps: boolean }

/** Seconds unread, and it is said again. */
const UNREAD = 1

export class Toasts {
  private up: Notice | null = null
  private left = 0
  private waiting: Notice | null = null
  private clear = true
  private readonly show: (text: string | null) => void

  /** `show` draws a notice, or takes it away. */
  constructor(show: (text: string | null) => void) {
    this.show = show
  }

  say(text: string, seconds: number, keeps = false): void {
    this.put({ text, seconds, keeps })
  }

  /** Whether there is room for one: false from the drop that ends a game until its card has gone. */
  room(clear: boolean): void {
    if (clear === this.clear) return
    this.clear = clear
    if (clear) {
      const next = this.waiting
      this.waiting = null
      if (next) this.put(next)
      return
    }
    if (this.up?.keeps && this.left > UNREAD) this.waiting = this.up
    this.away()
  }

  tick(dt: number): void {
    if (!this.up) return
    this.left -= dt
    if (this.left <= 0) this.away()
  }

  away(): void {
    this.up = null
    this.show(null)
  }

  private put(notice: Notice): void {
    if (!this.clear) {
      if (notice.keeps) this.waiting = notice
      return
    }
    this.up = notice
    this.left = notice.seconds
    this.show(notice.text)
  }
}
