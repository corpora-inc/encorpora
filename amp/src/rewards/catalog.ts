/**
 * The avatar item catalog: one typed contract the server prices and stores
 * and every look draws (docs/rewards.md, "Items"; docs/avatar.md).
 *
 * An item is economy data (`id`, `slot`, `rarity`, `basePrice`), a display
 * `name`, and `art`: a description of the thing that names no look. It says
 * what shape family the item is, its colours, its trim and how much light it
 * gives off. A look module (src/avatar/looks/*) turns that into meshes and
 * materials, so a new art direction redraws every item without touching
 * this file.
 *
 * An item with a base price of 0 is a starter: everyone owns it. Prices are
 * seconds of banked time (docs/rewards.md: the one unit is the second),
 * data here, and multiplied by the learner's `price.multiplier`
 * (policy.ts `itemPrice`).
 * `validateCatalog` runs when this module loads, so a bad entry stops the
 * server and fails the tests rather than reaching a child.
 */
import { shelfIds } from "../games/shelf.js";

export const slots = [
  "skin",
  "build",
  "face",
  "hair",
  "headwear",
  "top",
  "bottom",
  "shoes",
  "accessory",
  "companion",
  "background",
  "aura",
] as const;
export type Slot = (typeof slots)[number];

export const rarities = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
] as const;
export type Rarity = (typeof rarities)[number];

/** The shape families each slot draws. A look must know every one. */
export const shapes = {
  skin: ["tone"],
  build: ["slim", "middle", "sturdy", "tall", "small"],
  face: ["bright", "gentle", "cheeky", "sleepy", "star-eyes"],
  hair: [
    "coils",
    "afro",
    "puffs",
    "locs",
    "braids",
    "straight",
    "wavy",
    "bob",
    "crop",
    "buzz",
    "ponytail",
    "bun",
    "headscarf",
  ],
  headwear: ["beanie", "cap", "headphones", "flower-crown", "wizard", "tiara"],
  top: ["tee", "hoodie", "jacket", "varsity", "puffer"],
  bottom: ["trousers", "shorts", "skirt", "joggers", "leggings"],
  shoes: ["sneakers", "boots", "high-tops", "runners"],
  accessory: [
    "glasses-round",
    "glasses-square",
    "backpack",
    "scarf",
    "visor",
    "wings",
  ],
  companion: ["paper-bird", "firefly", "cube-bot", "lantern", "star-whale"],
  background: [
    "night-market",
    "crystal-cave",
    "aurora",
    "lantern-festival",
    "galaxy",
  ],
  aura: ["soft-glow", "fireflies", "crystal-column", "prism"],
} as const satisfies Record<Slot, readonly string[]>;
export type ShapeOf<S extends Slot> = (typeof shapes)[S][number];

/** Decoration an item carries, drawn in its accent colour. */
export const trims = [
  "none",
  "stripes",
  "piping",
  "stars",
  "beads",
  "tips",
  "freckles",
  "paint",
  "sparkle",
] as const;
export type Trim = (typeof trims)[number];

/**
 * How much light an item gives off, which rarity sets a floor for:
 * 0 none, 1 a glowing trim, 2 glowing parts and a halo, 3 radiant (animated
 * light, particles).
 */
