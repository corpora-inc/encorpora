/**
 * The arcade's sea creatures, as shapes the sprite shader draws (`shaders.ts`,
 * ids 10 and up). One quad each: body, face, fins and all, moving by itself.
 * Art faces right; `side` turns to face the way it swims, the rest stay upright.
 */
export const LOOK = {
  JELLY: 10, DART: 11, PUFFER: 12, SQUID: 13, STAR: 14, SWORD: 15, SHELL: 16, CRAB: 17, EEL: 18, RAY: 19,
  URCHIN: 20, OCTO: 21, ANGLER: 22, SHRIMP: 23, TURTLE: 24, SEAHORSE: 25, NARWHAL: 26, LANTERN: 27, CROWN: 28, CHEST: 29, ROLY: 30, BALL: 31, WINGS: 32, LOP: 33, CALF: 34, PENGUIN: 35, SEAL: 36, INK: 37,
} as const

export type Look = {
  readonly shape: number
  /** `side`: faces left or right and leans a little. `spin`: turns fully the way it goes. `up`: upright. */
  readonly turn: "side" | "spin" | "up"
  /** Drawn this much larger than it can be touched: the edges forgive the player. */
  readonly size: number
}

const look = (shape: number, turn: Look["turn"], size = 1.45): Look => ({ shape, turn, size })

export const LOOKS: Readonly<Record<string, Look>> = {
  drifter: look(LOOK.JELLY, "up", 1.5),
  darter: look(LOOK.DART, "side", 1.8),
  husk: look(LOOK.PUFFER, "side", 1.35),
  splitter: look(LOOK.STAR, "up", 1.4),
  sporeling: look(LOOK.STAR, "up", 1.5),
  snap: look(LOOK.SHRIMP, "side", 1.6),
  sidle: look(LOOK.CRAB, "up", 1.55),
  ribbon: look(LOOK.EEL, "side", 1.9),
  mimsy: look(LOOK.OCTO, "up", 1.45),
  spitter: look(LOOK.SQUID, "up", 1.6),
  leech: look(LOOK.SHELL, "side", 1.6),
  prick: look(LOOK.URCHIN, "up", 1.5),
  lancer: look(LOOK.SWORD, "side", 1.9),
  glide: look(LOOK.RAY, "spin", 1.5),
  glimmer: look(LOOK.ANGLER, "side", 1.5),
  warden: look(LOOK.JELLY, "up", 1.4),
  queen: look(LOOK.JELLY, "up", 1.45),
  captain: look(LOOK.CRAB, "up", 1.5),
  inkwell: look(LOOK.OCTO, "up", 1.4),
  bellows: look(LOOK.PUFFER, "side", 1.35),
  sail: look(LOOK.RAY, "spin", 1.6),
  oldlamp: look(LOOK.ANGLER, "side", 1.5),
  flutter: look(LOOK.WINGS, "up", 1.75),
  lop: look(LOOK.LOP, "side", 1.55),
  mooncalf: look(LOOK.CALF, "side", 1.5),
  roly: look(LOOK.ROLY, "side", 1.45),
  "roly-shut": look(LOOK.BALL, "up", 1.35),
  lumi: look(LOOK.LANTERN, "side"),
  shelly: look(LOOK.TURTLE, "side"),
  nib: look(LOOK.SQUID, "up"),
  tusk: look(LOOK.NARWHAL, "side"),
  otto: look(LOOK.OCTO, "up"),
  curl: look(LOOK.SEAHORSE, "side"),
  pip: look(LOOK.PENGUIN, "side"),
  mam: look(LOOK.SEAL, "side"),
}

export const DIVER_COL: Readonly<Record<string, readonly [number, number, number]>> = {
  lumi: [1.0, 0.80, 0.30], shelly: [0.52, 0.86, 0.42], nib: [0.56, 0.70, 1.0],
  tusk: [0.72, 0.82, 0.95], otto: [1.0, 0.56, 0.48], curl: [1.0, 0.66, 0.86],
  pip: [0.36, 0.46, 0.66], mam: [0.74, 0.70, 0.66],
}
