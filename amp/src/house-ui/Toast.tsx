// Generated from ui/parts/src/Toast.tsx by `npm run vendor` in ui/parts. Do not edit.
import * as Radix from "@radix-ui/react-toast";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

/** The messages shown now, on the whole page: the region under them is given the room of the highest (styles/toast.css). */
const shown = new Set<HTMLElement>();
function room(): void {
  const root = document.documentElement;
  if (shown.size === 0) {
    root.style.removeProperty("--ui-toast-high");
    delete root.dataset["uiToast"];
    return;
  }
  root.style.setProperty("--ui-toast-high", `${Math.max(...[...shown].map((el) => el.offsetHeight))}px`);
  root.dataset["uiToast"] = "";
}
/** An Escape this file is handing on: it is not handed on again. */
let handing = false;

/** A message over the work that moves nothing (styles/toast.css). Built on Radix's toast, which reads it to a screen reader and lets it be swept away.
 *  - `alert` (something failed): it stays until it is dismissed, and is read at once. `status` (something was done): it goes by itself after 5 s.
 *  - It stands over the bottom edge of what can be seen, on the keyboard when one is up, and above the screen's bottom bar where the shell says how
 *    high that is (`--ui-bar-high`, from AppShell): it never covers the field being typed in or the screen's main buttons.
 *  - The place messages come to is the page's own (`document.body`), so a message stands over a dialog or a modal sheet and can be dismissed there.
 *  - Another message is another life: its own five seconds, read out again, and one that says something failed stays though it took the place of
 *    one that would have gone.
 *  - While it is shown the shell's scrolling region has that much more room at its end (`--ui-toast-high`), so whatever it lies over can be
 *    brought out from under it: a message that stays never keeps a control out of reach.
 *  - Its closing button, and its `action` if it has one, give a finger 44 px.
 *  - Escape pressed in a dialog or a sheet closes that, not only the message: Radix gives Escape to the toast alone, so it is handed on. */
export function Toast({ message, onDismiss, tone = "alert", action, close = "\u00d7", closeLabel = "Dismiss", label = "Messages", className }: {
  /** What it says. Empty: nothing is shown. */ message: string; onDismiss: () => void; tone?: "alert" | "status" | undefined; action?: { label: string; onClick: () => void } | undefined;
  /** What the closing button shows. */ close?: ReactNode; closeLabel?: string | undefined; /** What a screen reader calls the place messages come to. */ label?: string | undefined; className?: string | undefined }) {
  // How high the message is, for the region under it (toast.css). Kept on the root only while a message is shown.
  const [box, setBox] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!box) return;
    shown.add(box);
    room();
    const watch = new ResizeObserver(room);
    watch.observe(box, { box: "border-box" });
    return () => {
      watch.disconnect();
      shown.delete(box);
      room();
    };
  }, [box]);
  return (
    <Radix.Provider label={label} swipeDirection="right" duration={tone === "alert" ? Number.POSITIVE_INFINITY : 5000}>
      <Radix.Root key={`${tone}\n${message}`} ref={setBox} data-ui="toast" data-tone={tone} className={className} type={tone === "alert" ? "foreground" : "background"} open={message !== ""}
        onOpenChange={(now) => {
          if (!now) onDismiss();
        }}
        onEscapeKeyDown={(e) => {
          const at = e.target;
          // A word being composed takes the key; so does the message, when the key was pressed in it.
          if (handing || e.isComposing || !(at instanceof Element) || at.closest('[data-ui~="toast"]')) return;
          // Pressed in a dialog or a sheet, or with the focus nowhere while one is open: the message steps aside, and the same key goes on to it. Once.
          const under = at.closest('[role="dialog"], [role="alertdialog"]') ?? (at === document.body ? document.querySelector('[role="dialog"], [role="alertdialog"]') : null);
          if (!under) return;
          requestAnimationFrame(() => {
            if (!at.isConnected) return;
            handing = true;
            try {
              at.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
            } finally {
              handing = false;
            }
          });
        }}>
        <Radix.Description data-ui="toast-text" role={tone === "alert" ? "alert" : undefined}>{message}</Radix.Description>
        {action && <Radix.Action data-ui="toast-act" altText={action.label} onClick={action.onClick}>{action.label}</Radix.Action>}
        <Radix.Close data-ui="toast-close" aria-label={closeLabel}>{close}</Radix.Close>
      </Radix.Root>
      {createPortal(<Radix.Viewport data-ui="toasts" />, document.body)}
    </Radix.Provider>
  );
}
