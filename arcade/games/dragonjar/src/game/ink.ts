// Lines the child must see on any sky: the danger line, and where the piece
// will land. Each is a light stroke on a dark edge, so one of the two stands
// out whatever is behind it. `ink.test.ts` measures them against every jar.

export type Rgb = readonly [number, number, number]
/** A colour and how solid it is. */
export type Ink = { readonly rgb: Rgb; readonly a: number }

export const css = ({ rgb, a }: Ink): string => `rgba(${rgb.join(", ")}, ${a})`

/** The dark edge under every line. */
export const EDGE: Ink = { rgb: [38, 12, 58], a: 0.82 }
/** The danger line's dashes: a little brighter as the pile rises (0..1). */
export const line = (danger: number): Ink => ({ rgb: [255, 255, 255], a: Number((0.78 + danger * 0.2).toFixed(3)) })
/** Where the piece falls and lands; and when its twin is there. */
export const AIM: Ink = { rgb: [255, 255, 255], a: 0.85 }
export const AIM_TWIN: Ink = { rgb: [255, 232, 120], a: 0.98 }

/**
 * How large a merge's points are written, in the jar's units. What luck set off
 * is as large as it has always been: a young child's merges are mostly these.
 * What was aimed is larger, and larger again with what it was multiplied by.
 */
export const pointsSize = (aimed: boolean, mult: number): number => (aimed ? 0.6 + Math.min(0.35, mult * 0.06) : 0.61)

/** An ink as it looks over a colour. */
export const over = (ink: Ink, under: Rgb): Rgb => ink.rgb.map((c, i) => c * ink.a + (under[i] as number) * (1 - ink.a)) as unknown as Rgb

/** How far two colours stand apart, 1 to 21, as WCAG counts it. */
export function contrast(a: Rgb, b: Rgb): number {
  const light = (c: Rgb) => {
    const [r, g, bl] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}
