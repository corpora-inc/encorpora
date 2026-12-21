/*
 * The public arcade's player (docs/public-arcade.md): a module of its own
 * (scripts/lib/public-arcade-build.ts), loaded when a visitor presses the
 * way in on an arcade page (web/arcade-entry.ts). It runs the arcade kit's
 * own host, the one a child's arcade runs, and never the app: no router, no
 * session, no analytics.
 */
import { lazy, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { parseManifest } from "../arcade-kit/manifest";
import {
  AVATAR_MAKER,
  SHELF_PATH,
  type PublicShelf,
} from "../public-arcade/contracts";
import { count } from "../public-arcade/count";
import { GamePlayer } from "./features/public-arcade/GamePlayer";
import "./ui/scrim.css";
import "./ui/loading.css";

const AvatarMaker = lazy(() =>
  import("./features/public-arcade/AvatarMaker").then((module) => ({
    default: module.AvatarMaker,
  })),
);

async function shelf(): Promise<PublicShelf> {
  const response = await fetch(SHELF_PATH, { credentials: "omit" });
  if (!response.ok) throw new Error(`${SHELF_PATH} answered ${response.status}`);
  return (await response.json()) as PublicShelf;
}

/** Opens a game, or the avatar maker, over the page. Resolves once it is
 * up; closing it (its ✕, or the browser's Back) gives the page back, with
 * focus where it was. */
export async function openPlayer(
  id: string,
  opener: HTMLElement,
  picture: string,
): Promise<void> {
  const { games, earns } = await shelf();
  const close = () => history.back();
  let view: ReactNode;
  if (id === AVATAR_MAKER) {
    count({ page: AVATAR_MAKER, what: "started" });
    view = (
      <Suspense fallback={null}>
        <AvatarMaker earns={earns} onClose={close} />
      </Suspense>
    );
  } else {
    const found = games
      .map(({ manifest, entry }) => ({ parsed: parseManifest(manifest), entry }))
      .find(({ parsed }) => parsed.ok && parsed.manifest.id === id);
    if (!found?.parsed.ok) throw new Error(`${id} is not on the shelf`);
    view = (
      <GamePlayer
        manifest={found.parsed.manifest}
        entry={found.entry}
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
  const root = createRoot(holder);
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
