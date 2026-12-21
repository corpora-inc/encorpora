import { broughtSave, forgetSave } from "../public-arcade/kept";
import type { GameCalls } from "./api";

/**
 * A game's calls, with the save this browser made before the account
 * (features/public-arcade/kept.ts): a learner with no save for the game
 * starts from that one, as revision 0, so the game's first store writes it to
 * the account; then the browser's is forgotten. A learner's own save always
 * wins.
 */
export function bringSave(calls: GameCalls, gameId: string): GameCalls {
  const stored = <T extends { ok: boolean }>(reply: T): T => {
    if (reply.ok) forgetSave(gameId);
    return reply;
  };
  return {
    ...calls,
    async loadSave() {
      const reply = await calls.loadSave();
      if (reply.save) return reply;
      const brought = broughtSave(gameId);
      return brought ? { save: { data: brought.data, revision: 0 } } : reply;
    },
    storeSave: async (input) => stored(await calls.storeSave(input)),
    storeSaveAtLeave: async (input) => stored(await calls.storeSaveAtLeave(input)),
  };
}
