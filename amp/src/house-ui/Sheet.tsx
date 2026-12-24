// Generated from ui/parts/src/Sheet.tsx by `npm run vendor` in ui/parts. Do not edit.
import { type ReactNode, type Ref, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { layer } from "./layers.ts";

/** Where the Tab key stops. */
const STOPS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [contenteditable]:not([contenteditable="false"]), [tabindex]';

/** What opens over or beside the work. Wide, it is whatever its class makes it (a side panel). `narrow`, it is a sheet from the bottom that stands on
 *  the keyboard and is never higher than what can be seen (styles/sheet.css): its head, and its `lead` if it has one (a field and its button), stay in
 *  sight, and only its body scrolls, so what arrives in the body moves nothing.
 *  - It is closed by its button, by Escape, and when narrow by drawing its head down (the head is the grab area, 56 px high).
 *  - `modal`: the page behind is inert and does not scroll, a touch outside closes the sheet, the focus cannot leave it, and goes back where it was.
 *    The sheet's siblings are what is made inert: render it as a child of the shell. One modal sheet at a time.
 *  - The focus goes to `[data-focus]` inside it when it opens, or to the sheet itself. When it closes with the focus in it, the focus goes back
 *    to what had it before. */
export function Sheet({ ref, title, onClose, narrow = false, modal = false, lead, children, className, classes = {}, close = "\u00d7", closeLabel = "Close", bodyKey, id }: {
  ref?: Ref<HTMLElement | null> | undefined; title: string; onClose: () => void; /** A sheet from the bottom. */ narrow?: boolean | undefined; modal?: boolean | undefined; /** Stays under the head: it does not scroll away. */ lead?: ReactNode; children: ReactNode;
  className?: string | undefined; /** The product's own class for a part. */ classes?: { head?: string | undefined; lead?: string | undefined; body?: string | undefined; grab?: string | undefined; close?: string | undefined; scrim?: string | undefined } | undefined;
  /** What the closing button shows. */ close?: ReactNode; closeLabel?: string | undefined; /** Another body: it starts from its top. */ bodyKey?: string | undefined; id?: string | undefined }) {
  const box = useRef<HTMLElement>(null), from = useRef<number | null>(null);
  const [drag, setDrag] = useState(0), [entered, setEntered] = useState(false);
  const closing = useRef(onClose);
  useLayoutEffect(() => {
    closing.current = onClose;
  }, [onClose]);
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(ref, () => box.current, []);
  // One opening. What had the focus is remembered before anything is changed; a modal sheet then makes the page behind inert. At the end the page
  // is let go first, and then the focus goes back: to an inert page it could not.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const before = document.activeElement as HTMLElement | null;
    let undo = () => {};
    if (modal) {
      const others = [...(el.parentElement?.children ?? [])].filter((x) => x !== el && !(x.getAttribute("data-ui") ?? "").split(/\s+/).includes("scrim") && !x.hasAttribute("inert"));
      for (const x of others) x.setAttribute("inert", "");
      modals += 1;
      document.documentElement.dataset["uiSheet"] = "modal";
      const mine = layer(); // a dialog opened from this sheet is over it: then these keys are the dialog's
      // Should the focus be nowhere (a control of the sheet went away under it), Escape still closes, and Tab comes back in.
      const lost = (e: KeyboardEvent) => {
        // A key that something over the sheet has answered (a dialog its Escape closed) is not the sheet's too.
        if (e.defaultPrevented || !mine.top() || el.contains(document.activeElement)) return;
        if (e.key === "Escape") closing.current();
        else if (e.key === "Tab") {
          e.preventDefault();
          el.focus({ preventScroll: true });
        }
      };
      document.addEventListener("keydown", lost);
      undo = () => {
        document.removeEventListener("keydown", lost);
        mine.leave();
        for (const x of others) x.removeAttribute("inert");
        modals -= 1;
        if (modals === 0) delete document.documentElement.dataset["uiSheet"];
      };
    }
    return () => {
      const held = modal || el.contains(document.activeElement);
      undo();
      if (held && before?.isConnected && before !== document.body) before.focus({ preventScroll: true });
    };
  }, [modal]);
  // The focus goes in when it opens, and again for another body.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another body is another opening: the focus is placed again
  useLayoutEffect(() => {
    const el = box.current;
    (el?.querySelector<HTMLElement>("[data-focus]") ?? el)?.focus({ preventScroll: true });
  }, [modal, bodyKey]);
  return (
    <>
      {modal && <div data-ui="scrim" className={classes.scrim} onClick={onClose} aria-hidden="true" />}
      <section ref={box} id={id} data-ui="sheet" className={className} role="dialog" aria-modal={modal || undefined} aria-label={title} tabIndex={-1} data-narrow={narrow ? "" : undefined} data-dragging={drag ? "" : undefined} data-entered={entered ? "" : undefined}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && !e.currentTarget.getAnimations().some((a) => a.playState === "running")) setEntered(true);
        }}
        style={entered || drag ? { ...(drag ? { transform: `translateY(${drag}px)` } : {}), animation: "none" } : undefined}
        onKeyDown={(e) => {
          // A key pressed in what this sheet opened (a dialog, drawn elsewhere on the page) comes here too, as React hands events on. It is not the sheet's.
          if (!e.currentTarget.contains(e.target as Node) || (e.key === "Escape" && e.defaultPrevented)) return;
          if (e.key === "Escape") {
            if (e.nativeEvent.isComposing) return; // it puts away a word being composed, not the sheet
            e.stopPropagation();
            onClose();
          } else if (e.key === "Tab" && modal) {
            // Round and round inside: past its last control the focus would go out to the browser's own bars, where Escape closes nothing.
            const stops = [...e.currentTarget.querySelectorAll<HTMLElement>(STOPS)].filter((x) => x.tabIndex >= 0 && x.getClientRects().length > 0 && !x.closest("[inert]"));
            const first = stops[0], last = stops[stops.length - 1], at = document.activeElement;
            if (!first || !last) e.preventDefault();
            else if (e.shiftKey && (at === first || at === e.currentTarget)) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && at === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }}>
        <header data-ui="sheet-head" className={classes.head}
          onPointerDown={(e) => {
            if (!narrow || (e.target as Element).closest("button")) return;
            from.current = e.clientY;
            setEntered(true); // a finger has it: the entrance is over, wherever it had got to
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (from.current !== null) setDrag(Math.max(0, e.clientY - from.current));
          }}
          onPointerUp={() => {
            from.current = null;
            if (drag > 90) onClose();
            setDrag(0);
          }}
          onPointerCancel={() => {
            from.current = null;
            setDrag(0);
          }}>
          <span data-ui="sheet-grab" className={classes.grab} />
          <h2>{title}</h2>
          <button type="button" data-ui="sheet-close" className={classes.close} aria-label={closeLabel} onClick={onClose}>{close}</button>
        </header>
        {lead && <div data-ui="sheet-lead" className={classes.lead}>{lead}</div>}
        <div data-ui="sheet-body" className={classes.body} key={bodyKey}>{children}</div>
      </section>
    </>
  );
}
let modals = 0;
