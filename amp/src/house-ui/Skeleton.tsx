// Generated from ui/parts/src/Skeleton.tsx by `npm run vendor` in ui/parts. Do not edit.
import type { CSSProperties } from "react";

/** The place of what has not come yet: lines of text, or with `high` one box of that height. One look for every wait (styles/skeleton.css). Give it the size of
 *  what will stand there, so nothing moves when it comes. `label` is what a screen reader is told; without it the wait is said somewhere else. */
export function Skeleton({ lines = 3, high, label, className }: { lines?: number | undefined; /** `12rem`: a picture, a card, a chart. */ high?: string | undefined; label?: string | undefined; className?: string | undefined }) {
  return (
    <div data-ui="skeleton" className={className}>
      {label && <span data-ui="unseen">{label}</span>}
      {/* biome-ignore lint/suspicious/noArrayIndexKey: bars all alike */}
      {high ? <span data-ui="bone" style={{ height: high } as CSSProperties} /> : Array.from({ length: lines }, (_, i) => <span key={i} data-ui="bone" />)}
    </div>
  );
}
