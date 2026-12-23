// A double tap inside a pack must never scale the page it is framed by.
//
// ── What actually happens on an iPhone ───────────────────────────────────────
//
// A pack runs in a sandboxed, opaque-origin iframe. An iframe has no viewport
// and no page scale of its own: WebKit's double-tap-to-zoom recogniser lives on
// the WKWebView and page scale is a property of the TOP-LEVEL document. So a
// double tap on a game canvas scales the HOST. #677 removed the visible half of
// that — while a pack is mounted the host document cannot scroll, so the
// catalogue can no longer surface from behind a `fixed inset-0` stage — and
// left the other half standing: the page still SCALES, and the game visibly
// zooms under the child's finger mid-play.
//
// The host cannot fix that half. Touch events raised inside a cross-origin
// iframe are dispatched in the child realm and never cross the boundary; the
// host cannot see, let alone cancel, the tap that causes this. Prevention
// belongs to the pack document, which is this file — one place, and not a
// paragraph in twenty-seven games' entry files that a twenty-eighth will forget.
//
// ── Why the packs' own `touch-action: none` is not already enough ────────────
//
// Twenty-six of the twenty-seven shipping packs set `touch-action: none` on
// `html, body` and most set it again on the canvas, and the zoom was still
// reported from a device. So whatever `touch-action` does here, it does not
// reach the gesture that scales the top-level page.
//
// The likely reason, and it is reasoning rather than an observation: WebKit
// decides whether a tap may become a zoom in the UI process, against a
// touch-action region the web process publishes for the MAIN FRAME's scrolling
// tree. `touch-action` composes over an element's ancestors only up to its own
// document's root — the chain stops at the frame boundary — so a region
// computed inside an opaque-origin child has to be merged into the main frame's
// to have any effect on a main-frame gesture, and evidently is not. Each pack's
// `<meta name="viewport" content="user-scalable=no">` is dead for the same
// reason: a subframe has no viewport for it to describe.
//
// `preventDefault()` on a touch event is a different mechanism, not a stronger
// dose of the same one. It marks the touch sequence itself as handled, and that
// verdict is what the UI process waits for before it lets a gesture recogniser
// fire — which is why cancelling the second `touchend` was the way every
// pre-`touch-action` library stopped double-tap zoom on iOS. Unverified on a
// device: nobody in this repository has an iPhone in CI. What is proven below
// is the state machine, the listener wiring and the click accounting, in Node.
//
// ── The part that would be easy to get wrong ─────────────────────────────────
//
// `preventDefault()` on `touchend` also cancels the compatibility `click` for
// that tap. #678 deleted a guard from the HOST for exactly this: it ate the
// second press of "Erase everything", a second `addProfile`, and a correction
// between two cells of a segmented control 20px apart. Inside a pack the same
// cost lands on RUNNER's revive lanes, MERGE IDLE's chips and actions, STACK's
// answer choices and game-chrome's help and close buttons — every one of them
// bound to `click`, and every one of them a control a child taps twice.
//
// The games whose rapid input is famous are NOT on that list, and it is worth
// saying which is which rather than guessing: FOUNDRY's pedals, COLOSSUS's
// strikes and STACK's commit all act on `pointerdown`, which cancelling a
// `touchend` does not touch. No game in this repository binds `touchend` at
// all. So the tap that a naive guard would eat is an ANSWER, not a beat — which
// is worse, not better.
//
// A geometric test cannot separate a deliberate double press from a zoom: a
// child tapping the same chip twice in 120ms IS two taps close in time and
// space. So this does not try. It cancels the tap's default action and then
// RE-DISPATCHES the `click` the cancellation swallowed, at the same coordinates
// on the same target, in a task of its own so it still lands after the
// `touchend` it belongs to. The zoom is a default action of the touch and does
// not come back; the activation is not a default action of the touch and does.
//
// Reconciled rather than assumed. That cancelling `touchend` suppresses the
// compatibility `click` is engine behaviour this repository cannot observe —
// the Touch Events spec only promises it for `touchstart` — and an engine that
// raised the click anyway would give a control TWO: a second answer submitted,
// a second revive spent.
//
// Watching for that leak in ONE direction is not enough, and the first draft of
// this module got it wrong. An engine that still runs a double-tap-to-zoom
// recogniser is, by construction, an engine that may hold the compatibility
// click back to wait out the second tap — so the leak this defends against is
// precisely the one that arrives LATE, long after any restore. So the guard
// keeps a record of the tap it cancelled and reconciles both ends: a leak that
// beats the restore cancels the restore, and a leak that follows one is
// swallowed. Exactly one click reaches the control either way, and where the
// platform's own survived it is the one that is kept — it is the one carrying
// user activation.
//
// The accounting that follows from that: the FIRST tap of any chain is never
// cancelled, and every later tap is cancelled and re-clicked. One `click` per
// tap, always, whichever branch a tap took — which is the invariant the tests
// assert, because it is the one a game depends on.
//
// What a re-dispatched `click` does NOT carry is user activation: it is
// untrusted, so it cannot resume an `AudioContext` or enter fullscreen. That is
// why the first tap is left alone rather than cancelled for symmetry — a pack
// unlocks its audio on the first touch of a session, and that one is real.
//
// ── What a script's click reaches that a finger's does not ───────────────────
//
// A browser never clicks a disabled button for a finger. It does deliver a
// constructed `click` to one, and the button's listeners run: the second tap of
// a double tap opened a locked rival. So the restore asks first who may have
// the click (`receiver`), and nobody is an answer:
//
//   * the finger's own target, while it is still there to be touched;
//   * where that was taken OUT of the document, what stands in its place
//     (STACK redraws its chips);
//   * nobody, where it is still in the document but hidden or covered: the
//     child never touched what covers it;
//   * never a disabled control. `aria-disabled` is not that: a browser clicks
//     such a button, and its handler may be what says why it is locked.
//
// And a pack may ask for one thing more, `refuseTapThrough`: a second tap whose
// FIRST tap brought a new screen does not press the button that came up under
// it. The arcade asks for it. It is not the default: packs outside the arcade
// were written with every tap delivered.

