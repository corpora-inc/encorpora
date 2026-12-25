// Generated from ui/parts/src/Row.tsx by `npm run vendor` in ui/parts. Do not edit.
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

/** Rows to look down or choose from, a hairline between them. `label` is what a screen reader calls the list. */
export function List({ label, children, className }: { label: string; children: ReactNode; className?: string | undefined }) {
  return <ul data-ui="list" aria-label={label} className={className}>{children}</ul>;
}

type Say = {
  /** Its name: one line or more, never cut. */ title: ReactNode;
  /** One quiet thing under it. */ detail?: ReactNode;
  /** The detail is a passage: two lines of it are enough. */ brief?: boolean | undefined;
  /** One short thing at the end: a page, a count, a state. */ value?: ReactNode;
  /** A sign in front (`Icon`), where it tells rows apart. */ sign?: ReactNode;
  /** The one that is open or taken: a wash, never an edge. */ chosen?: boolean | undefined;
  /** What it began is under way: it keeps its place and the focus, and a second press does nothing. */ busy?: boolean | undefined;
  /** It cannot be pressed now. */ off?: boolean | undefined;
  className?: string | undefined;
};

/** One row of a `List`. All of it is the target, 44 px high or more, so it holds one control and never a second one inside.
 *  - `href`: a link. `onClick`: a button. Neither: something to read. `as`: a router's own link, with its properties beside it (`as={Link} to="/x"`).
 *  - What leads somewhere carries a chevron; what acts in place carries none. `go` says otherwise. */
export function Row<E extends ElementType = "button">({ as, title, detail, brief = false, value, sign, chosen = false, busy = false, off = false, go, className, ...rest }: Say & {
  as?: E | undefined; go?: boolean | undefined } & Omit<ComponentPropsWithoutRef<E>, keyof Say | "as" | "go" | "children" | "disabled"> & { href?: string | undefined; onClick?: (() => void) | undefined }) {
  const { onClick, ...all } = rest as { onClick?: ((e: unknown) => void) | undefined; href?: string | undefined };
  const Part: ElementType = as ?? (all.href !== undefined ? "a" : onClick ? "button" : "div");
  const leads = go ?? (Part !== "button" && Part !== "div"), held = busy || off;
  return (
    <li data-ui="row-place">
      <Part {...all} data-ui="row" className={className} {...(Part === "button" ? { type: "button" } : {})} aria-current={chosen || undefined} aria-busy={busy || undefined} aria-disabled={held || undefined}
        {...(onClick || held ? { onClick: (e: { preventDefault: () => void }) => (held ? e.preventDefault() : onClick?.(e)) } : {})}>
        {sign !== undefined && <span data-ui="row-sign">{sign}</span>}
        <span data-ui="row-words">
          <span data-ui="row-title">{title}</span>
          {detail !== undefined && <span data-ui="row-detail" data-brief={brief || undefined}>{detail}</span>}
        </span>
        {value !== undefined && <span data-ui="row-value">{value}</span>}
        {leads && <svg data-ui="row-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>}
      </Part>
    </li>
  );
}
