import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { holdScrim } from "./ui/scrim";

/** Where the Tab key stops (as the house's Sheet has it). */
const STOPS =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [contenteditable]:not([contenteditable="false"]), [tabindex]';

/** The group a radio button is of: Tab stops once at a group, on its
 * chosen button, and the arrow keys walk it. */
const radios = (stop: Element | null | undefined) =>
  stop instanceof HTMLInputElement && stop.type === "radio" && stop.name
    ? stop
    : null;
const sameStop = (one: Element | null, other: HTMLElement) => {
  const [a, b] = [radios(one), radios(other)];
  return (
    one === other || (!!a && !!b && a.name === b.name && a.form === b.form)
  );
};

/** The practice panels' modal dialog (a lesson, a hint, the answer sheet,
 * "Report a problem", "Report this film"): a native `<dialog>` in the top
 * layer, its title focused on open, Escape and × closing it, Tab going
 * round inside it, and focus returned to what opened it. Styles:
 * practice.css and theme.css `.practice-dialog`. */
export function FocusDialog({
  title,
  children,
  close,
  returnFocus,
  className = "",
}: {
  title: ReactNode;
  children: ReactNode;
  close: () => void;
  returnFocus?: HTMLElement | null;
  className?: string;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const previous =
      returnFocus ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    const element = dialog.current;
    element?.showModal();
    // Its ::backdrop is the page's one scrim while it is the top layer.
    const release = element ? holdScrim(element) : undefined;
    heading.current?.focus({ preventScroll: true });
    return () => {
      release?.();
      element?.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`practice-dialog ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      // Round and round inside: past its last control a native dialog lets
      // the focus out to the browser's own bars, where Escape closes
      // nothing and a learner on a keyboard has lost the panel.
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const box = event.currentTarget;
        if (!box.contains(event.target as Node)) return;
        const stops = [...box.querySelectorAll<HTMLElement>(STOPS)].filter(
          (stop) =>
            stop.tabIndex >= 0 &&
            // A radio in a disabled fieldset (an answer being sent) has
            // no `disabled` of its own.
            !stop.matches(":disabled") &&
            stop.getClientRects().length > 0 &&
            getComputedStyle(stop).visibility !== "hidden" &&
            !stop.closest("[inert]"),
        );
        const first = stops[0];
        const last = stops.at(-1);
        const at = document.activeElement;
        if (!first || !last) return;
        if (
          event.shiftKey
            ? sameStop(at, first) || at === box || at === heading.current
            : sameStop(at, last)
        ) {
          event.preventDefault();
          const to = event.shiftKey ? last : first;
          // Into a group of radio buttons: its chosen one, as Tab does.
          const chosen = stops.find(
            (stop) => sameStop(stop, to) && radios(stop)?.checked,
          );
          (chosen ?? to).focus();
        }
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId} ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <button
          className="dialog-close"
          onClick={close}
          aria-label="Close panel"
        >
          ×
        </button>
      </div>
      <div className="dialog-content" data-layer-body="">
        {children}
      </div>
    </dialog>
  );
}
