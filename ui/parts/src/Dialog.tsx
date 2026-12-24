import * as Radix from "@radix-ui/react-dialog";
import { type ReactNode, useLayoutEffect, useRef } from "react";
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
 *    only where a field asked for it. When it closes the focus goes back to what had it.
 *  - It is closed by its button, by Escape and by a touch outside it. Opened from a modal sheet, Escape closes it and leaves the sheet (layers.ts). */
export function Dialog({ open, onClose, title, children, foot, className, classes = {}, close = "\u00d7", closeLabel = "Close", container }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; /** Stays at the bottom of the dialog: its buttons. */ foot?: ReactNode; className?: string | undefined;
  /** The product's own class for a part. */ classes?: { scrim?: string | undefined; head?: string | undefined; body?: string | undefined; foot?: string | undefined; close?: string | undefined } | undefined;
  /** What the closing button shows. */ close?: ReactNode; closeLabel?: string | undefined; /** Where it opens, in place of the page's body: a screen of its own. */ container?: HTMLElement | null | undefined }) {
  // What had the focus when it opened. Radix gives the focus back only to a trigger of its own, and a dialog here is opened by the product's state.
  const from = useRef<HTMLElement | null>(null);
  const shows = open && container !== null;
  useLayoutEffect(() => {
    if (!shows) return;
    from.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const mine = layer();
    return mine.leave;
  }, [shows]);
  return (
    <Radix.Root open={shows} onOpenChange={(now) => {
      if (!now) onClose();
    }}>
      <Radix.Portal {...(container ? { container } : {})}>
        <Radix.Overlay data-ui="scrim dialog-scrim" className={classes.scrim} data-inside={container ? "" : undefined} />
        <div data-ui="dialog-frame" data-inside={container ? "" : undefined}>
          <Radix.Content data-ui="dialog" className={className} aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              const box = e.currentTarget as HTMLElement;
              e.preventDefault();
              const first = box.querySelector<HTMLElement>("[data-focus]");
              first?.focus({ preventScroll: true });
              // A field that is off takes no focus: the dialog takes it, so it is never left on the page behind.
              if (!first || document.activeElement !== first) box.focus({ preventScroll: true });
              else first.scrollIntoView({ block: "nearest" }); // under a long lead, it is brought into sight
            }}
            onEscapeKeyDown={(e) => {
              if (e.isComposing) e.preventDefault(); // Escape puts away a word being composed, not the dialog
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (from.current?.isConnected) from.current.focus({ preventScroll: true });
              from.current = null;
            }}>
            <header data-ui="dialog-head" className={classes.head}>
              <Radix.Title data-ui="dialog-title">{title}</Radix.Title>
              <Radix.Close data-ui="dialog-close" className={classes.close} aria-label={closeLabel}>{close}</Radix.Close>
            </header>
            <div data-ui="dialog-body" className={classes.body}>{children}</div>
            {foot !== undefined && <div data-ui="dialog-foot" className={classes.foot}>{foot}</div>}
          </Radix.Content>
        </div>
      </Radix.Portal>
    </Radix.Root>
  );
}
