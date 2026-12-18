import type { EndReason, Json, Save } from "../../../arcade-kit/contract";
import type { HostServices } from "../../../arcade-kit/host";
import type { SessionReply } from "../market/api";
import type { PracticeOverlayOutcome } from "../practice-overlay";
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
  /** Shows practice's problem over the paused game, for the visit the
   * server opened it in; the outcome. */
  readonly askProblem: (sessionId: string) => Promise<PracticeOverlayOutcome>;
  /** Asks the child, over the paused game, whether to spend on `sku`. */
  readonly confirmSpend: (sku: string) => Promise<boolean>;
  /** The bank changed: what every screen of the market reads. */
  readonly onBank: () => void;
  /** The server's view of the session, as a check-in answers it. */
  readonly onView: (view: SessionReply) => void;
  /** The page has asked the server to stop the meter for a problem and
   * waits for its view (`true`), or has it (`false`): the bar's count
   * holds still meanwhile. */
  readonly holdMeter: (held: boolean) => void;
  readonly onEnded: (reason: EndReason) => void;
};

/**
 * Shows practice's problem once its code is here (`load`). Code that cannot
 * load is no problem to show: the game is told `unavailable` at once, never
 * left paused under nothing.
 */
export async function showWhenLoaded(
  load: () => Promise<unknown>,
  show: () => Promise<PracticeOverlayOutcome>,
): Promise<PracticeOverlayOutcome> {
  try {
    await load();
  } catch (error) {
    console.error("The practice problem's code did not load", error);
    return "unavailable";
  }
  return show();
}

/** A save from the server, as the kit's `Save`. */
const asSave = (
  save: { data: unknown; revision: number } | null,
): Save | null =>
  save ? { data: save.data as Json, revision: save.revision } : null;

export function hostServices(host: GameHost): HostServices {
  const { calls, points } = host;
  return {
    async askProblem() {
      // The meter stops from the ask: the bar holds while the server opens
      // the problem, then shows the server's view, which holds it.
      host.holdMeter(true);
      const opened = await calls.openProblem().catch((error: unknown) => {
        host.holdMeter(false);
        throw error;
      });
      if (!opened.ok) {
        host.holdMeter(false);
        return { outcome: "unavailable", secondsAdded: 0 };
      }
      host.onView(opened.view);
      host.holdMeter(false);
      const outcome = await host
        .askProblem(opened.sessionId)
        .catch((error: unknown) => {
          console.error("The practice problem over the game failed", error);
          return "unavailable" as const;
        });
      // Whatever happened, the meter runs again; the server gives the
      // count back for a problem that was not answered.
      const closed = await calls.closeProblem();
      // The kit adds what practice paid to the game's clock as it hears
      // the result; the server's view, which counts it already, lands
      // after that, so the game's clock is never told it twice.
      setTimeout(() => host.onView(closed.view));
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
