import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { usePopover } from "./popover-owner";
import { buttonClass, type ButtonVariant } from "./Button";
import styles from "./Menu.module.css";

type Insets = { top: number; right: number; bottom: number; left: number };

/** Space kept between the menu and the viewport edge, outside any safe area. */
const GUTTER = 16;

/** The device's safe-area insets, read once per open from `env()`. */
function safeAreaInsets(): Insets {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;" +
    "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) " +
    "env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const px = (value: string) => Number.parseFloat(value) || 0;
  const insets = {
    top: px(style.paddingTop),
    right: px(style.paddingRight),
    bottom: px(style.paddingBottom),
    left: px(style.paddingLeft),
  };
  probe.remove();
  return insets;
}

const padded = (insets: Insets): Insets => ({
  top: insets.top + GUTTER,
  right: insets.right + GUTTER,
  bottom: insets.bottom + GUTTER,
  left: insets.left + GUTTER,
});

/**
 * A menu button: the trigger opens a list of actions. Outside taps, Escape,
 * the trigger itself and choosing an item close it; focus returns to the
 * trigger. Arrow keys, Home, End and type-ahead move between items.
 *
 * A mouse opens it as the button goes down. A finger opens it when it lifts
 * on the button: one that lands there may be starting a scroll, and a scroll
 * must open nothing (Radix's own trigger opens on any pointer going down).
 * A press no pointer made, as a screen reader's, opens it too. The keyboard
 * is Radix's: Enter, Space and the down arrow open it, and no click follows.
 */
export function Menu({
  label,
  children,
  "aria-label": ariaLabel,
  open: controlledOpen,
  onOpenChange,
  triggerRef,
  triggerClassName,
  align = "end",
  showChevron = true,
  busy = false,
  variant,
}: {
  /** The trigger's visible text. */
  label: ReactNode;
  children: ReactNode;
  /** The trigger's accessible name; it must contain the visible label. */
  "aria-label"?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerRef?: Ref<HTMLButtonElement>;
  triggerClassName?: string;
  align?: "start" | "center" | "end";
  /** Icon-only controls already identify their menu without a second glyph. */
  showChevron?: boolean;
  /** An action chosen from it is running: the trigger shows the busy wave. */
  busy?: boolean;
  /** Use the shared action-button appearance for a primary action menu. */
  variant?: ButtonVariant;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [padding, setPadding] = useState<Insets>(() =>
    padded({ top: 0, right: 0, bottom: 0, left: 0 }),
  );
  const open = controlledOpen ?? uncontrolledOpen;
  // A touch browser hit-tests a tap's click after the menu has already closed
  // on pointerdown, so a tap outside would also press whatever lies beneath.
  // A transparent shield outlives the menu just long enough to absorb that
  // click: a tap outside only closes the menu.
  const [shielded, setShielded] = useState(false);
  const [layer, setLayer] = useState(1150);
  const outsidePress = useRef(false);
  useEffect(() => {
    if (open || !shielded) return;
    const release = window.setTimeout(() => setShielded(false), 700);
    return () => window.clearTimeout(release);
  }, [open, shielded]);
  const setOpen = (next: boolean) => {
    if (next) {
      // A menu opened inside a dialog must sit above that dialog, including
      // a lesson layered over navigation. Its shield shares the same level.
      const dialog = ownTrigger.current?.closest('[role="dialog"]');
      const parentLayer = dialog
        ? Number.parseInt(getComputedStyle(dialog).zIndex, 10) || 0
        : 0;
      setLayer(Math.max(1150, parentLayer + 2));
      setPadding(padded(safeAreaInsets()));
      setShielded(true);
    } else if (!outsidePress.current) setShielded(false);
    outsidePress.current = false;
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const ownTrigger = useRef<HTMLButtonElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  // What went down on the trigger and has not yet ended in a click: a
  // finger (or pen), which opens the menu on that click; a mouse, which has
  // opened it already; a press that opens nothing (not the main button, or
  // with Ctrl); or nothing.
  const pressed = useRef<"finger" | "mouse" | "refused" | null>(null);
  const setTrigger = (node: HTMLButtonElement | null) => {
    ownTrigger.current = node;
    if (typeof triggerRef === "function") triggerRef(node);
    else if (triggerRef)
      (triggerRef as MutableRefObject<HTMLButtonElement | null>).current = node;
  };
  // Radix keeps it modal (outside presses, Escape, focus); in the app's
  // popover layer, opening it closes a tip elsewhere, and a route change
  // closes it.
  usePopover(open, {
    contains: (node) =>
      !!content.current?.contains(node) || !!ownTrigger.current?.contains(node),
    anchor: () => ownTrigger.current,
    close: () => setOpen(false),
    modal: true,
  });
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger
        asChild
        // Radix opens on a pointer going down, which a disabled button still
        // hears: the trigger is told too.
        disabled={busy}
        onPointerDown={(event) => {
          // As Radix: the main button only, and not the Ctrl-click that is
          // a right click on a Mac. Its click opens nothing either, Ctrl
          // still held or not.
          if (event.button !== 0 || event.ctrlKey) {
            pressed.current = "refused";
            return;
          }
          pressed.current = event.pointerType === "mouse" ? "mouse" : "finger";
          // Radix's own handler is passed over: the click opens it.
          if (pressed.current === "finger") event.preventDefault();
        }}
        onPointerCancel={() => {
          // The browser took the touch for a scroll: no click follows.
          pressed.current = null;
        }}
        onClick={(event) => {
          const by = pressed.current;
          pressed.current = null;
          if (event.ctrlKey || event.button !== 0) return;
          // A click no pointer made (its detail is 0) always answers: a
          // mouse that went down here and came up elsewhere left no click
          // behind it, and must not take the next press with it.
          if (event.detail === 0 || by === "finger" || by === null)
            setOpen(!open);
        }}
      >
        <button
          type="button"
          ref={setTrigger}
          aria-label={ariaLabel}
          aria-busy={busy || undefined}
          disabled={busy}
          className={`${variant ? buttonClass(variant) : styles.trigger} ${triggerClassName ?? ""}`}
        >
          {label}
          {showChevron && (
            <svg
              className={styles.chevron}
              viewBox="0 0 12 12"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
          )}
        </button>
      </DropdownMenu.Trigger>
      {shielded &&
        createPortal(
          <div
            className={styles.shield}
            style={{ zIndex: layer - 1 }}
            aria-hidden="true"
            onClick={() => {
              if (!open) setShielded(false);
            }}
          />,
          document.body,
        )}
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          ref={content}
          className={styles.content}
          style={{ zIndex: layer }}
          align={align}
          sideOffset={8}
          collisionPadding={padding}
          loop
          onPointerDownOutside={() => {
            outsidePress.current = true;
          }}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** One action in a Menu. Choosing it runs `onSelect` and closes the menu. */
export function MenuItem({
  children,
  onSelect,
  disabled,
  selected,
}: {
  children: ReactNode;
  /** `event.preventDefault()` keeps the menu open (a row that shows more). */
  onSelect: (event: Event) => void;
  disabled?: boolean;
  /** The menu's current choice, when it picks one: the accent tint. */
  selected?: boolean;
}) {
  return (
    <DropdownMenu.Item
      className={styles.item}
      data-selected={selected ? "" : undefined}
      disabled={disabled}
      onSelect={onSelect}
    >
      {children}
    </DropdownMenu.Item>
  );
}

/** Noninteractive context for the actions in a menu. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu.Label className={styles.label}>{children}</DropdownMenu.Label>
  );
}