/** How long after a tap a second tap can still be read as a double tap. */
export const DOUBLE_TAP_MS = 350

/**
 * How far apart two taps may be and still be one zoom gesture.
 *
 * Deliberately loose. WebKit's own slop is generous, an over-wide guard costs
 * only a re-dispatched `click` — which the child cannot tell from the real one
 * — and an under-wide one costs a zoom.
 */
export const DOUBLE_TAP_SLOP_PX = 30

/**
 * How far a finger may travel within one touch and still count as a tap.
 *
 * Past this the sequence is a drag: a swipe on a canvas, or the manual sheet
 * being finger-scrolled. A drag is never cancelled — but it IS remembered, and
 * `TapZoomGuard.end` says why that is the difference between the guard holding
 * and the guard failing open.
 */
export const DRAG_SLOP_PX = 10

/**
 * How long a cancelled tap may still be reconciled against a platform click.
 *
 * Wide enough to cover the classic ~300ms compatibility-click delay, because
 * that delay exists precisely to wait out a second tap — so the engine that
 * still has a double-tap gesture to hold the click for is exactly the one this
 * has to survive.
 */
export const LEAK_WINDOW_MS = 500

/**
 * With `refuseTapThrough`: tapping that goes straight on through a new screen
 * is refused no longer than this after the tap that brought it. A child whose
 * button does nothing taps faster, and must be heard.
 */
export const TAP_THROUGH_MOST_MS = 1200

/**
 * The tap bookkeeping, with no DOM in it.
 *
 * Split out so the sequences that matter — a rapid chain on one spot, a pinch,
 * a scroll, a tap after a long pause — can be driven exactly rather than
 * approximated through a fake event object.
 */
export class TapZoomGuard {
  /** A single-finger sequence that is still a candidate tap. */
  private alive = false
  /** ...and one that began with a single finger, whether or not it stayed still. */
  private single = false
  private startX = 0
  private startY = 0
  /** Where the last single-finger sequence ended, tap or drag. */
  private last: { t: number; x: number; y: number } | null = null

