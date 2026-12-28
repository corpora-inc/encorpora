// Generated from ui/parts/src/Notice.tsx by `npm run vendor` in ui/parts. Do not edit.
import type { ReactNode } from "react";

/** Something the person must know to go on, in the page where it matters. Not for what the product is doing or how it is made: that is left unsaid.
 *  A message that passes is a `Toast`; what is wrong with a field is said under the field.
 *  `sign`: an `Icon`, for a warning. `action`: what to do about it. */
export function Notice({ tone = "plain", sign, action, children, className }: { tone?: "plain" | "warning" | "wrong" | undefined; sign?: ReactNode; action?: ReactNode; children: ReactNode; className?: string | undefined }) {
  return (
    <div data-ui="notice" data-tone={tone} className={className} role={tone === "wrong" ? "alert" : undefined}>
      {sign !== undefined && <span data-ui="notice-sign">{sign}</span>}
      <div data-ui="notice-words">{children}</div>
      {action}
    </div>
  );
}

/** A place with nothing in it yet, or that could not be filled: one line that says so, and the next step as a button. */
export function Empty({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string | undefined }) {
  return (
    <div data-ui="empty" className={className}>
      <p data-ui="empty-title">{title}</p>
      {children !== undefined && <div data-ui="empty-words">{children}</div>}
      {action}
    </div>
  );
}
