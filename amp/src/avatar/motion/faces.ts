/**
 * Expressions, as targets for the face's numbers (types.ts `FaceState`).
 * A reaction holds one through its length; gestures add their own moments
 * (a wink, a yawn) on top.
 */
import type { FaceState } from "./types";

export const expressions = {
  delight: { smile: 1, squint: 0.75, blush: 0.35, browL: 0.3, browR: 0.3 },
  beam: { smile: 1, wide: 1, open: 0.35, browL: 0.55, browR: 0.55, blush: 0.3 },
  wow: { smile: 0, round: 1, open: 0.7, browL: 1, browR: 1 },
  proud: { smile: 0.85, side: 0.55, squint: 0.25, browL: 0.15, browR: 0.35 },
  giggle: { smile: 1, open: 0.55, squint: 1, blush: 0.6, browL: 0.25, browR: 0.25 },
  cool: { smile: 0.6, side: 0.8, blinkL: 0.38, blinkR: 0.38, browR: 0.45 },
  wink: { smile: 0.9, side: 0.45, blinkR: 1, browL: 0.35 },
  curious: { smile: 0.25, round: 0.45, open: 0.2, browL: 0.85, browR: -0.15 },
  bliss: { smile: 1, blinkL: 1, blinkR: 1, blush: 0.55, browL: 0.2, browR: 0.2 },
  shy: { smile: 0.7, blush: 1, squint: 0.3, browKnit: 0.35 },
  tongue: { smile: 0.8, tongue: 1, open: 0.45, squint: 0.65 },
  determined: { smile: 0.45, side: 0.2, browKnit: -0.7, browL: -0.2, browR: -0.2 },
  startle: { smile: 0, round: 0.9, open: 0.5, browL: 1, browR: 1, blinkL: -0.25, blinkR: -0.25 },
  love: { smile: 1, squint: 1, blush: 1, browL: 0.4, browR: 0.4 },
  yawn: { smile: 0, round: 1, open: 1, blinkL: 0.85, blinkR: 0.85, browKnit: 0.35, browL: 0.3, browR: 0.3 },
  smug: { smile: 0.7, side: 1, blinkL: 0.3, blinkR: 0.3, browL: 0.5 },
  calm: { smile: 0.85, squint: 0.55, blush: 0.2 },
} as const satisfies Record<string, Partial<FaceState>>;

export type Expression = keyof typeof expressions;
export const expressionNames = Object.keys(expressions) as Expression[];