  /** The finger that is down has not travelled: lifted now, it is a tap. */
  get tapping(): boolean {
    return this.alive
  }

  /**
   * A finger went down. `touchCount` is how many are down INCLUDING this one.
   *
   * A second finger is a pinch, not a tap: it ends the candidate and clears the
   * history, because WebKit will not read a tap either side of a pinch as a
   * double tap and neither should this.
   */
  start(x: number, y: number, touchCount: number): void {
    if (touchCount !== 1) {
      this.alive = false
      this.single = false
      this.last = null
      return
    }
    this.alive = true
    this.single = true
    this.startX = x
    this.startY = y
  }

  /** The finger moved. Past `DRAG_SLOP_PX` this sequence is no longer a tap. */
  move(x: number, y: number): void {
    if (!this.alive) return
    if (distance(x, y, this.startX, this.startY) > DRAG_SLOP_PX) this.alive = false
  }

  /**
   * A finger lifted. `remaining` is how many are still down.
   *
   * Returns true when this lift is the second-or-later tap of a zoom-shaped
   * chain and its default action must be cancelled.
   */
  end(t: number, x: number, y: number, remaining: number): boolean {
    const wasTap = this.alive && remaining === 0
    const wasSingle = this.single && remaining === 0
    this.alive = false
    if (!wasTap) {
      if (!wasSingle) {
        // A finger lifting out of a pinch. WebKit will not pair a tap across
        // one either.
        this.last = null
        return false
      }
      // A single finger that travelled: a drag, so it is never cancelled — a
      // drag does not zoom, and cancelling one would fire a click into the
      // manual sheet the child never made.
      //
      // But it IS remembered. This module calls 11px a drag; WebKit's own
      // double-tap slop is looser, so a first tap that drifted 11px is still
      // half of a double tap to the gesture recogniser. Forgetting it would
      // leave the SECOND tap uncancelled and the page would scale — the guard
      // failing open on the one thing it exists to stop. Remembering it costs
      // at worst a re-dispatched click after a real drag, which the child
      // cannot tell from the real one.
      this.last = { t, x, y }
      return false
    }
    const previous = this.last
    this.last = { t, x, y }
    if (previous === null) return false
    const elapsed = t - previous.t
    if (elapsed < 0 || elapsed > DOUBLE_TAP_MS) return false
    return distance(x, y, previous.x, previous.y) <= DOUBLE_TAP_SLOP_PX
  }

  /** The system took the gesture away. Nothing is pending and nothing is owed. */
  cancel(): void {
    this.alive = false
    this.single = false
    this.last = null
  }
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by)
}

/** A cancelled tap, from the moment its click is owed until it is reconciled. */
type OwedTap = {
  readonly x: number
  readonly y: number
  readonly until: number
  /** The platform's own arrived first, so the guard must not add another. */
  satisfied: boolean
  /** The guard already delivered this tap's click, so a later one is a duplicate. */
  restored: boolean
}

/** Forget taps whose leak window has closed, so nothing is swallowed forever. */
function prune(owed: OwedTap[], t: number): void {
  for (let i = owed.length - 1; i >= 0; i--) {
    const record = owed[i]
    if (record && t > record.until) owed.splice(i, 1)
  }
}

/* -------------------------------------------------------------------------- */

/** One finger, as much of it as this module reads. */
export type GuardTouch = {
  readonly clientX: number
  readonly clientY: number
  readonly target?: unknown
}

/** A touch event, as much of it as this module reads. */
export type GuardTouchEvent = {
  readonly touches?: ArrayLike<GuardTouch>
  readonly changedTouches?: ArrayLike<GuardTouch>
  readonly cancelable?: boolean
  /** When the finger did it, on a clock of the page's own. */
  readonly timeStamp?: number
  preventDefault?: () => void
}

/** A click, as much of it as this module reads. */
export type GuardClickEvent = {
  readonly isTrusted?: boolean
  readonly clientX?: number
  readonly clientY?: number
  preventDefault?: () => void
  stopImmediatePropagation?: () => void
}

