import { broughtSave, forgetSave } from "../public-arcade/kept";
import type { GameCalls } from "./api";

/**
 * A game's calls, with the save this browser made before the account
 * (features/public-arcade/kept.ts): a learner with no save for the game
 * starts from that one, as revision 0, so the game's first store writes it to
 * the account; then the browser's is forgotten. A learner's own save always
 * wins, and leaves the browser's where it is.
 */
export function bringSave(calls: GameCalls, gameId: string): GameCalls {
  let bringing = false;
  const stored = <T extends { ok: boolean }>(reply: T): T => {
    if (reply.ok && bringing) {
      bringing = false;
      forgetSave(gameId);
    }
    return reply;
  };
  return {
    ...calls,
    async loadSave() {
      const reply = await calls.loadSave();
      if (reply.save) return reply;
      const brought = broughtSave(gameId);
      if (!brought) return reply;
      bringing = true;
      return { save: { data: brought.data, revision: 0 } };
    },
    storeSave: async (input) => stored(await calls.storeSave(input)),
    storeSaveAtLeave: async (input) => stored(await calls.storeSaveAtLeave(input)),
  };
}
