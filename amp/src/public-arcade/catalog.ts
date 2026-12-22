import record from "./games.json";
import { catalog as avatarItems } from "../rewards/catalog";
import { AVATAR_MAKER, GAMES_PATH, HUB } from "./contracts";
import { freePlayWords } from "./free-play";

/**
 * The public arcade's pages: their addresses, titles and descriptions
 * (docs/public-arcade.md). The games are the record `npm run public` writes
 * from each game's own `game.json` (arcade/kit/bin/public.ts); nothing here
 * names one.
 */
export const gamePath = (id: string) => `${GAMES_PATH}/${id}`;

export type PublicGame = {
  id: string;
  title: string;
  pitch: { child: string; adult: string };
  play: string;
  categories: string[];
  bands: string[];
  contentNotes: string[];
  roundSeconds: number;
  inputs: { touch: boolean; mouse: boolean; keyboard: boolean };
  orientation: string;
  image: { file: string; width: number; height: number };
};
export const publicGames: readonly PublicGame[] = record.games;
if (publicGames.some((game) => game.id === AVATAR_MAKER))
  throw new Error(`No game may be called ${AVATAR_MAKER}: it is the avatar maker's address`);

/** A game's card art, which `npm run public` puts in cards/. */
const cardOf = ({ image }: PublicGame) => ({ ...image, file: `cards/${image.file}` });

export type ArcadePage = {
  /** What its counts are kept under. */
  id: string;
  path: string;
  /** The document's `<title>`, before the site's suffix. */
  title: string;
  heading: string;
  lead: string;
  description: string;
  /** Its picture, a file beside this one. */
  image: { file: string; width: number; height: number; alt: string };
};

/** Every piece the avatar maker has, as the catalog counts them. */
export const avatarPieces = avatarItems.length;

export const avatarPage: ArcadePage = {
  id: AVATAR_MAKER,
  path: gamePath(AVATAR_MAKER),
  title: "Avatar Maker for Kids: Free Online",
  heading: "Avatar maker",
  lead: "Pick hair, clothes, a hat, a friend and a place to stand. Turn your avatar round and see.",
  description: `Make an avatar in your browser: ${avatarPieces} pieces, from hair and hats to friends and places. Free, with no account.`,
  image: {
    file: "avatar-maker.webp",
    width: 960,
    height: 540,
    alt: "An avatar on a stage in AMP's avatar maker",
  },
};

export const hubPage: ArcadePage = {
  id: HUB,
  path: GAMES_PATH,
  title: "Free Online Games for Kids: Play Now, No Account",
  heading: "Games",
  lead: "Pick one and play. No account, no ads.",
  description: `${publicGames.length} free games for kids and an avatar maker, in your browser. No account, no ads: ${freePlayWords} of play a day.`,
  image: { ...cardOf(publicGames[0]!), alt: `${publicGames[0]!.title}, one of AMP's games` },
};

export const gamePage = (game: PublicGame): ArcadePage => ({
  id: game.id,
  path: gamePath(game.id),
  title: `${game.title}: Free Online Game for Kids`,
  heading: game.title,
  lead: game.pitch.child,
  description: `${game.pitch.child} Play free in your browser, no account needed.`,
  image: { ...cardOf(game), alt: `${game.title}, being played` },
});

/** Every page, the shelf first. */
export const arcadePages = (): ArcadePage[] => [
  hubPage,
  ...publicGames.map(gamePage),
  avatarPage,
];

const bandNames: Record<string, string> = { "k-2": "K", "3-5": "3", "6-8": "6", "9-12": "9" };
const bandEnds: Record<string, string> = { "k-2": "2", "3-5": "5", "6-8": "8", "9-12": "12" };
/** "Grades K–8": the game's bands, which a manifest lists in order. */
export function gradesWords(bands: readonly string[]): string {
  const from = bandNames[bands[0] ?? ""];
  const to = bandEnds[bands.at(-1) ?? ""];
  if (!from || !to) throw new Error(`Unknown grade bands: ${bands.join(", ")}`);
  return `Grades ${from}–${to}`;
}

/** "About 45 seconds", "About 2 minutes": one round, as the game says. */
export function roundWords(seconds: number): string {
  if (seconds < 60) return `About ${seconds} seconds`;
  const minutes = Math.round(seconds / 60);
  return `About ${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/** "Touch, mouse or keyboard". */
export function inputsWords(inputs: PublicGame["inputs"]): string {
  const kinds = (["touch", "mouse", "keyboard"] as const).filter((kind) => inputs[kind]);
  const words = kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} or ${kinds.at(-1)}` : (kinds[0] ?? "");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const noteWords: Record<string, string> = {
  "cartoon-combat": "cartoon combat",
  "mild-peril": "mild peril",
  "flashing-lights": "flashing lights",
  "loud-sounds": "loud sounds",
  "time-pressure": "a clock to beat",
};
/** What a grown-up may want to know first, or null. */
export function notesWords(notes: readonly string[]): string | null {
  if (!notes.length) return null;
  const words = notes.map((note) => {
    const known = noteWords[note];
    if (!known) throw new Error(`Unknown content note: ${note}`);
    return known;
  });
  const said = words.join(", ");
  return said.charAt(0).toUpperCase() + said.slice(1);
}
