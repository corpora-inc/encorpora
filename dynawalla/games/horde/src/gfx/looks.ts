/**
 * The arcade's sea creatures, as shapes the sprite shader draws (`shaders.ts`,
 * ids 10 and up). One quad each: body, face, fins and all, moving by itself.
 * Art faces right; `side` turns to face the way it swims, the rest stay upright.
 */
export const LOOK = {
  JELLY: 10, DART: 11, PUFFER: 12, SQUID: 13, STAR: 14, SWORD: 15, SHELL: 16, CRAB: 17, EEL: 18, RAY: 19,
  URCHIN: 20, OCTO: 21, ANGLER: 22, SHRIMP: 23, TURTLE: 24, SEAHORSE: 25, NARWHAL: 26, LANTERN: 27, CROWN: 28, CHEST: 29, ROLY: 30, BALL: 31, WINGS: 32, LOP: 33, CALF: 34, PENGUIN: 35, SEAL: 36, INK: 37,
  BOW: 38, PARTY: 39, TOPPER: 40, FLOWER: 41, PROPELLER: 42, PIRATE: 43, WIZARD: 44, HALO: 45,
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
  bow: look(LOOK.BOW, "up"), party: look(LOOK.PARTY, "up"), topper: look(LOOK.TOPPER, "up"), flower: look(LOOK.FLOWER, "up"), propeller: look(LOOK.PROPELLER, "up"),
  pirate: look(LOOK.PIRATE, "up"), wizard: look(LOOK.WIZARD, "up"), halo: look(LOOK.HALO, "up"), crown: look(LOOK.CROWN, "up"),
  "starfish-hat": look(LOOK.STAR, "up"), "crab-hat": look(LOOK.CRAB, "up"), "whorl-hat": look(LOOK.SHELL, "up"), "jelly-hat": look(LOOK.JELLY, "up"), "shrimp-hat": look(LOOK.SHRIMP, "up"),
}

export const HAT_COL: Readonly<Record<string, readonly [number, number, number]>> = {
  bow: [1.0, 0.42, 0.62], party: [0.36, 0.78, 1.0], topper: [0.26, 0.24, 0.36], flower: [1.0, 0.62, 0.80], propeller: [0.32, 0.62, 1.0],
  pirate: [0.20, 0.18, 0.28], wizard: [0.46, 0.34, 0.86], halo: [1.0, 0.94, 0.62], crown: [1.0, 0.80, 0.25],
  "starfish-hat": [1.0, 0.62, 0.36], "crab-hat": [1.0, 0.46, 0.34], "whorl-hat": [0.62, 0.86, 0.80], "jelly-hat": [0.62, 0.82, 1.0], "shrimp-hat": [1.0, 0.70, 0.40],
}

/** Where a hat sits on each diver who faces right, and how large: in sizes of the diver. */
export const HEADS: Readonly<Record<string, readonly [number, number, number]>> = {
  lumi: [0.05, 0.70, 0.40], shelly: [0.62, 0.52, 0.32], nib: [0, 0.86, 0.38], tusk: [0.30, 0.56, 0.36],
  otto: [0, 0.82, 0.42], curl: [0.18, 0.90, 0.34], pip: [0.40, 0.56, 0.34], mam: [0.42, 0.60, 0.36],
}

export const DIVER_COL: Readonly<Record<string, readonly [number, number, number]>> = {
  lumi: [1.0, 0.80, 0.30], shelly: [0.52, 0.86, 0.42], nib: [0.56, 0.70, 1.0],
  tusk: [0.72, 0.82, 0.95], otto: [1.0, 0.56, 0.48], curl: [1.0, 0.66, 0.86],
  pip: [0.36, 0.46, 0.66], mam: [0.74, 0.70, 0.66],
}
