import type { EndReason, Json, Save } from "../../../arcade-kit/contract";
import type { HostServices } from "../../../arcade-kit/host";
import type { PracticeOutcome } from "../practice-overlay/PracticeProblemOverlay";
import type { GameCalls } from "./api";

/**
 * AMP's side of a game's session (the kit's `HostServices`, docs/rewards.md
 * "Games"): every spend, award, save and problem goes to AMP's server,
 * which prices, pays and records it from the game's manifest. The page
 * asks the child (a spend's yes, a problem) and passes the server's answer
 * back. A game never reaches the server itself: its frame has no network.
 */
export type GameHost = {
  readonly calls: GameCalls;
  /** Display points for seconds, as the market shows them. */
  readonly points: (seconds: number) => number;
  /** Shows a practice problem over the paused game; the outcome. */
  readonly askProblem: () => Promise<PracticeOutcome>;
  /** Asks the child, over the paused game, whether to spend on `sku`. */
  readonly confirmSpend: (sku: string) => Promise<boolean>;
  /** The bank changed: what every screen of the market reads. */
  readonly onBank: () => void;
  readonly onEnded: (reason: EndReason) => void;
};

/** A save from the server, as the kit's `Save`. */
const asSave = (
  save: { data: unknown; revision: number } | null,
): Save | null =>
  save ? { data: save.data as Json, revision: save.revision } : null;

export function hostServices(host: GameHost): HostServices {
  const { calls, points } = host;
  return {
    async askProblem() {
      const opened = await calls.openProblem();
      if (!opened.ok) return { outcome: "unavailable", secondsAdded: 0 };
      const outcome = await host.askProblem().catch((error: unknown) => {
        console.error("The practice problem over the game failed", error);
        return "unavailable" as const;
      });
      // Whatever happened, the meter runs again.
      const closed = await calls.closeProblem();
      host.onBank();
      return {
        outcome,
        secondsAdded: outcome === "unavailable" ? 0 : closed.secondsAdded,
      };
    },
    confirmSpend: ({ sku }) => host.confirmSpend(sku),
    async spend({ sku }) {
      const result = await calls.spend({ requestId: crypto.randomUUID(), sku });
      host.onBank();
      return result.ok
        ? { ok: true, balance: points(result.balance), owned: result.owned }
        : result;
    },
    async award({ name }) {
      const result = await calls.award(name);
      if (!result.ok) return result;
      host.onBank();
      return { ok: true, balance: points(result.balance) };
    },
    async loadSave() {
      return asSave((await calls.loadSave()).save);
    },
    async storeSave(input) {
      const result = await calls.storeSave(input);
      if (result.ok) return result;
      if (result.code === "stale")
        return { ok: false, save: asSave(result.save)! };
      // The kit refuses an oversize save before it asks; the server's own
      // bound agreeing is no news.
      throw new Error("The server refused a save as too large");
    },
    // The adult's report reads minutes in games from the meter; a game's
    // own events are not kept (docs/rewards.md, "Games").
    report: () => {},
    // Rooms are not offered yet: a game that asks plays alone.
    joinRoom: async () => null,
    ended: (reason) => host.onEnded(reason),
  };
}
