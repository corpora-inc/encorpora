import * as Popover from "@radix-ui/react-popover";
import {
  Children,
  isValidElement,
  useCallback,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import {
  Listbox,
  listboxAnchored,
  listboxSurface,
  type ListboxOption,
} from "./Listbox";
import { usePopover } from "./popover-owner";

type OptionProps = {
  value?: string | number;
  children?: ReactNode;
  disabled?: boolean;
};

/** An option's words, as a native select reads them. */
function words(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(words).join("");
  if (isValidElement<{ children?: ReactNode }>(node))
    return words(node.props.children);
  return "";
}

/** Scrolls a list so the row sits in its middle (or as near as the list's
 * ends allow), before the list is painted. */
function centre(list: HTMLElement, row: HTMLElement) {
  const box = list.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  const top = at.top - box.top - list.clientTop + list.scrollTop;
  list.scrollTop = top - (list.clientHeight - at.height) / 2;
}

/**
 * The app's picker, with a native select's API (`<option>` children,
 * `value`, `onValueChange`). It behaves like a select, not a dialog: the
 * button opens its choices in a list anchored to it, as wide as the button
 * or wider for its choices, below it or above it where there is more room,
 * scrolling inside itself when long. Nothing dims and nothing moves.
 *
 * The list is the kit's `Listbox` (roles, `aria-activedescendant`, arrows,
 * Home, End, type-ahead, Enter and Space, disabled choices) in a Radix
 * Popover: anchored by the Popper engine the kit's `Menu` uses, portalled
 * so a sheet's or dialog's scrolling body never clips it, and a layer that
 * a sheet's focus trap makes way for. It is one of the app's popovers
 * (`popover-owner`): opening it closes any other, and a press outside, a
 * scroll or resize, Escape or a route change close it. Escape and a choice
 * return focus to the button; a press elsewhere leaves focus where it went.
 */
export function Select({
  children,
  value,
  onValueChange,
  disabled,
  hideEmpty = false,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange"> & {
  onValueChange?: (value: string) => void;
  /** Leave the empty choice ("Choose…") out of the list. */
  hideEmpty?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // A native dialog is the top layer: the list opens inside it, never
  // beneath it in the body.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const current = String(value ?? "");
  const all: ListboxOption[] = [];
  // `<optgroup label>` names the choices inside it, as in a native select.
  const read = (nodes: ReactNode, group?: string, off?: boolean) => {
    for (const child of Children.toArray(nodes).filter(
      isValidElement,
    ) as ReactElement<OptionProps & { label?: string }>[]) {
      if (child.type === "optgroup") {
        read(child.props.children, child.props.label, child.props.disabled);
        continue;
      }
      all.push({
        value: String(child.props.value ?? words(child.props.children)),
        label: words(child.props.children),
        disabled: off || child.props.disabled || undefined,
        ...(group ? { group } : {}),
      });
    }
  };
  read(children);
  const selected = all.find((option) => option.value === current);
  const options = hideEmpty ? all.filter((option) => option.value !== "") : all;
  const label = props["aria-label"] ?? props.name ?? "Choose an option";
  const show = (next: boolean) => {
    if (next) setHost(trigger.current?.closest("dialog") ?? null);
    setOpen(next);
  };
  /** A choice, Escape or Tab: closed, with focus back on the button at once
   * (never a frame on the page's body between them). A press elsewhere or a
   * scroll closes it without moving focus. */
  const settle = () => {
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  };
  usePopover(open, {
    contains: (node) =>
      !!panel.current?.contains(node) || !!trigger.current?.contains(node),
    anchor: () => trigger.current,
    close: (reason) => (reason === "escape" ? settle() : setOpen(false)),
  });
  // The list as it mounts: the chosen row in view from the first frame the
  // list is seen, and again if placing it changes its height (the room left
  // above or below).
  const placeList = useCallback((box: HTMLDivElement | null) => {
    panel.current = box;
    if (!box) return;
    const reveal = () => {
      const row = box.querySelector<HTMLElement>('[aria-selected="true"]');
      if (row) centre(box, row);
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(box);
    return () => {
      observer.disconnect();
      panel.current = null;
    };
  }, []);
  return (
    <Popover.Root open={open} onOpenChange={show}>
      <Popover.Trigger asChild>
        <button
          type="button"
          ref={trigger}
          data-value={current}
          id={props.id}
          className={`premium-select ${props.className ?? ""}`}
          disabled={disabled}
          // Named by its label and the words it shows, so voice control finds
          // it by either.
          aria-labelledby={`${id}-name ${id}-value`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              show(true);
            }
          }}
        >
          <span id={`${id}-value`}>{selected?.label ?? "Choose"}</span>
          <svg
            viewBox="0 0 12 12"
            width="12"
            height="12"
            aria-hidden="true"
            className="premium-select-chevron"
          >
            <path d="M2.5 4.5 6 8l3.5-3.5" />
          </svg>
        </button>
      </Popover.Trigger>
      <span id={`${id}-name`} hidden>
        {label}
      </span>
      <Popover.Portal container={host ?? undefined}>
        <Popover.Content
          ref={placeList}
          role="presentation"
          className={`${listboxSurface} ${listboxAnchored}`}
          data-listbox-scroll=""
          data-select-list=""
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            list.current?.focus({ preventScroll: true });
          }}
          // Focus has gone where it belongs already (`settle`); Radix's own
          // return would scroll the page to the button.
          onCloseAutoFocus={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            // Tab leaves the list as it leaves a native select: closed, from
            // the button.
            if (event.key !== "Tab") return;
            event.preventDefault();
            settle();
          }}
        >
          <Listbox
            id={`${id}-list`}
            listRef={list}
            label={String(label)}
            options={options}
            value={selected ? current : null}
            onSettle={settle}
            onDismiss={settle}
            onChange={(next) => onValueChange?.(next)}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
