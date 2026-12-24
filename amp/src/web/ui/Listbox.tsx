import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react";
import { usePopover } from "./popover-owner";
import styles from "./Listbox.module.css";

export type ListboxOption = {
  value: string;
  label: string;
  /** A second, quieter line, e.g. where the choice's progress is kept. */
  detail?: string;
  /** Shown, read as unavailable, and skipped by the keys; never chosen. */
  disabled?: boolean;
  /** A name shown once over this choice and its neighbours that share it,
   * for a long list. It is read with them and is never a choice. */
  group?: string;
};

/** The menu surface a list laid over the page sits on (ui/Select). */
export const listboxSurface = styles.surface;
/** A list anchored to its button by ui/Select: its width, height and
 * entrance (here, not a stylesheet of Select's own, so the list's chunk
 * brings one sheet). */
export const listboxAnchored = styles.anchored;

/** Letters typed within this long of each other search as one word. */
const TYPEAHEAD_MS = 600;

/** Brings a row into its scrolling list's view (`data-listbox-scroll`), by
 * the least scroll, never moving the page or a panel under it. */
export function revealRow(list: HTMLElement, row: HTMLElement) {
  const box = list.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  const pad = Number.parseFloat(getComputedStyle(list).paddingTop) || 0;
  if (at.top < box.top + pad) list.scrollTop -= box.top + pad - at.top;
  else if (at.bottom > box.bottom - pad)
    list.scrollTop += at.bottom - (box.bottom - pad);
}

/**
 * A choice's label over its detail; read aloud as "label, detail". A long
 * label wraps between words only, never inside one (hyphens included).
 */
function OptionText({
  option,
  id,
  sizer = false,
}: {
  option: ListboxOption;
  id?: string;
  /** Unseen and unread: only holds room for a choice not currently shown. */
  sizer?: boolean;
}) {
  return (
    <span
      id={id}
      className={`${styles.text} ${sizer ? styles.sizer : ""}`}
      aria-hidden={sizer || undefined}
    >
      <span className={styles.label}>
        {option.label.split(" ").map((word, index) => (
          <Fragment key={index}>
            {index > 0 && " "}
            <span className={styles.word} data-word>
              {word}
            </span>
          </Fragment>
        ))}
      </span>
      {option.detail && (
        <span className={styles.detail}>
          <span className={styles.srOnly}>, </span>
          {option.detail}
        </span>
      )}
    </span>
  );
}

/**
 * A single-choice listbox drawn as stacked rows. Focus stays on the list and
 * `aria-activedescendant` names the active row: arrows, Home and End move it,
 * typing a choice's first letters moves to it, Enter or Space chooses it, and
 * a click chooses a row directly. A disabled choice is shown and read but
 * skipped and never chosen. Like a native select, `onChange` runs only when
 * the choice differs from `value`.
 */
export function Listbox({
  label,
  options,
  value,
  onChange,
  onDismiss,
  onSettle,
  id,
  listRef,
  className,
}: {
  label: string;
  options: ListboxOption[];
  value: string | null;
  onChange: (value: string) => void;
  /** Escape. Omitted, Escape is left to the surrounding surface. */
  onDismiss?: () => void;
  /** Any choice, including the current one; runs before `onChange`. */
  onSettle?: () => void;
  id?: string;
  listRef?: Ref<HTMLDivElement>;
  className?: string;
}) {
  const fallbackId = useId();
  const base = id ?? fallbackId;
  const enabled = (index: number) =>
    !!options[index] && !options[index].disabled;
  const selected = options.findIndex((option) => option.value === value);
  // The active row is held by value, so a list that changes under it keeps
  // the same choice active rather than whatever now sits at that position.
  const [active, setActive] = useState<string | null>(value);
  const found = options.findIndex((option) => option.value === active);
  const current =
    found >= 0
      ? found
      : selected >= 0
        ? selected
        : Math.max(
            0,
            options.findIndex((_, index) => enabled(index)),
          );
  const typed = useRef({ text: "", at: 0 });
  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    onSettle?.();
    if (option.value !== value) onChange(option.value);
  };
  /** The nearest enabled row from `from` in `step`'s direction, `from`
   * itself included; none, the row the walk started from. */
  const walk = (from: number, step: 1 | -1, fallback = current) => {
    for (let index = from; index >= 0 && index < options.length; index += step)
      if (enabled(index)) return index;
    return fallback;
  };
  /** Typed letters: the next choice whose label starts with them, after
   * the active one when the same letter is typed again. */
  const search = (key: string, now: number) => {
    const fresh = now - typed.current.at > TYPEAHEAD_MS;
    const text = (fresh ? "" : typed.current.text) + key.toLowerCase();
    typed.current = { text, at: now };
    const repeat = [...text].every((letter) => letter === text[0]);
    const needle = repeat ? text[0]! : text;
    const start = repeat || fresh ? current + 1 : current;
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + offset) % options.length;
      if (
        enabled(index) &&
        options[index]!.label.toLowerCase().startsWith(needle)
      )
        return index;
    }
    return null;
  };
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = options.length - 1;
    // A space while a search is being typed is part of it ("New Y…").
    const searching =
      typed.current.text !== "" &&
      event.timeStamp - typed.current.at <= TYPEAHEAD_MS;
    const letter =
      event.key.length === 1 &&
      (event.key !== " " || searching) &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey;
    const next =
      event.key === "ArrowDown"
        ? walk(current + 1, 1)
        : event.key === "ArrowUp"
          ? walk(current - 1, -1)
          : event.key === "Home"
            ? walk(0, 1)
            : event.key === "End"
              ? walk(last, -1)
              : letter
                ? search(event.key, event.timeStamp)
                : null;
    if (letter) event.preventDefault();
    if (next !== null) {
      event.preventDefault();
      setActive(options[next]!.value);
      // Within the list only, never the page under it.
      const row = document.getElementById(`${base}-${next}`);
      const list = row?.closest<HTMLElement>("[data-listbox-scroll]");
      if (row && list) revealRow(list, row);
      else row?.scrollIntoView?.({ block: "nearest" });
    } else if (event.key === "Enter" || (event.key === " " && !letter)) {
      event.preventDefault();
      choose(current);
    } else if (event.key === "Escape" && onDismiss) {
      event.preventDefault();
      event.stopPropagation();
      onDismiss();
    }
  }
  const row = (index: number) => {
    const option = options[index]!;
    return (
      <div
        key={option.value}
        id={`${base}-${index}`}
        role="option"
        aria-selected={option.value === value}
        aria-disabled={option.disabled || undefined}
        data-value={option.value}
        data-active={index === current || undefined}
        className={styles.option}
        onPointerMove={() => {
          if (!option.disabled) setActive(option.value);
        }}
        onClick={() => choose(index)}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className={styles.mark}>
          <path d="m5 10.5 3.2 3L15 6.5" />
        </svg>
        <OptionText option={option} />
      </div>
    );
  };
  // Neighbours that share a group sit under its name. The rows keep their
  // places in `options`, so the keys and the active row work as in a plain
  // list.
  const runs: { group?: string; from: number; rows: number[] }[] = [];
  options.forEach((option, index) => {
    const last = runs.at(-1);
    if (last && last.group === option.group) last.rows.push(index);
    else runs.push({ group: option.group, from: index, rows: [index] });
  });
  return (
    <div
      ref={listRef}
      id={base}
      role="listbox"
      tabIndex={0}
      aria-label={label}
      aria-activedescendant={`${base}-${current}`}
      className={`${styles.list} ${className ?? ""}`}
      onKeyDown={onKeyDown}
      onFocus={() => setActive(value)}
    >
      {runs.map((run) =>
        run.group ? (
          <div
            key={run.from}
            role="group"
            aria-labelledby={`${base}-group-${run.from}`}
            className={styles.group}
          >
            <div
              id={`${base}-group-${run.from}`}
              role="presentation"
              className={styles.groupName}
            >
              {run.group}
            </div>
            {run.rows.map(row)}
          </div>
        ) : (
          run.rows.map(row)
        ),
      )}
    </div>
  );
}