type ListenerOptions = { capture?: boolean; passive?: boolean }

/**
 * Just enough of an `EventTarget` to install on.
 *
 * The listener's parameter is `never` on purpose: every handler is assignable
 * to it, so a real `Document` and a plain object in a Node test are both
 * assignable to this type without dragging the DOM's event hierarchy into a
 * module the tests have to drive with no DOM at all.
 */
export type TapGuardTarget = {
  addEventListener(type: string, listener: (event: never) => void, options?: ListenerOptions): void
  removeEventListener(type: string, listener: (event: never) => void, options?: ListenerOptions): void
}

export type TapGuardOptions = {
  /** The clock. Injected so a test can place taps in time exactly. */
  readonly now?: () => number
  /**
   * Dispatch the `click` that cancelling a tap swallowed.
   *
   * Defaults to a real `MouseEvent` on the touch's own target, and no-ops where
   * there is no `MouseEvent` to construct — which is every Node test that does
   * not shim one, and which must not throw inside a touch handler.
   */
  readonly click?: (target: unknown, x: number, y: number) => void
  /**
   * Refuse the second tap of a double tap where the first took away what it
   * pressed and another control has come up under the finger. "Levels", tapped
   * twice, opens the levels and does not start the one that appears there. The
   * same control drawn again (a "+", a page turned, a switch under its other
   * name) still takes every tap.
   */
  readonly refuseTapThrough?: boolean
}

/** Targets already guarded, so a second `connect()` cannot double-install. */
const installed = new WeakSet<object>()

/**
 * Stop a double tap in this pack from scaling the page, without costing a tap.
 *
 * Installed by `connect()`, so every pack has it and no pack has to remember
 * it. Idempotent per target, and a no-op where there is no document — a pack's
 * modules are imported by Node tests too.
 *
 * Returns a disposer. Nothing in a pack calls it: the guard's lifetime is the
 * frame's, and the frame is torn down whole.
 */
