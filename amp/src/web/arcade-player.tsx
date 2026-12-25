/*
 * The public arcade's player (docs/public-arcade.md): a module of its own
 * (scripts/lib/public-arcade-build.ts), loaded when a visitor presses the
 * way in on an arcade page (web/arcade-entry.ts). It runs the arcade kit's
 * own host, the one a child's arcade runs, and never the app: no router, no
 * session, no analytics.
 */
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { parseManifest } from "../arcade-kit/manifest";
import {
  AVATAR_MAKER,
  SHELF_PATH,
  type PublicShelf,
} from "../public-arcade/contracts";
import { count } from "../public-arcade/count";
import { GamePlayer, type PlayedGame } from "./features/public-arcade/GamePlayer";
import "./ui/scrim.css";
import "./ui/loading.css";

/** `fresh`: from the server, past the minute a browser may keep it. */
async function shelf(fresh = false): Promise<PublicShelf> {
  const response = await fetch(SHELF_PATH, {
    credentials: "omit",
    cache: fresh ? "reload" : "default",
  });
  if (!response.ok) throw new Error(`${SHELF_PATH} answered ${response.status}`);
  return (await response.json()) as PublicShelf;
}

function onShelf({ games }: PublicShelf, id: string): PlayedGame {
  for (const { manifest, entry } of games) {
    const parsed = parseManifest(manifest);
    if (parsed.ok && parsed.manifest.id === id)
      return { manifest: parsed.manifest, entry };
  }
  throw new Error(`${id} is not on the shelf`);
}

/** Opens a game, or the avatar maker, over the page. Resolves once it is
 * up, and rejects with the page untouched when it can't be; closing it (its
 * ✕, or the browser's Back) gives the page back, with focus where it was. So
 * does breaking down later, which `onBroken` hears of. */
export async function openPlayer(
  id: string,
  opener: HTMLElement,
  picture: string,
  onBroken: (error: unknown) => void,
): Promise<void> {
  const found = await shelf();
  const { earns } = found;
  const close = () => history.back();
  let view: ReactNode;
  if (id === AVATAR_MAKER) {
    const { AvatarMaker } = await import("./features/public-arcade/AvatarMaker");
    count({ page: AVATAR_MAKER, what: "started" });
    view = <AvatarMaker earns={earns} onClose={close} />;
  } else {
    view = (
      <GamePlayer
        game={onShelf(found, id)}
        read={async () => onShelf(await shelf(true), id)}
        picture={picture}
        earns={earns}
        onClose={close}
      />
    );
  }

  const holder = document.createElement("div");
  const others = [...document.body.children].filter(
    (element): element is HTMLElement => element instanceof HTMLElement,
  );
  document.body.append(holder);
  for (const element of others) element.inert = true;
  document.documentElement.style.overflow = "hidden";
  const root = createRoot(holder, {
    onUncaughtError: (error) => {
      onBroken(error);
      close();
    },
  });
  root.render(view);

  // Back closes the player, as it leaves a game in the app.
  history.pushState({ arcade: id }, "");
  addEventListener(
    "popstate",
    () => {
      root.unmount();
      holder.remove();
      for (const element of others) element.inert = false;
      document.documentElement.style.overflow = "";
      opener.focus({ preventScroll: true });
    },
    { once: true },
  );
}
