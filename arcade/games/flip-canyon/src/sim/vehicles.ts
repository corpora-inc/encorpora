// The six buggies. Handling differs a little; none makes a level easier to buy
// (they unlock with stars, never with points).
//
// Units are metres, seconds and a chassis mass of about one. Chassis-local
// coordinates: +x forward, +y up, the centre of mass at the origin.

export type HullCircle = { readonly x: number; readonly y: number; readonly r: number; readonly roof: boolean }

export type Vehicle = {
  readonly id: string
  readonly name: string
  /** Stars needed to drive it. */
  readonly unlock: number
  /** Who drives it. */
  readonly driver: string
  /** One line a child can read. */
  readonly blurb: string
  readonly chassisMass: number
  readonly chassisInertia: number
  readonly wheelMass: number
  /** Rear, front. */
  readonly wheelRadius: readonly [number, number]
  readonly mounts: readonly [readonly [number, number], readonly [number, number]]
  /** Suspension: wheel centre's distance below its mount, at rest with no load, and its stops. */
  readonly rest: number
  readonly min: number
  readonly max: number
  readonly stiffness: number
  readonly damping: number
  /** Top speed under power, m/s; torque per wheel. */
  readonly topSpeed: number
  readonly drive: number
  readonly brake: number
  readonly reverseSpeed: number
  /** Tyre friction on ordinary ground. */
  readonly grip: number
  /** Air control: angular acceleration, top spin rate, and how fast spin settles with no input. */
  readonly airAccel: number
  readonly airSpin: number
  readonly airSettle: number
  /** How much of the motor's torque turns the chassis the other way (0 to 1). */
  readonly reaction: number
  /** Boost thrust, m/s², and how much each stunt is worth (seconds of boost). */
  readonly boost: number
  readonly stuntBoost: number
  readonly hull: readonly HullCircle[]
  /** Drawing: the body's length and height, for the art. */
  readonly look: { readonly shape: "scout" | "hopper" | "boulder" | "zip" | "mammoth" | "comet" }
}

const scoutHull: readonly HullCircle[] = [
  { x: -0.95, y: 0.05, r: 0.26, roof: false },
  { x: 1.0, y: 0.02, r: 0.26, roof: false },
  { x: 0.02, y: -0.06, r: 0.3, roof: false },
  { x: -0.15, y: 0.78, r: 0.3, roof: true },
  { x: 0.4, y: 0.68, r: 0.22, roof: true },
]

const SCOUT: Vehicle = {
  id: "scout",
  name: "Scout",
  driver: "Pip",
  unlock: 0,
  blurb: "Steady and sure.",
  chassisMass: 1,
  chassisInertia: 0.36,
  wheelMass: 0.15,
  wheelRadius: [0.45, 0.45],
  mounts: [
    [-0.86, -0.05],
    [0.9, -0.05],
  ],
  rest: 0.55,
  min: 0.14,
  max: 0.58,
  stiffness: 62,
  damping: 4.6,
  topSpeed: 21,
  drive: 2.5,
  brake: 5,
  reverseSpeed: 7,
  grip: 1.15,
  airAccel: 22.1,
  airSpin: 9.4,
  airSettle: 5,
  reaction: 0.3,
  boost: 15,
  stuntBoost: 1,
  hull: scoutHull,
  look: { shape: "scout" },
}

export const VEHICLES: readonly Vehicle[] = [
  SCOUT,
  {
    ...SCOUT,
    id: "hopper",
    name: "Hopper",
    driver: "Boing",
    unlock: 5,
    blurb: "Light and bouncy. Spins fast.",
    chassisMass: 0.85,
    chassisInertia: 0.29,
    stiffness: 50,
    damping: 3.4,
    rest: 0.6,
    max: 0.64,
    airAccel: 27.2,
    airSpin: 10.8,
    look: { shape: "hopper" },
  },
  {
    ...SCOUT,
    id: "boulder",
    name: "Boulder",
    driver: "Bruno",
    unlock: 12,
    blurb: "Heavy. Lands like a rock.",
    chassisMass: 1.25,
    chassisInertia: 0.5,
    stiffness: 82,
    damping: 6.6,
    drive: 3.1,
    grip: 1.3,
    airAccel: 19.6,
    airSpin: 8.2,
    airSettle: 6,
    look: { shape: "boulder" },
  },
  {
    ...SCOUT,
    id: "zip",
    name: "Zip",
    driver: "Kit",
    unlock: 22,
    blurb: "Quick off the line. Slippery.",
    drive: 3.2,
    grip: 1.0,
    reaction: 0.36,
    look: { shape: "zip" },
  },
  {
    ...SCOUT,
    id: "mammoth",
    name: "Mammoth",
    driver: "Moss",
    unlock: 34,
    blurb: "Giant wheels climb anything.",
    // Big wheels are heavy to spin up: more drive keeps it as quick as the Scout.
    drive: 4.2,
    wheelRadius: [0.58, 0.58],
    wheelMass: 0.2,
    mounts: [
      [-0.92, -0.02],
      [0.96, -0.02],
    ],
    rest: 0.6,
    max: 0.64,
    stiffness: 58,
    damping: 5,
    grip: 1.35,
    chassisInertia: 0.42,
    look: { shape: "mammoth" },
  },
  {
    ...SCOUT,
    id: "comet",
    name: "Comet",
    driver: "Nova",
    unlock: 48,
    blurb: "Every stunt boosts more.",
    stuntBoost: 1.5,
    airAccel: 23.8,
    look: { shape: "comet" },
  },
]

export function vehicleById(id: string): Vehicle {
  return VEHICLES.find((v) => v.id === id) ?? SCOUT
}
