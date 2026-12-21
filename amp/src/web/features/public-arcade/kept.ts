import type { Json, Save } from "../../../arcade-kit/contract";
import {
  freePlayOn,
  freeSecondsLeft,
  localDay,
  type FreePlay,
} from "../../../public-arcade/free-play";

/*
 * What the public arcade keeps, all of it in this browser and none of it
 * sent anywhere (docs/public-arcade.md): each game's own save (its best
 * score, its levels), the avatar, and how much of today's free play is used.
 *
 * The first two move into the account when an ask here led to one
 * (`takeAlong`): a game a learner has no save for starts from this one
 * (features/games/brought.ts), and a studio where nothing is worn yet opens
 * with this avatar tried on (features/avatar/StudioScreen.tsx). Its own file,
 * with no React, so those two carry little.
 */
const SAVE = "amp.arcade.save.";
const LOOK = "amp.arcade.look";
const FREE = "amp.arcade.free";
const JOINING = "amp.arcade.joining";

/** A storage this browser refuses (private browsing, full) keeps things for
 * the page's life. */
const memory = new Map<string, unknown>();

function read(key: string): unknown {
  if (memory.has(key)) return memory.get(key);
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch (error) {
    console.warn(`${key} could not be read`, error);
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    memory.delete(key);
  } catch (error) {
    console.warn(`${key} is kept for this page only`, error);
    memory.set(key, value);
  }
}
function forget(key: string) {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.warn(`${key} could not be forgotten`, error);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// ─── Into an account ─────────────────────────────────────────────────────────

/** An ask here was taken: for the rest of the day, what this browser keeps
 * goes along. Without it, or on another day, a visitor's score on a shared
 * computer never becomes the next learner's. */
export const takeAlong = (at = new Date()) => write(JOINING, localDay(at));
const along = (at: Date) => read(JOINING) === localDay(at);
export const broughtSave = (gameId: string, at = new Date()) =>
  along(at) ? keptSave(gameId) : null;
export const broughtLook = (at = new Date()) => (along(at) ? keptLook() : {});

// ─── A game's save ───────────────────────────────────────────────────────────

export function keptSave(gameId: string): Save | null {
  const kept = read(SAVE + gameId);
  if (!isRecord(kept) || !Number.isSafeInteger(kept.revision)) return null;
  return { data: kept.data as Json, revision: kept.revision as number };
}

/** Stores over revision `base`, as the kit asks a host to: a stale one
 * (another tab saved) is refused with the newer save. */
export function keepSave(
  gameId: string,
  input: { data: Json; base: number },
): { ok: true; revision: number } | { ok: false; save: Save } {
  const now = keptSave(gameId);
  if (now && now.revision !== input.base) return { ok: false, save: now };
  const revision = (now?.revision ?? 0) + 1;
  write(SAVE + gameId, { data: input.data, revision });
  return { ok: true, revision };
}
export const forgetSave = (gameId: string) => forget(SAVE + gameId);

// ─── The avatar ──────────────────────────────────────────────────────────────

/** Item ids by slot; whoever draws them checks each against the catalog. */
export function keptLook(): Record<string, string> {
  const kept = read(LOOK);
  if (!isRecord(kept)) return {};
  return Object.fromEntries(
    Object.entries(kept).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}
export const keepLook = (look: Record<string, string>) => write(LOOK, look);
export const forgetLook = () => forget(LOOK);

// ─── Today's free play ───────────────────────────────────────────────────────

export const freePlayNow = (at = new Date()): FreePlay =>
  freePlayOn(localDay(at), read(FREE));
export const freeLeftNow = () => freeSecondsLeft(freePlayNow());

/** Adds play to today's, over what any other tab has added since; the
 * seconds left. */
export function playedFree(seconds: number, at = new Date()): number {
  const before = freePlayNow(at);
  const after = freePlayOn(before.day, {
    day: before.day,
    used: before.used + Math.max(0, seconds),
  });
  write(FREE, after);
  return freeSecondsLeft(after);
}