export function installTapZoomGuard(
  target: TapGuardTarget | null | undefined = defaultTarget(),
  options: TapGuardOptions = {},
): () => void {
  if (!target || typeof target.addEventListener !== "function") return () => {}
  if (installed.has(target)) return () => {}
  installed.add(target)

  const now = options.now ?? Date.now
  const click = options.click ?? dispatchClick
  const guard = new TapZoomGuard()
  /**
   * The cancelled taps that are owed a click, and how far each has got.
   *
   * Records rather than a tally, and matched on WHERE the click landed: a tally
   * is satisfied by any click anywhere, so a click on an unrelated control
   * arriving inside the window would make the guard withhold a tap's own and
   * the child's press would vanish with no trace.
   *
   * A list rather than one slot because taps overlap: a chain puts a new tap in
   * flight every 50-100ms while the last one is still inside its leak window.
   */
  const owed: OwedTap[] = []
  /** The last tap that was let through, for `refuseTapThrough`. */
  let before: Tapped | null = null

  const onStart = (event: GuardTouchEvent) => {
    const touch = first(event.changedTouches)
    if (!touch) return
    guard.start(touch.clientX, touch.clientY, count(event.touches))
  }

  const onMove = (event: GuardTouchEvent) => {
    const touch = first(event.changedTouches)
    if (!touch) return
    guard.move(touch.clientX, touch.clientY)
  }

  const onEnd = (event: GuardTouchEvent) => {
    const touch = first(event.changedTouches)
    if (!touch) return
    const at = now()
    // When the finger lifted, not when a busy page got round to hearing of it:
    // on a slow device the second would make two quick taps look like two slow ones.
    const lifted = event.timeStamp !== undefined && event.timeStamp > 0 ? event.timeStamp : at
    const tapped = options.refuseTapThrough && guard.tapping ? remember(touch, lifted) : null
    if (!guard.end(lifted, touch.clientX, touch.clientY, count(event.touches))) {
      // Nothing was cancelled, so nothing is owed and the click that follows is
      // this tap's own. Dropping the records here is what keeps the guard from
      // swallowing it.
      owed.length = 0
      before = tapped
      return
    }
    if (event.cancelable === false || typeof event.preventDefault !== "function") return
    event.preventDefault()
    // After the whole input turn, so the game sees its own listeners run in the
    // order it wrote them, and so a compatibility click the engine raised in
    // spite of the cancellation has already been counted.
    //
    // Who gets it is decided then too, by `receiver`: the page may have changed
    // since the finger went down.
    const { clientX, clientY } = touch
    const node = touch.target
    const record: OwedTap = {
      x: clientX,
      y: clientY,
      until: at + LEAK_WINDOW_MS,
      satisfied: false,
      restored: false,
    }
    prune(owed, at)
    owed.push(record)
    setTimeout(() => {
      // Keyed on the record, not on it still being the newest: a tap that has
      // been overtaken is still a tap the child made and is still owed its
      // click.
      const previous = before
      before = tapped
      if (record.satisfied) return
      // Settled even when nobody gets it, so that a platform click that leaks
      // late is swallowed rather than delivered to what this refused.
      record.restored = true
      const to = receiver(node, clientX, clientY)
      if (to === null) return
      if (options.refuseTapThrough && previous && lifted - previous.t <= TAP_THROUGH_MOST_MS && wentThrough(previous, to)) {
        // Still the tap that brought the screen: the next one is compared with it too.
        before = previous
        return
      }
      click(to, clientX, clientY)
    }, 0)
  }

  const onCancel = () => {
    guard.cancel()
    owed.length = 0
    before = null
  }

  /**
   * Watch the platform's own clicks, and reconcile them with the guard's.
   *
   * The whole double-click defence is here, and it has to work at BOTH ends of
   * the timing, because an engine that still runs a double-tap-to-zoom
   * recogniser is by construction an engine that may hold the compatibility
   * click back to wait out the second tap:
   *
   *   * the leak arrives BEFORE the restore — mark the tap satisfied and let
   *     the platform's own through, since it is the one carrying user
   *     activation and the guard's would only duplicate it;
   *   * the leak arrives AFTER the restore — the guard already delivered this
   *     tap's click, so this one is the duplicate and is swallowed.
   *
   * Matched on position and inside a window, so a trusted click that belongs to
   * some other control is neither counted nor eaten. This is the only place the
   * guard ever interferes with a click, and it only ever does so for a tap it
   * cancelled itself.
   */
  const onClick = (event: GuardClickEvent) => {
    if (event.isTrusted === false) return
    prune(owed, now())
    const x = event.clientX
    const y = event.clientY
    if (x === undefined || y === undefined) return
    const index = owed.findIndex((r) => distance(x, y, r.x, r.y) <= DOUBLE_TAP_SLOP_PX)
    const record = owed[index]
    if (!record) return
    // Reconciled either way, so it is taken off the list: whatever happens to
    // the next click at this coordinate, it is not this tap's business.
    owed.splice(index, 1)
    if (!record.restored) {
      record.satisfied = true
      return
    }
    if (typeof event.preventDefault === "function") event.preventDefault()
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation()
  }

  // Pinch is a different gesture and this is not the fix for it — it is here
  // because the invariant is "a pack never scales the page", and because
  // WebKit's `gesture*` events carry no click, so cancelling them costs
  // nothing. Nobody should read these three lines as covering a double tap.
  const onGesture = (event: GuardTouchEvent) => {
    if (typeof event.preventDefault === "function") event.preventDefault()
  }

  // Capture, so that no listener a pack installs can hide a tap from the guard
  // by calling `stopPropagation()`. No game in this repository does today; the
  // guard is the last thing that should depend on that staying true.
  //
  // Passive everywhere the guard never cancels, so the manual sheet's
  // `touch-action: pan-y` finger scroll and every canvas drag keep their fast
  // path. `touchend` and `click` are the two that may cancel, and they are the
  // two that are not passive.
  const bind: [string, (event: never) => void, ListenerOptions][] = [
    ["touchstart", onStart as (event: never) => void, { capture: true, passive: true }],
    ["touchmove", onMove as (event: never) => void, { capture: true, passive: true }],
    ["touchend", onEnd as (event: never) => void, { capture: true, passive: false }],
    ["touchcancel", onCancel as (event: never) => void, { capture: true, passive: true }],
    // Non-passive: this is the one listener that may cancel, and it does so
    // only for a duplicate of a click the guard itself already delivered.
    ["click", onClick as (event: never) => void, { capture: true, passive: false }],
    ["gesturestart", onGesture as (event: never) => void, { capture: true, passive: false }],
    ["gesturechange", onGesture as (event: never) => void, { capture: true, passive: false }],
    ["gestureend", onGesture as (event: never) => void, { capture: true, passive: false }],
  ]
  for (const [type, listener, listenerOptions] of bind) {
    target.addEventListener(type, listener, listenerOptions)
  }

  return () => {
    for (const [type, listener] of bind) target.removeEventListener(type, listener, { capture: true })
    installed.delete(target)
  }
}

