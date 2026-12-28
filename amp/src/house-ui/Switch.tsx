// Generated from ui/parts/src/Switch.tsx by `npm run vendor` in ui/parts. Do not edit.
import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";

/** On or off, at once. The whole row is the switch: its words at the left, the track at the right. For something that waits for a Save, use a box to tick.
 *  `busy`: the change is being kept; it takes no new one and does not drop the focus. */
export function Switch({ label, detail, on, onChange, busy = false, off = false, className }: {
  label: string; detail?: ReactNode; on: boolean; onChange: (on: boolean) => void; busy?: boolean | undefined; /** It cannot be changed now. */ off?: boolean | undefined; className?: string | undefined }) {
  const id = useId();
  return (
    <button type="button" role="switch" data-ui="switch" className={className} aria-checked={on} aria-labelledby={id} aria-describedby={detail === undefined ? undefined : `${id}d`} aria-busy={busy || undefined} aria-disabled={busy || off || undefined}
      onClick={() => {
        if (!busy && !off) onChange(!on);
      }}>
      <span data-ui="row-words">
        <span id={id} data-ui="row-title">{label}</span>
        {detail !== undefined && <span id={`${id}d`} data-ui="row-detail">{detail}</span>}
      </span>
      <span data-ui="switch-track" aria-hidden="true" />
    </button>
  );
}

/** One of a few, all in sight: two to five short words side by side. More, or longer ones, are rows (`Row`, `chosen`).
 *  One stop for the Tab key; the arrows go from one to the next. `label` is said over it, or, with `bare`, only to a screen reader. */
export function Choice<T extends string>({ label, options, value, onChange, bare = false, className }: {
  label: string; options: readonly { value: T; label: string }[]; value: T | null; onChange: (value: T) => void; bare?: boolean | undefined; className?: string | undefined }) {
  const id = useId(), all = useRef<(HTMLButtonElement | null)[]>([]);
  const stop = Math.max(0, options.findIndex((o) => o.value === value));
  const go = (e: KeyboardEvent, i: number) => {
    const by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    const to = options[(i + by + options.length) % options.length];
    if (!by || !to) return;
    e.preventDefault();
    onChange(to.value);
    all.current[options.indexOf(to)]?.focus();
  };
  return (
    <div data-ui="choice" className={className}>
      {!bare && <span id={id} data-ui="choice-label">{label}</span>}
      <div role="radiogroup" data-ui="choice-all" {...(bare ? { "aria-label": label } : { "aria-labelledby": id })}>
        {options.map((o, i) => (
          // biome-ignore lint/a11y/useSemanticElements: a designed control, with a radio's own keys and one stop for Tab
          <button key={o.value} ref={(el) => { all.current[i] = el; }} type="button" role="radio" aria-checked={o.value === value} tabIndex={i === stop ? 0 : -1} data-ui="choice-one" onClick={() => onChange(o.value)} onKeyDown={(e) => go(e, i)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}
