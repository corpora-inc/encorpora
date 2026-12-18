// The screens every game is played and checked at, with the safe-area insets
// a host would report on each. Shared by the development host and the check.

import type { Insets } from "../../kit/src/contract.ts"

export type Viewport = { readonly name: string; readonly width: number; readonly height: number; readonly insets: Insets }

export const VIEWPORTS: readonly Viewport[] = [
  { name: "320x568", width: 320, height: 568, insets: { top: 20, right: 0, bottom: 0, left: 0 } },
  { name: "390x844", width: 390, height: 844, insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { name: "768x1024", width: 768, height: 1024, insets: { top: 24, right: 0, bottom: 20, left: 0 } },
  { name: "1280x800", width: 1280, height: 800, insets: { top: 0, right: 0, bottom: 0, left: 0 } },
  // A Chromebook.
  { name: "1366x768", width: 1366, height: 768, insets: { top: 0, right: 0, bottom: 0, left: 0 } },
]

export function viewportNamed(name: string): Viewport {
  const found = VIEWPORTS.find((viewport) => viewport.name === name)
  if (!found) throw new Error(`no viewport ${name}; one of ${VIEWPORTS.map((v) => v.name).join(", ")}`)
  return found
}
