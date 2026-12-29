import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { useSessionOrNull } from "../../lib/session";
import { rewardGameOptions } from "./api";
import type { GameTryProps } from "./GameTry";

/** A grown-up tries a game (`GameTry`), from its picture on Today or its
 * sheet on the Games page. Its files and the code that plays them arrive
 * first, then the game: it opens whole, or `onError` says why it didn't. */
export function useGameTry(
  classId: string,
  onError: (message: string) => void,
): {
  /** The game on its way. */
  opening: string | null;
  tryIt: (id: string) => Promise<void>;
  /** The screen it was asked from has closed: it no longer opens. */
  cancel: () => void;
  /** The game being tried, over everything; null when none is. */
  trying: ReactNode;
} {
  const session = useSessionOrNull();
  const client = useQueryClient();
  const [opening, setOpening] = useState<string | null>(null);
  const [game, setGame] = useState<{
    Try: ComponentType<GameTryProps>;
    files: GameTryProps["game"];
  } | null>(null);
  const asked = useRef(0);
  const tryIt = async (id: string) => {
    const mine = (asked.current += 1);
    setOpening(id);
    try {
      const [{ GameTry }, files] = await Promise.all([
        import("./GameTry"),
        client.fetchQuery(rewardGameOptions(session, classId, id)),
      ]);
      if (mine === asked.current) setGame({ Try: GameTry, files });
    } catch (error) {
      console.error(`The game ${id} didn't open to try`, error);
      if (mine === asked.current)
        onError("That game didn’t open. Try again in a moment.");
    } finally {
      if (mine === asked.current) setOpening(null);
    }
  };
  return {
    opening,
    tryIt,
    cancel: () => {
      asked.current += 1;
      setOpening(null);
    },
    trying: game && (
      <game.Try
        game={game.files}
        read={() =>
          client.fetchQuery({
            ...rewardGameOptions(session, classId, game.files.manifest.id),
            staleTime: 0,
          })
        }
        onClose={() => setGame(null)}
      />
    ),
  };
}