/**
 * A button that discloses a Listbox laid over the content below it, so
 * opening, closing and choosing never move the page. The button is as tall
 * as its longest choice needs, whichever is shown, so a new choice never
 * resizes it either. Escape, a tap outside, focus leaving and choosing close
 * it; Escape and choosing return focus to the button.
 */
export function ListboxDisclosure({
  label,
  options,
  value,
  onChange,
  placeholder = "Choose",
  align = "start",
}: {
  label: string;
  options: ListboxOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  /** "end": the list lines up with the button's right edge and may grow
   * leftward past a narrow button to fit its choices on fewer lines. */
  align?: "start" | "end";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);
  const dismiss = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    // Opening lays the list over the page; it never scrolls the page.
    if (open) list.current?.focus({ preventScroll: true });
  }, [open]);
  // The app's popover layer closes it on a press outside, a scroll, Escape
  // (only this list, never a drawer beneath it) or a route change.
  usePopover(open, {
    contains: (node) => !!root.current?.contains(node),
    anchor: () => root.current,
    close: (reason) => (reason === "escape" ? dismiss() : setOpen(false)),
  });
  return (
    <div
      className={styles.disclosure}
      ref={root}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null))
          setOpen(false);
      }}
    >
      <span id={`${id}-label`} className={styles.srOnly}>
        {label}
      </span>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-labelledby={`${id}-label ${id}-value`}
        data-value={value ?? ""}
        onClick={() => setOpen((was) => !was)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className={styles.value}>
          <OptionText
            id={`${id}-value`}
            option={selected ?? { value: "", label: placeholder }}
          />
          {(selected
            ? [
                { value: "", label: placeholder },
                ...options.filter((option) => option !== selected),
              ]
            : options
          ).map((option, index) => (
            <OptionText key={index} option={option} sizer />
          ))}
        </span>
        <svg viewBox="0 0 12 12" aria-hidden="true" className={styles.chevron}>
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div
          className={`${styles.popover} ${styles.surface} ${align === "end" ? styles.end : ""}`}
          data-listbox-scroll=""
        >
          <Listbox
            id={`${id}-list`}
            listRef={list}
            label={label}
            options={options}
            value={value}
            onDismiss={dismiss}
            onSettle={dismiss}
            onChange={onChange}
          />
        </div>
      )}
    </div>
  );
}

/**
 * One choice among several: two or three options sit in view as rows, more
 * fold behind a button. A single option needs no control at all; callers show
 * it as text.
 */
export function ChoicePicker(props: {
  label: string;
  options: ListboxOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  /** The most options shown in view before they fold behind a button. */
  inlineLimit?: number;
}) {
  const { inlineLimit = 3, placeholder, ...rest } = props;
  return props.options.length <= inlineLimit ? (
    <Listbox {...rest} />
  ) : (
    <ListboxDisclosure {...rest} placeholder={placeholder} />
  );
}