export type Glow = 0 | 1 | 2 | 3;
export const minimumGlow: Readonly<Record<Rarity, Glow>> = {
  common: 0,
  uncommon: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

export type Hex = `#${string}`;
export type ItemArt<S extends Slot = Slot> = {
  readonly shape: ShapeOf<S>;
  /** `main` is the body of the thing (a skin tone, hair, cloth);
   * `second` its other colour; `accent` the trim and the glow. */
  readonly colors: {
    readonly main: Hex;
    readonly second?: Hex;
    readonly accent?: Hex;
  };
  readonly trim: Trim;
  readonly glow: Glow;
  /** A build's width (0 slim to 1 sturdy) and height (0.9 to 1.1). */
  readonly build?: number;
  readonly height?: number;
};

type ItemOf<S extends Slot> = {
  readonly id: string;
  readonly slot: S;
  readonly rarity: Rarity;
  /** Seconds before the price multiplier; 0 for a starter. */
  readonly basePrice: number;
  /** What the studio calls it. Short: a tile holds it on one line. */
  readonly name: string;
  /** Items that differ only in colour share a group: the studio shows one
   * tile with a swatch for each. `variant` names the colour. */
  readonly group?: string;
  readonly variant?: string;
  readonly art: ItemArt<S>;
};
export type RewardItem = { [S in Slot]: ItemOf<S> }[Slot];
export type ItemFor<S extends Slot> = Extract<RewardItem, { slot: S }>;

/* ---------- the items ---------- */

type Def<S extends Slot> = Omit<ItemOf<S>, "slot" | "art"> & {
  art: Omit<ItemArt<S>, "trim" | "glow"> &
    Partial<Pick<ItemArt<S>, "trim" | "glow">>;
};
function items<S extends Slot>(slot: S, defs: Def<S>[]): ItemOf<S>[] {
  return defs.map((def) => ({
    ...def,
    slot,
    art: { trim: "none", glow: 0, ...def.art },
  }));
}
/** One starter per colour: a group of free items that differ in colour. */
function starters<S extends Slot>(
  slot: S,
  group: string,
  name: string,
  art: (color: Hex) => Def<S>["art"],
  colors: readonly (readonly [string, Hex])[],
): ItemOf<S>[] {
  return items(
    slot,
    colors.map(([variant, color]) => ({
      id: `${slot}-${group}-${variant.toLowerCase().replaceAll(" ", "-")}`,
      rarity: "common",
      basePrice: 0,
      name,
      group: `${slot}-${group}`,
      variant,
      art: art(color),
    })),
  );
}

/** Ten skin tones, deepest to lightest, warm and cool undertones. */
export const skinTones = [
  ["Ebony", "#3b2219"],
  ["Espresso", "#563424"],
  ["Mahogany", "#6f4129"],
  ["Chestnut", "#8a5636"],
  ["Caramel", "#a66d44"],
  ["Honey", "#c08657"],
  ["Sand", "#d6a47c"],
  ["Almond", "#e6bd98"],
  ["Peach", "#f1d1b5"],
  ["Ivory", "#f8e3d2"],
] as const satisfies readonly (readonly [string, Hex])[];

/** Natural hair colours, each style comes in all of them. */
const hairColors = [
  ["Black", "#17110e"],
  ["Dark brown", "#38231a"],
  ["Brown", "#6a4027"],
  ["Auburn", "#8e3b1f"],
  ["Blonde", "#c99a52"],
] as const satisfies readonly (readonly [string, Hex])[];

const hairStyles = [
  ["coils", "Coils"],
  ["afro", "Afro"],
  ["puffs", "Puffs"],
  ["locs", "Locs"],
  ["braids", "Braids"],
  ["straight", "Long and straight"],
  ["wavy", "Waves"],
  ["bob", "Bob"],
  ["crop", "Crop"],
  ["buzz", "Buzz cut"],
  ["ponytail", "Ponytail"],
  ["bun", "Bun"],
] as const satisfies readonly (readonly [ShapeOf<"hair">, string])[];

const BEAD: Hex = "#f2c14e";

export const catalog: readonly RewardItem[] = Object.freeze(
  (
    [
      // Skin: every tone free, and two that look like nobody.
      ...starters(
        "skin",
        "tone",
        "Skin",
        (main) => ({ shape: "tone", colors: { main } }),
        skinTones,
      ),
      ...items("skin", [
        {
          id: "skin-ocean",
          rarity: "uncommon",
          basePrice: 900,
          name: "Ocean",
          art: {
            shape: "tone",
            colors: { main: "#4f9bb0", accent: "#8ff3ff" },
          },
        },
        {
          id: "skin-starlight",
          rarity: "epic",
          basePrice: 4200,
          name: "Starlight",
          art: {
            shape: "tone",
            colors: { main: "#9d8ee8", accent: "#fff1b8" },
            trim: "sparkle",
            glow: 2,
          },
        },
      ]),

      // Build: free, every one.
      ...items("build", [
        {
          id: "build-slim",
          rarity: "common",
          basePrice: 0,
          name: "Slim",
          art: {
            shape: "slim",
            colors: { main: "#9a8fc0" },
            build: 0.1,
            height: 1,
          },
        },
        {
          id: "build-middle",
          rarity: "common",
          basePrice: 0,
          name: "Middle",
          art: {
            shape: "middle",
            colors: { main: "#9a8fc0" },
            build: 0.45,
            height: 1,
          },
        },
        {
          id: "build-sturdy",
          rarity: "common",
          basePrice: 0,
          name: "Sturdy",
          art: {
            shape: "sturdy",
            colors: { main: "#9a8fc0" },
            build: 0.85,
            height: 1,
          },
        },
        {
          id: "build-tall",
          rarity: "common",
          basePrice: 0,
          name: "Tall",
          art: {
            shape: "tall",
            colors: { main: "#9a8fc0" },
            build: 0.35,
            height: 1.08,
          },
        },
        {
          id: "build-small",
          rarity: "common",
          basePrice: 0,
          name: "Small",
          art: {
            shape: "small",
            colors: { main: "#9a8fc0" },
            build: 0.5,
            height: 0.92,
          },
        },
      ]),

      // Faces.
      ...items("face", [
        {
          id: "face-bright",
          rarity: "common",
          basePrice: 0,
          name: "Bright",
          art: {
            shape: "bright",
            colors: { main: "#24160f", accent: "#ff6f86" },
          },
        },
        {
          id: "face-gentle",
          rarity: "common",
          basePrice: 0,
          name: "Gentle",
          art: {
            shape: "gentle",
            colors: { main: "#24160f", accent: "#ff6f86" },
          },
        },
        {
          id: "face-cheeky",
          rarity: "common",
          basePrice: 0,
          name: "Cheeky",
          art: {
            shape: "cheeky",
            colors: { main: "#24160f", accent: "#ff6f86" },
          },
        },
        {
          id: "face-sleepy",
          rarity: "common",
          basePrice: 0,
          name: "Dreamy",
          art: {
            shape: "sleepy",
            colors: { main: "#24160f", accent: "#ff6f86" },
          },
        },
        {
          id: "face-freckles",
          rarity: "common",
          basePrice: 0,
          name: "Freckles",
          art: {
            shape: "bright",
            colors: { main: "#3a2516", accent: "#b86a45" },
            trim: "freckles",
          },
        },
        {
          id: "face-painted",
          rarity: "uncommon",
          basePrice: 720,
          name: "Face paint",
          art: {
            shape: "cheeky",
            colors: { main: "#24160f", second: "#43d9e6", accent: "#ff4fd8" },
            trim: "paint",
          },
        },
        {
          id: "face-star-eyes",
          rarity: "rare",
          basePrice: 1800,
          name: "Star eyes",
          art: {
            shape: "star-eyes",
            colors: { main: "#2a1b3a", accent: "#ffd76a" },
            trim: "sparkle",
            glow: 1,
          },
        },
        {
          id: "face-glow-freckles",
          rarity: "epic",
          basePrice: 3600,
          name: "Glow freckles",
          art: {
            shape: "bright",
            colors: { main: "#24160f", accent: "#7ff0ff" },
            trim: "freckles",
            glow: 2,
          },
        },
      ]),

      // Hair: every style in every natural colour, free, and a headscarf.
      ...hairStyles.flatMap(([shape, name]) =>
        starters(
          "hair",
          shape,
          name,
          (main) => ({ shape, colors: { main, accent: BEAD } }),
          hairColors,
        ),
      ),
      ...starters(
        "hair",
        "headscarf",
        "Headscarf",
        (main) => ({ shape: "headscarf", colors: { main } }),
        [
          ["Teal", "#2a8d8a"],
          ["Plum", "#6b3a7a"],
          ["Rose", "#c75b7a"],
          ["Navy", "#26315f"],
          ["Sand", "#cdb28a"],
          ["Black", "#1d1a24"],
        ],
      ),
      ...items("hair", [
        {
          id: "hair-sky-coils",
          rarity: "uncommon",
          basePrice: 900,
          name: "Sky tips",
          art: {
            shape: "coils",
            colors: { main: "#17110e", accent: "#5fc8ff" },
            trim: "tips",
          },
        },
        {
          id: "hair-glow-braids",
          rarity: "rare",
          basePrice: 2100,
          name: "Glow beads",
          art: {
            shape: "braids",
            colors: { main: "#17110e", accent: "#43f0ff" },
            trim: "beads",
            glow: 1,
          },
        },
        {
          id: "hair-star-locs",
          rarity: "epic",
          basePrice: 3900,
          name: "Star locs",
          art: {
            shape: "locs",
            colors: { main: "#2a1a3a", accent: "#ffd76a" },
            trim: "stars",
            glow: 2,
          },
        },
        {
          id: "hair-comet-ponytail",
          rarity: "legendary",
          basePrice: 8400,
          name: "Comet tail",
          art: {
            shape: "ponytail",
            colors: { main: "#4b2a9a", second: "#ff5fa8", accent: "#7ff0ff" },
            trim: "sparkle",
            glow: 3,
          },
        },
      ]),

      // Headwear: nothing on by default.
      ...items("headwear", [
        {
          id: "headwear-beanie",
          rarity: "common",
          basePrice: 0,
          name: "Beanie",
          art: {
            shape: "beanie",
            colors: { main: "#e0a43a", second: "#f6e7c8" },
          },
        },
        {
          id: "headwear-star-cap",
          rarity: "rare",
          basePrice: 1500,
          name: "Star cap",
          art: {
            shape: "cap",
            colors: { main: "#1d8a8f", second: "#145f63", accent: "#ffc15a" },
            trim: "stars",
            glow: 1,
          },
        },
        {
          id: "headwear-flowers",
          rarity: "uncommon",
          basePrice: 840,
          name: "Flower crown",
          art: {
            shape: "flower-crown",
            colors: { main: "#5bb381", second: "#ff8fb8", accent: "#ffe27a" },
          },
        },
        {
          id: "headwear-headphones",
          rarity: "uncommon",
          basePrice: 1080,
          name: "Headphones",
          art: {
            shape: "headphones",
            colors: { main: "#2a2350", second: "#8f6bff", accent: "#43f0ff" },
            trim: "piping",
          },
        },
        {
          id: "headwear-wizard",
          rarity: "epic",
          basePrice: 4200,
          name: "Star wizard",
          art: {
            shape: "wizard",
            colors: { main: "#3d2f9a", second: "#2a1f6b", accent: "#ffd76a" },
            trim: "stars",
            glow: 2,
          },
        },
        {
          id: "headwear-tiara",
          rarity: "legendary",
          basePrice: 9000,
          name: "Prism crown",
          art: {
            shape: "tiara",
            colors: { main: "#ffc15a", accent: "#bff6ff" },
            trim: "sparkle",
            glow: 3,
          },
        },
      ]),

      // Tops.
      ...starters(
        "top",
        "tee",
        "T-shirt",
        (main) => ({ shape: "tee", colors: { main } }),
        [
          ["Sky", "#4aa3df"],
          ["Coral", "#f2765a"],
          ["Sun", "#f2c14e"],
          ["Leaf", "#5bb381"],
          ["Plum", "#8c5ab8"],
          ["Cloud", "#efeae0"],
        ],
      ),
      ...starters(
        "top",
        "hoodie",
        "Hoodie",
        (main) => ({ shape: "hoodie", colors: { main, second: "#efeae0" } }),
        [
          ["Charcoal", "#3a3a48"],
          ["Teal", "#1f6f78"],
          ["Rose", "#c4607e"],
        ],
      ),
      ...items("top", [
        {
          id: "top-stripes",
          rarity: "common",
          basePrice: 300,
          name: "Stripes",
          art: {
            shape: "tee",
            colors: { main: "#f6efe2", second: "#e2574c" },
            trim: "stripes",
          },
        },
        {
          id: "top-varsity",
          rarity: "uncommon",
          basePrice: 960,
          name: "Varsity",
          art: {
            shape: "varsity",
            colors: { main: "#2b3f8f", second: "#f3ead8", accent: "#f2c14e" },
            trim: "stripes",
          },
        },
        {
          id: "top-lantern-jacket",
          rarity: "rare",
          basePrice: 1800,
          name: "Lantern jacket",
          art: {
            shape: "jacket",
            colors: { main: "#1f6f78", second: "#ffe9c9", accent: "#ff4fd8" },
            trim: "piping",
            glow: 1,
          },
        },
        {
          id: "top-night-hoodie",
          rarity: "epic",
          basePrice: 3600,
          name: "Night sky",
          art: {
            shape: "hoodie",
            colors: { main: "#1f1a4f", second: "#3a2d7a", accent: "#ffe27a" },
            trim: "stars",
            glow: 2,
          },
        },
        {
          id: "top-aurora",
          rarity: "legendary",
          basePrice: 9000,
          name: "Aurora",
          art: {
            shape: "puffer",
            colors: { main: "#2d7fd0", second: "#ff5fa8", accent: "#7ff0ff" },
            trim: "piping",
            glow: 3,
          },
        },
      ]),

      // Bottoms.
      ...starters(
        "bottom",
        "trousers",
        "Trousers",
        (main) => ({ shape: "trousers", colors: { main } }),
        [
          ["Navy", "#2b2f5c"],
          ["Black", "#25222e"],
          ["Khaki", "#9c8a62"],
          ["Denim", "#41659a"],
        ],
      ),
      ...starters(
        "bottom",
        "shorts",
        "Shorts",
        (main) => ({ shape: "shorts", colors: { main } }),
        [
          ["Denim", "#41659a"],
          ["Olive", "#66704a"],
        ],
      ),
      ...starters(
        "bottom",
        "skirt",
        "Skirt",
        (main) => ({ shape: "skirt", colors: { main } }),
        [
          ["Plum", "#6b3a7a"],
          ["Navy", "#2b2f5c"],
          ["Red", "#b8423f"],
        ],
      ),
      ...items("bottom", [
        {
          id: "bottom-star-skirt",
          rarity: "uncommon",
          basePrice: 840,
          name: "Star skirt",
          art: {
            shape: "skirt",
            colors: { main: "#2b2f7c", accent: "#ffd76a" },
            trim: "stars",
          },
        },
        {
          id: "bottom-glow-joggers",
          rarity: "rare",
          basePrice: 1500,
          name: "Glow joggers",
          art: {
            shape: "joggers",
            colors: { main: "#232038", accent: "#43f0ff" },
            trim: "piping",
            glow: 1,
          },
        },
        {
          id: "bottom-galaxy",
          rarity: "epic",
          basePrice: 3300,
          name: "Galaxy",
          art: {
            shape: "leggings",
            colors: { main: "#2a1f6b", second: "#ff5fa8", accent: "#fff1b8" },
            trim: "stars",
            glow: 2,
          },
        },
      ]),

      // Shoes.
      ...starters(
        "shoes",
        "sneakers",
        "Sneakers",
        (main) => ({ shape: "sneakers", colors: { main, second: "#efeae0" } }),
        [
          ["White", "#f1ede6"],
          ["Black", "#25222e"],
          ["Red", "#d5483f"],
          ["Blue", "#3f6fd0"],
        ],
      ),
      ...starters(
        "shoes",
        "boots",
        "Boots",
        (main) => ({ shape: "boots", colors: { main, second: "#2a1d18" } }),
        [
          ["Brown", "#7a4a35"],
          ["Black", "#25222e"],
        ],
      ),
      ...items("shoes", [
        {
          id: "shoes-high-tops",
          rarity: "uncommon",
          basePrice: 720,
          name: "High-tops",
          art: {
            shape: "high-tops",
            colors: { main: "#3d2f78", second: "#f1ede6", accent: "#7b63e0" },
          },
        },
        {
          id: "shoes-glow-runners",
          rarity: "rare",
          basePrice: 1680,
          name: "Glow runners",
          art: {
            shape: "runners",
            colors: { main: "#f1ede6", second: "#2a2350", accent: "#ff5fd2" },
            trim: "piping",
            glow: 1,
          },
        },
        {
          id: "shoes-comet-boots",
          rarity: "epic",
          basePrice: 3900,
          name: "Comet boots",
          art: {
            shape: "boots",
            colors: { main: "#3d2f78", second: "#1d1633", accent: "#43f0ff" },
            trim: "sparkle",
            glow: 2,
          },
        },
      ]),

      // Accessories: glasses are free.
      ...starters(
        "accessory",
        "glasses-round",
        "Round glasses",
        (main) => ({ shape: "glasses-round", colors: { main } }),
        [
          ["Black", "#1f1a24"],
          ["Tortoise", "#7a4a2a"],
          ["Gold", "#d9a33a"],
        ],
      ),
      ...starters(
        "accessory",
        "glasses-square",
        "Square glasses",
        (main) => ({ shape: "glasses-square", colors: { main } }),
        [
          ["Black", "#1f1a24"],
          ["Blue", "#3a5fc0"],
          ["Red", "#c0413a"],
        ],
      ),
      ...items("accessory", [
        {
          id: "accessory-backpack",
          rarity: "common",
          basePrice: 480,
          name: "Backpack",
          art: {
            shape: "backpack",
            colors: { main: "#e0763a", second: "#f2c14e", accent: "#5bb381" },
          },
        },
        {
          id: "accessory-scarf",
          rarity: "uncommon",
          basePrice: 840,
          name: "Cosy scarf",
          art: {
            shape: "scarf",
            colors: { main: "#c4384f", second: "#f6e7c8" },
            trim: "stripes",
          },
        },
        {
          id: "accessory-visor",
          rarity: "rare",
          basePrice: 1920,
          name: "Glow visor",
          art: {
            shape: "visor",
            colors: { main: "#2a2350", accent: "#43f0ff" },
            trim: "piping",
            glow: 1,
          },
        },
        {
          id: "accessory-wings",
          rarity: "epic",
          basePrice: 4800,
          name: "Crystal wings",
          art: {
            shape: "wings",
            colors: { main: "#9fe8ff", second: "#d9b8ff", accent: "#ffffff" },
            trim: "sparkle",
            glow: 2,
          },
        },
      ]),

      // Companions: one free friend.
      ...items("companion", [
        {
          id: "companion-paper-bird",
          rarity: "common",
          basePrice: 0,
          name: "Paper bird",
          art: {
            shape: "paper-bird",
            colors: { main: "#f4efe4", second: "#ff8f6b" },
          },
        },
        {
          id: "companion-firefly",
          rarity: "uncommon",
          basePrice: 900,
          name: "Firefly",
          art: {
            shape: "firefly",
            colors: { main: "#3a2d5a", accent: "#fff27a" },
            glow: 1,
          },
        },
        {
          id: "companion-cube-bot",
          rarity: "rare",
          basePrice: 2100,
          name: "Cube bot",
          art: {
            shape: "cube-bot",
            colors: { main: "#e8e4f4", second: "#2a2350", accent: "#43f0ff" },
            glow: 1,
          },
        },
        {
          id: "companion-lantern",
          rarity: "epic",
          basePrice: 4200,
          name: "Lantern friend",
          art: {
            shape: "lantern",
            colors: { main: "#ffd59a", second: "#3b2a5a", accent: "#ff9a3c" },
            glow: 2,
          },
        },
        {
          id: "companion-star-whale",
          rarity: "legendary",
          basePrice: 9600,
          name: "Star whale",
          art: {
            shape: "star-whale",
            colors: { main: "#3a4fc0", second: "#9fd8ff", accent: "#ffe27a" },
            trim: "stars",
            glow: 3,
          },
        },
      ]),

      // Backgrounds: the place the avatar stands.
      ...items("background", [
        {
          id: "background-night-market",
          rarity: "common",
          basePrice: 0,
          name: "Night market",
          art: {
            shape: "night-market",
            colors: { main: "#16123a", second: "#4b2a78", accent: "#ffb35a" },
          },
        },
        {
          id: "background-crystal-cave",
          rarity: "uncommon",
          basePrice: 1200,
          name: "Crystal cave",
          art: {
            shape: "crystal-cave",
            colors: { main: "#0d2a33", second: "#1d5c66", accent: "#7ff0ff" },
          },
        },
        {
          id: "background-aurora",
          rarity: "rare",
          basePrice: 2400,
          name: "Aurora",
          art: {
            shape: "aurora",
            colors: { main: "#0b1a33", second: "#1e3f5a", accent: "#7dffb2" },
            glow: 1,
          },
        },
        {
          id: "background-lantern-festival",
          rarity: "epic",
          basePrice: 4500,
          name: "Lantern festival",
          art: {
            shape: "lantern-festival",
            colors: { main: "#2a1236", second: "#7a2f5a", accent: "#ffb35a" },
            glow: 2,
          },
        },
        {
          id: "background-galaxy",
          rarity: "legendary",
          basePrice: 9000,
          name: "Galaxy",
          art: {
            shape: "galaxy",
            colors: { main: "#0a0820", second: "#5a2a9a", accent: "#ff8fe0" },
            glow: 3,
          },
        },
      ]),

      // Auras: the glow-up.
      ...items("aura", [
        {
          id: "aura-soft-glow",
          rarity: "uncommon",
          basePrice: 900,
          name: "Soft glow",
          art: {
            shape: "soft-glow",
            colors: { main: "#ffd59a", accent: "#ffb35a" },
          },
        },
        {
          id: "aura-fireflies",
          rarity: "rare",
          basePrice: 2100,
          name: "Fireflies",
          art: {
            shape: "fireflies",
            colors: { main: "#fff27a", accent: "#ffc15a" },
            glow: 1,
          },
        },
        {
          id: "aura-crystal",
          rarity: "epic",
          basePrice: 4500,
          name: "Crystal column",
          art: {
            shape: "crystal-column",
            colors: { main: "#43e6ff", second: "#ff4fd8", accent: "#ffffff" },
            glow: 2,
          },
        },
        {
          id: "aura-prism",
          rarity: "legendary",
          basePrice: 9600,
          name: "Prism burst",
          art: {
            shape: "prism",
            colors: { main: "#ffc23d", second: "#ff4fd8", accent: "#43e6ff" },
            trim: "sparkle",
            glow: 3,
          },
        },
      ]),
    ] as RewardItem[]
  ).map(
    (item) =>
      // The spread loses the slot-to-shape link TypeScript can't follow; the
      // item is the same one, frozen.
      Object.freeze({
        ...item,
        art: Object.freeze({
          ...item.art,
          colors: Object.freeze({ ...item.art.colors }),
        }),
      }) as RewardItem,
  ),
);

const byId = new Map(catalog.map((item) => [item.id, item]));
export function catalogItem(id: string): RewardItem | undefined {
  return byId.get(id);
}

/* ---------- validation ---------- */

const HEX = /^#[0-9a-f]{6}$/;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A tile holds a name on one line. */
export const NAME_MAX = 18;
/** The longest id: an item's, a slot's, an activity's in a request. */
export const ID_MAX = 100;

/**
 * Everything that must hold for a catalog to ship: unique ids within the
 * routes' limits, a known slot, a shape the slot draws, colours a look can
 * read, a starter only where it is free and common, glow at least what its
 * rarity promises, and colour groups that differ only in colour. Returns
 * each problem in words; empty when the catalog is sound.
 */
export function validateCatalog(list: readonly RewardItem[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const groups = new Map<string, RewardItem>();
  for (const item of list) {
    const at = item.id || "(no id)";
    if (!ID.test(item.id) || item.id.length > ID_MAX)
      problems.push(
        `${at}: id must be lowercase words joined by hyphens, at most 100 characters`,
      );
    if (seen.has(item.id)) problems.push(`${at}: id is used twice`);
    seen.add(item.id);
    if (!(slots as readonly string[]).includes(item.slot)) {
      problems.push(`${at}: unknown slot ${item.slot}`);
      continue;
    }
    if (!(rarities as readonly string[]).includes(item.rarity))
      problems.push(`${at}: unknown rarity ${item.rarity}`);
    if (!Number.isInteger(item.basePrice) || item.basePrice < 0)
      problems.push(`${at}: base price must be a whole number, 0 or more`);
    if (item.basePrice === 0 && item.rarity !== "common")
      problems.push(`${at}: a starter is common`);
    if (!item.name.trim() || item.name.length > NAME_MAX)
      problems.push(`${at}: name must be 1 to ${NAME_MAX} characters`);
    const art = item.art;
    if (!(shapes[item.slot] as readonly string[]).includes(art.shape))
      problems.push(`${at}: ${item.slot} has no shape ${art.shape}`);
    if (!(trims as readonly string[]).includes(art.trim))
      problems.push(`${at}: unknown trim ${art.trim}`);
    if (![0, 1, 2, 3].includes(art.glow))
      problems.push(`${at}: glow must be 0 to 3`);
    else if (art.glow < minimumGlow[item.rarity])
      problems.push(
        `${at}: a ${item.rarity} item glows at least ${minimumGlow[item.rarity]}`,
      );
    for (const [role, color] of Object.entries(art.colors))
      if (color !== undefined && !HEX.test(color))
        problems.push(`${at}: ${role} colour ${color} is not #rrggbb`);
    if (art.glow > 0 && !art.colors.accent)
      problems.push(`${at}: a glowing item names its accent colour`);
    if (item.slot === "build") {
      if (art.build === undefined || art.build < 0 || art.build > 1)
        problems.push(`${at}: a build's width is 0 to 1`);
      if (art.height === undefined || art.height < 0.9 || art.height > 1.1)
        problems.push(`${at}: a build's height is 0.9 to 1.1`);
    }
    if (item.group) {
      const first = groups.get(item.group);
      if (!item.variant)
        problems.push(`${at}: a grouped item names its variant`);
      if (!first) groups.set(item.group, item);
      else if (
        first.slot !== item.slot ||
        first.art.shape !== item.art.shape ||
        first.rarity !== item.rarity ||
        first.basePrice !== item.basePrice ||
        first.name !== item.name
      )
        problems.push(
          `${at}: differs from its group ${item.group} in more than colour`,
        );
    }
  }
  return problems;
}

{
  const problems = validateCatalog(catalog);
  if (problems.length)
    throw new Error(`The avatar catalog is invalid:\n${problems.join("\n")}`);
}

/** Games a visit can buy time for: the arcade's shelf (src/games/shelf.ts). */
export const games: readonly string[] = shelfIds;
