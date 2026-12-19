/**
 * Which look draws avatars (docs/avatar.md, "Changing the look").
 *
 * Lantern Night draws every avatar until Bloom, the soft animated-film look
 * being built beside it, has every item. Changing the look is
 * this one line plus a module beside `looks/lantern` that implements the
 * same two interfaces (look.ts). Nothing else names a look.
 */
import type { AvatarLook, FlatLook } from "./look";

export type LookEntry = {
  readonly id: string;
  readonly name: string;
  /** The three.js half: its own chunk, with three. */
  readonly load3D: () => Promise<AvatarLook>;
  /** The canvas half: small, no three. */
  readonly loadFlat: () => Promise<FlatLook>;
  /** Where an item's tile picture comes from: the flat drawing alone, made
   * to read at 80 px, or the flat drawing first and then the 3D render. */
  readonly thumbs: "flat" | "3d";
};

const lantern: LookEntry = {
  id: "lantern",
  name: "Lantern Night",
  load3D: () => import("./looks/lantern").then((module) => module.lanternLook),
  loadFlat: () =>
    import("./looks/lantern/flat").then((module) => module.lanternFlat),
  thumbs: "3d",
};

const bloom: LookEntry = {
  id: "bloom",
  name: "Bloom",
  load3D: () => import("./looks/bloom").then((module) => module.bloomLook),
  loadFlat: () => import("./looks/bloom/flat").then((module) => module.bloomFlat),
  thumbs: "flat",
};

/** Every look, for comparing them side by side (the development page). */
export const looks: readonly LookEntry[] = [lantern, bloom];
export const lookById = (id: string) => looks.find((look) => look.id === id);

/** Development builds only: the look chosen on `/dev/avatar`, kept on this
 * device so the studio and the market draw it too. A production build
 * reads and writes nothing here. */
const DEV_LOOK = "amp.dev.avatar-look";
const devBuild = import.meta.env?.DEV === true;

export function storedLook(): string | null {
  if (!devBuild) return null;
  try {
    return localStorage.getItem(DEV_LOOK);
  } catch (error) {
    console.warn("The chosen avatar look was not read", error);
    return null;
  }
}

/** Keep `id` as this device's look (null: the default), development only. */
export function storeLook(id: string | null) {
  if (!devBuild) return;
  try {
    if (id) localStorage.setItem(DEV_LOOK, id);
    else localStorage.removeItem(DEV_LOOK);
  } catch (error) {
    console.warn("The chosen avatar look was not kept", error);
  }
}

/** The look every avatar is drawn in. `#avatar-look=bloom` in the page's
 * address, when it loads, draws with another look (for previews); in a
 * development build, so does the look chosen on `/dev/avatar`. */
const asked = typeof location === "undefined" ? null : new URLSearchParams(location.hash.slice(1)).get("avatar-look");
export const currentLook: LookEntry = (asked && lookById(asked)) || lookById(storedLook() ?? "") || lantern;