function defaultTarget(): TapGuardTarget | undefined {
  return (globalThis as { document?: TapGuardTarget }).document
}

function first(list: ArrayLike<GuardTouch> | undefined): GuardTouch | undefined {
  if (!list || list.length === 0) return undefined
  return list[0]
}

function count(list: ArrayLike<GuardTouch> | undefined): number {
  return list ? list.length : 0
}

/** An element, as much of it as this module reads. A fake in a test may have none of it. */
type Place = {
  readonly isConnected?: boolean
  readonly tagName?: string
  readonly className?: unknown
  readonly textContent?: string | null
  dispatchEvent?: (event: object) => boolean
  closest?: (selector: string) => Place | null
  contains?: (other: never) => boolean
  getAttribute?: (name: string) => string | null
  getBoundingClientRect?: () => { left: number; top: number; width: number; height: number }
}

/** What a child presses, as opposed to what it is drawn on. */
const CONTROL = `button, a[href], input, select, textarea, label, summary, ${["button", "link", "tab", "checkbox", "radio", "switch", "menuitem", "option"].map((role) => `[role="${role}"]`).join(", ")}`

/** `:disabled` counts a disabled fieldset's controls in, and its legend's out, as the browser does. */
const DISABLED = 'button:disabled, input:disabled, select:disabled, textarea:disabled'

function controlOf(node: Place | null): Place | null {
  return node?.closest?.(CONTROL) ?? null
}

function canHitTest(): boolean {
  return typeof (globalThis as { document?: { elementFromPoint?: unknown } }).document?.elementFromPoint === "function"
}

function elementAt(x: number, y: number): Place | null {
  if (!canHitTest()) return null
  return (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): Place | null } }).document.elementFromPoint(x, y)
}

/** A finger at this point touches `node`: it, a part of it, or another part of the same control. */
function touches(node: Place, x: number, y: number): boolean {
  const at = elementAt(x, y)
  if (at === null) return false
  if (at === node || node.contains?.(at as never) === true) return true
  const control = controlOf(node)
  return control !== null && control === controlOf(at)
}

/**
 * `node` is there to be touched, at this point or at its middle.
 *
 * The middle too, because a button that shrinks while it is pressed slips out
 * from under a finger on its edge, and that press is still the button's. Where
 * the page cannot be asked, being in the document is enough.
 */
function isThere(node: Place, x: number, y: number): boolean {
  if (node.isConnected === false) return false
  if (!canHitTest() || touches(node, x, y)) return true
  const box = node.getBoundingClientRect?.()
  if (!box) return true
  return box.width > 0 && box.height > 0 && touches(node, box.left + box.width / 2, box.top + box.height / 2)
}

/** Who gets the click a cancelled tap is owed, now; `null` for nobody. The rule is at the top of this file. */
function receiver(target: unknown, x: number, y: number): Place | null {
  let node = (target ?? null) as Place | null
  if (node === null) return null
  if (node.isConnected === false) node = elementAt(x, y)
  else if (!isThere(node, x, y)) return null
  return node?.closest?.(DISABLED) ? null : node
}

