// The transport a framed document shares with any host, whatever methods it
// speaks: the handshake that hands over a port, and the call book that times
// out what the host never answers.
//
// `guest.ts` builds Dynawalla's client on these two. The arcade kit
// (`arcade/kit`) builds its own client on the same two, with its own method
// table, so a fix to the handshake or to a deadline lands in both.

import { isResponse } from "./protocol.ts"
import { installTapZoomGuard } from "./tapzoom.ts"

export class PackError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = "PackError"
    this.code = code
  }
}

export type Handshake<C> = {
  /** The host's first message, or not. Anything it refuses is ignored. */
  readonly accept: (data: unknown) => data is C
  /** Posted to the parent once the listener is in place. */
  readonly ready: Readonly<Record<string, unknown>>
  readonly timeoutMs: number
  /** The reason given when the document has no parent at all. */
  readonly noHost: string
  /** See `TapGuardOptions` in `tapzoom.ts`. */
  readonly refuseTapThrough?: boolean
}

/**
 * Say `ready` to the parent and wait for it to transfer a port.
 *
 * Installs the double-tap guard first (see `tapzoom.ts`): a child tapping at a
 * loading screen can zoom the host as easily as one tapping at a game.
 *
 * Rejects rather than hanging. A document opened outside a host should say so
 * on its own surface instead of loading forever.
 */
export function awaitPort<C>(handshake: Handshake<C>): Promise<{ message: C; port: MessagePort }> {
  installTapZoomGuard(undefined, { refuseTapThrough: handshake.refuseTapThrough === true })
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || window.parent === window) {
      reject(new PackError("no_host", handshake.noHost))
      return
    }

    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage)
      reject(new PackError("timeout", `no host connect within ${handshake.timeoutMs}ms`))
    }, handshake.timeoutMs)

    const onMessage = (event: MessageEvent) => {
      if (!handshake.accept(event.data)) return
      const port = event.ports[0]
      if (!port) return
      clearTimeout(timer)
      window.removeEventListener("message", onMessage)
      resolve({ message: event.data, port })
    }

    window.addEventListener("message", onMessage)
    // `*` because the host's origin cannot be named from an opaque one. The
    // message is not a secret; the port the host sends back is the grant.
    window.parent.postMessage(handshake.ready, "*")
  })
}

export type Caller = {
  /** Post one request and wait for its response, at most `budgetMs`. */
  call(method: string, params: Readonly<Record<string, unknown>>, budgetMs: number): Promise<unknown>
  /**
   * Hand the caller one message from the port. True when it settled a call
   * this book was waiting for; false for anything else, including a response
   * that arrived after its call had already timed out.
   */
  settle(data: unknown): boolean
  /** Reject everything pending. Every later call fails closed. Idempotent. */
  close(): void
  readonly closed: boolean
}

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: PackError) => void
  timer: ReturnType<typeof setTimeout>
}

/**
 * The request book for one port.
 *
 * Every call carries a deadline from the method's own budget. A host that never
 * answers leaves a game with a `timeout` error, not with a promise that never
 * settles and a loading state forever.
 */
export function createCaller(port: MessagePort): Caller {
  const pending = new Map<number, Pending>()
  let nextId = 1
  let closed = false

  /** Take a call off the book and disarm its deadline, in one place. */
  const take = (id: number): Pending | null => {
    const entry = pending.get(id)
    if (!entry) return null
    pending.delete(id)
    clearTimeout(entry.timer)
    return entry
  }

  return {
    get closed() {
      return closed
    },
    call(method, params, budgetMs) {
      if (closed) return Promise.reject(new PackError("closed", "the host closed this pack"))
      const id = nextId++
      return new Promise<unknown>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id)
          reject(new PackError("timeout", `${method} did not answer within ${String(budgetMs)}ms`))
        }, budgetMs)
        pending.set(id, { resolve, reject, timer })
        port.postMessage({ id, method, params })
      })
    },
    settle(data) {
      if (!isResponse(data)) return false
      const entry = take(data.id)
      if (!entry) return false
      if (data.ok) entry.resolve(data.result)
      else entry.reject(new PackError(data.error.code, data.error.message))
      return true
    },
    close() {
      if (closed) return
      closed = true
      for (const id of [...pending.keys()]) take(id)?.reject(new PackError("closed", "the host closed this pack"))
    },
  }
}
