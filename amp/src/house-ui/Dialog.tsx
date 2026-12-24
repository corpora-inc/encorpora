// Generated from ui/parts/src/Dialog.tsx by `npm run vendor` in ui/parts. Do not edit.
import * as Radix from "@radix-ui/react-dialog";
import { type ReactNode, type Ref, useLayoutEffect, useRef } from "react";
import { layer } from "./layers.ts";

/** A question that must be answered before the work goes on: it stands in the middle of what can be seen, over a scrim (styles/dialog.css).
 *  Built on Radix's dialog, which holds the focus inside, makes the rest of the page inert to a screen reader and keeps it from scrolling.
 *  - It is never larger than what can be seen, and with a keyboard up it stands in what the keyboard leaves: its head and its `foot` (the buttons)
 *    stay, and only its body scrolls. Where even that does not fit (a phone on its side with its keyboard up), it scrolls whole.
 *  - It is placed without a transform, so it cannot be drawn turned or off its place by a transform of its own; `container` opens it inside a
 *    screen that is itself turned, so it turns with that screen and not against it. Until that screen is there (`container` is `null`: hand it
 *    in from state, not from a ref read while rendering) the dialog is not shown at all, rather than shown upright on the page. Inside a
 *    container it stands in the middle of the container: a keyboard is not allowed for there.
 *  - The focus goes to `[data-focus]` inside it (a field's `first`), or to the dialog itself: never to its closing button, and a keyboard comes up
 *    only where a field asked for it. A press that leaves the focus on nothing (outside a held dialog, or on the dialog's own blank) gives it to
 *    the dialog, not back to a field: a keyboard put away stays away. When it closes the focus goes back to what had it, unless the product
 *    has sent it on itself once the dialog had closed (in an effect, to a game it resumes): then it stays where the product sent it.
 *    While the dialog is up it keeps the focus, so a focus sent on before it has closed is taken back.
 *  - It is closed by its button, by Escape and by a touch outside it. Opened from a modal sheet, Escape closes it and leaves the sheet (layers.ts).
 *  - `close={null}`: no closing button, for a dialog whose own buttons are its ways out. Escape and a touch outside still close it, so
 *    `onClose` is then the way out that costs nothing (Not now, Keep playing).
 *  - `held`: a touch outside it does nothing, for a question a stray touch must not answer (one put to a grown-up over a child's game).
 *    Escape still closes it: a keyboard is never left without a way out.
 *  - A product that dims the page once, however many layers are open, takes the scrim by `scrimRef` and paints it itself (`--ui-dialog-scrim:
 *    transparent` in its theme). `marks` are the product's own `data-` attributes on the dialog, for its checks and counts. */
export function Dialog({ open, onClose, title, children, foot, className, classes = {}, close = "\u00d7", closeLabel = "Close", held = false, container, scrimRef, marks }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; /** Stays at the bottom of the dialog: its buttons. */ foot?: ReactNode; className?: string | undefined;
  /** The product's own class for a part. */ classes?: { scrim?: string | undefined; frame?: string | undefined; head?: string | undefined; body?: string | undefined; foot?: string | undefined; close?: string | undefined } | undefined;
  /** What the closing button shows. */ close?: ReactNode; closeLabel?: string | undefined; /** A touch outside it does nothing. */ held?: boolean | undefined; /** Where it opens, in place of the page's body: a screen of its own. */ container?: HTMLElement | null | undefined;
  /** The scrim's element, while it is shown. */ scrimRef?: Ref<HTMLDivElement> | undefined; /** The product's own marks on the dialog. */ marks?: Record<`data-${string}`, string> | undefined }) {
  // What had the focus when it opened. Radix gives the focus back only to a trigger of its own, and a dialog here is opened by the product's state.
  const from = useRef<HTMLElement | null>(null);
  const over = useRef<{ top(): boolean } | null>(null);
  const shows = open && container !== null;
  useLayoutEffect(() => {
    if (!shows) return;
    from.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const mine = layer();
    over.current = mine;
    return () => {
      over.current = null;
      mine.leave();
    };
  }, [shows]);
  return (
    <Radix.Root open={shows} onOpenChange={(now) => {
      if (!now) onClose();
    }}>
      <Radix.Portal {...(container ? { container } : {})}>
        <Radix.Overlay ref={scrimRef} data-ui="scrim dialog-scrim" className={classes.scrim} data-inside={container ? "" : undefined} />
        <div data-ui="dialog-frame" className={classes.frame} data-inside={container ? "" : undefined}>
          <Radix.Content {...marks} data-ui="dialog" className={className} aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              const box = e.currentTarget as HTMLElement;
              e.preventDefault();
              const first = box.querySelector<HTMLElement>("[data-focus]");
              first?.focus({ preventScroll: true });
              // A field that is off takes no focus: the dialog takes it, so it is never left on the page behind.
              if (!first || document.activeElement !== first) box.focus({ preventScroll: true });
              // Under a long lead, it is brought into sight. (A product's unit tests run where nothing is laid out and nothing scrolls.)
              else first.scrollIntoView?.({ block: "nearest" });
            }}
            onEscapeKeyDown={(e) => {
              if (e.isComposing) e.preventDefault(); // Escape puts away a word being composed, not the dialog
            }}
            onInteractOutside={(e) => {
              if (held) e.preventDefault();
            }}
            onBlur={(e) => {
              const box = e.currentTarget;
              // Its own focus only: what loses the focus in a dialog opened from inside this one is heard here too (React hands events up
              // through a portal), and is that dialog's to answer.
              if (e.relatedTarget !== null || !box.contains(e.target)) return;
              // Once the press is over: is the focus on nothing, with this dialog still up and nothing over it? (A window that lost the
              // focus keeps its own.)
              requestAnimationFrame(() => {
                if (box.isConnected && over.current?.top() && (!document.activeElement || document.activeElement === document.body)) box.focus({ preventScroll: true });
              });
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              // The product may have sent the focus on once the dialog had closed (to the game it resumes, to what changed): it stays there.
              const sentOn = document.activeElement !== null && document.activeElement !== document.body;
              if (!sentOn && from.current?.isConnected) from.current.focus({ preventScroll: true });
              from.current = null;
            }}>
            <header data-ui="dialog-head" className={classes.head}>
              <Radix.Title data-ui="dialog-title">{title}</Radix.Title>
              {close !== null && <Radix.Close data-ui="dialog-close" className={classes.close} aria-label={closeLabel}>{close}</Radix.Close>}
            </header>
            <div data-ui="dialog-body" className={classes.body}>{children}</div>
            {foot !== undefined && <div data-ui="dialog-foot" className={classes.foot}>{foot}</div>}
          </Radix.Content>
        </div>
      </Radix.Portal>
    </Radix.Root>
  );
}