/** A tap, and what it was on as the finger lifted: by the next one that may be gone. */
type Tapped = {
  readonly t: number
  readonly x: number
  readonly y: number
  readonly node: Place
  readonly control: Place | null
  readonly name: string
  readonly box: Box | null
  /** The other controls on screen: by them a screen drawn again is told from a new one. */
  readonly others: readonly Seen[]
}

type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
type Seen = { readonly name: string; readonly box: Box }

/** How far a control drawn again may be from where it was. */
const SAME_PLACE_PX = 12
/** The most controls looked at to tell one screen from another. */
const MOST_CONTROLS = 80

function remember(touch: GuardTouch, t: number): Tapped | null {
  const node = (touch.target ?? null) as Place | null
  if (node === null) return null
  const control = controlOf(node)
  return { t, x: touch.clientX, y: touch.clientY, node, control, name: control ? nameOf(control) : "", box: control?.getBoundingClientRect?.() ?? null, others: control ? controlsBut(control) : [] }
}

function controlsBut(control: Place): Seen[] {
  const doc = (globalThis as { document?: { querySelectorAll?: (selector: string) => Iterable<Place> } }).document
  const seen: Seen[] = []
  for (const other of doc?.querySelectorAll?.(CONTROL) ?? []) {
    if (other === control) continue
    const box = other.getBoundingClientRect?.()
    if (box && box.width > 0 && box.height > 0) seen.push({ name: nameOf(other), box })
    if (seen.length >= MOST_CONTROLS) break
  }
  return seen
}

/** In the same place, as high, and lined up by one side or by the middle: other words may be longer. */
function samePlace(a: Box, b: Box): boolean {
  const near = (p: number, q: number) => Math.abs(p - q) <= SAME_PLACE_PX
  return near(a.top, b.top) && near(a.height, b.height) && (near(a.left, b.left) || near(a.left + a.width, b.left + b.width) || near(a.left + a.width / 2, b.left + b.width / 2))
}

/**
 * The button that was tapped, drawn again under other words: "Come along" is
 * "Stay home" now. It stands where it stood, and so do most of the controls
 * round it. On a new screen something may stand in its place, but not they.
 */
function drawnAgain(before: Tapped, control: Place): boolean {
  const box = control.getBoundingClientRect?.()
  if (!before.control || !before.box || !box || before.others.length === 0) return false
  if (before.control.isConnected !== false || before.control.tagName !== control.tagName || !samePlace(before.box, box)) return false
  const now = controlsBut(control)
  const kept = before.others.filter((was) => now.some((is) => is.name === was.name || samePlace(is.box, was.box)))
  return kept.length * 2 > before.others.length
}

/** What a control is called, whatever number it shows: "Buy 10" drawn again as "Buy 12" is the same button. */
function nameOf(control: Place): string {
  const words = control.getAttribute?.("aria-label") || control.textContent?.trim() || String(control.className ?? "")
  return `${control.tagName ?? ""} ${words.replace(/\d[\d.,]*/g, "#")}`
}

/** The tap before took away what it pressed, and `to` is part of another control that has come up since. */
function wentThrough(before: Tapped, to: Place): boolean {
  const control = controlOf(to)
  if (control === null || control === before.control) return false
  if (before.control !== null && (nameOf(control) === before.name || drawnAgain(before, control))) return false
  // A canvas under a card still has its middle on show, perhaps; what counts is the spot that was tapped.
  return !(before.control === null ? before.node.isConnected !== false && touches(before.node, before.x, before.y) : isThere(before.node, before.x, before.y))
}

function dispatchClick(target: unknown, x: number, y: number): void {
  const Ctor = (globalThis as { MouseEvent?: typeof MouseEvent }).MouseEvent
  const node = target as Place
  if (!Ctor || typeof node.dispatchEvent !== "function") return
  node.dispatchEvent(
    new Ctor("click", {
      bubbles: true,
      cancelable: true,
      composed: true,
      detail: 1,
      clientX: x,
      clientY: y,
    }),
  )
}
