// Generated from ui/parts/src/Icon.tsx by `npm run vendor` in ui/parts. Do not edit.
import type { ComponentType } from "react";

/** An icon: one set for every product (Lucide), one weight, three sizes (styles/icon.css). The drawing is handed in, `<Icon of={Check} />`, so a
 *  product's build holds only the ones it uses, and the parts need no icon package of their own.
 *  Beside its word it says nothing to a screen reader; alone in a button, the button carries the name. */
export function Icon({ of: Drawing, size = "body", className }: {
  of: ComponentType<{ className?: string; "aria-hidden"?: boolean }>; /** `small` beside small text, `body` beside a row's or a button's words, `large` alone. */ size?: "small" | "body" | "large" | undefined; className?: string | undefined }) {
  return <span data-ui="icon" data-size={size} className={className}><Drawing aria-hidden /></span>;
}
