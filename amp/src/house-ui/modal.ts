// Generated from ui/parts/src/modal.ts by `npm run vendor` in ui/parts. Do not edit.
import { type KeyboardEvent, type RefObject, useLayoutEffect, useRef } from "react";
import { layer } from "./layers.ts";

/** Where the Tab key stops. */
const STOPS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]';

/** What opens over or beside the page (Sheet, Conversation). One opening: what had the focus is remembered before anything is changed; with `modal` the
 *  page behind is then made inert (the part's siblings: it is a child of the shell) and does not scroll. At the end the page is let go first, and then the
 *  focus goes back: to an inert page it could not. */
export function useOpening(box: RefObject<HTMLElement | null>, modal: boolean, onClose: () => void): void {
  const closing = useRef(onClose);
  useLayoutEffect(() => {
    closing.current = onClose;
  }, [onClose]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the box is the part's own, and stays the same while it is open
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const before = document.activeElement as HTMLElement | null;
    let undo = () => {};
    if (modal) {
      const page = el.parentElement, others = new Set<Element>();
      const still = () => {
        for (const x of page?.children ?? [])
          if (x !== el && !/(^|\s)(scrim|toasts)(\s|$)/.test(x.getAttribute("data-ui") ?? "") && !x.hasAttribute("inert")) { // the messages of a product are over everything
            others.add(x);
            x.setAttribute("inert", "");
          }
      };
      still();
      const more = new MutationObserver(still); // what the page puts beside it later is behind it too
      if (page) more.observe(page, { childList: true });
      modals += 1;
      document.documentElement.dataset["uiSheet"] = "modal";
      const mine = layer(); // a dialog opened from here is over it: then these keys are the dialog's
      // Should the focus be nowhere (a control went away under it), Escape still closes, and Tab comes back in.
      const lost = (e: globalThis.KeyboardEvent) => {
        // A key that something over it has answered (a dialog its Escape closed) is not its own too.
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
        more.disconnect();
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
}
let modals = 0;

/** Tab goes round and round inside: past the last control the focus would go out to the browser's own bars, where Escape closes nothing. */
export function tabRound(e: KeyboardEvent<HTMLElement>): void {
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>(STOPS)].filter((x) => x.tabIndex >= 0 && !x.matches(":disabled") && x.checkVisibility({ visibilityProperty: true }) && !x.closest("[inert]"));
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
